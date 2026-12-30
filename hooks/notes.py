"""MkDocs hook for the notes (notes/grammar/):

- every note is a full-page page (overrides/app.html) with a back link to the notes' list, so a
  note needs no front matter;
- every fold (??? "Title") gets an id, more-<title>, so search can open it;
- the search index: one entry per section and fold, written to notes/search.json for
  docs/javascripts/notes-search.js.

Runs before hooks/pwa.py, so the index is in the offline copy.
"""

import html
import json
import re
from pathlib import Path

from markdown.extensions.toc import slugify

NOTES = "notes/grammar/"
META = {"template": "app.html", "back": "notes/", "back_label": "Notes", "note": True, "notes_search": True}

FOLD = re.compile(r"<details(?P<attrs>[^>]*)>\s*<summary>(?P<title>.*?)</summary>", re.S)
SECTION = re.compile(r'<h2 id="(?P<h2>[^"]+)">(?P<name>.*?)</h2>|<details id="(?P<fold>[^"]+)"[^>]*>\s*<summary>(?P<title>.*?)</summary>(?P<body>.*?)</details>', re.S)

_entries = {}


def _text(source):
    """HTML as plain text. A word split by bold or colour (ψηλ<strong>ός</strong>) stays whole."""
    source = re.sub(r'<h1.*?</h1>|<a class="headerlink".*?</a>|<span class="abbr">.*?</span>', "", source, flags=re.S)
    source = source.replace('<span class="alt">', " ")  # a second spelling, not part of the word
    source = re.sub(r"</?(?:a|b|code|em|span|strong)\b[^>]*>", "", source)
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", source)).split())


def _name(page):
    """The note's name in the results: "Prepositions", "Pronouns · Personal"."""
    group = page.parent.title if page.parent else ""
    return page.title if group in ("", "Grammar", page.title) else f"{group} · {page.title}"


def on_pre_build(config):
    _entries.clear()


def on_page_markdown(markdown, page, config, files):
    if page.url.startswith(NOTES):
        page.meta = {**META, **page.meta}
    return markdown


def on_page_content(content, page, config, files):
    if not page.url.startswith(NOTES):
        return content

    used = set()

    def add_id(match):
        base = "more-" + slugify(_text(match["title"]), "-")
        name, n = base, 2
        while name in used:
            name, n = f"{base}-{n}", n + 1
        used.add(name)
        return f'<details id="{name}"{match["attrs"]}>\n<summary>{match["title"]}</summary>'

    content = FOLD.sub(add_id, content)

    entries = []

    def add(section, anchor, source):
        text = _text(source)
        if text:
            entries.append({"note": _name(page), "url": page.url.removeprefix("notes/"), "section": section, "id": anchor, "text": text})

    section, anchor, start = "", "", 0
    for match in SECTION.finditer(content):
        add(section, anchor, content[start:match.start()])
        if match["fold"]:
            add(_text(match["title"]), match["fold"], match["body"])
            section, anchor = "", ""
        else:
            section, anchor = _text(match["name"]), match["h2"]
        start = match.end()
    add(section, anchor, content[start:])
    _entries[page.url] = entries
    return content


def on_post_build(config):
    index = [entry for url in sorted(_entries) for entry in _entries[url]]
    (Path(config["site_dir"]) / "notes/search.json").write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
