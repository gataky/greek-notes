"""List the Greek words in some text that the site's dictionary doesn't have as spelled, accents
included. Catches typos and wrong accents, not wrong grammar.

    python3 .claude/skills/add-notes/check_greek.py FILE...
    echo "Μένω στην Αθήνα." | python3 .claude/skills/add-notes/check_greek.py

Each miss is printed with the dictionary's spelling when only the accents differ. A miss isn't
always a mistake: names, elided forms and rare words can be missing too.
"""
import gzip
import pathlib
import re
import sqlite3
import sys
import tempfile
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parents[3]
DB = ROOT / "docs/data/lemma_greek_en.db.gz"
# Not in the dictionary as words of their own: particles, and σε + article
EXTRA = set("θα να δεν δε μη μην ας στον στην στη στο στους στις στα".split())
ACUTE = "\u0301"


def strip(word):
    """Lower case, no accents (a dialytika goes too)."""
    decomposed = unicodedata.normalize("NFD", word.lower())
    return "".join(c for c in decomposed if not unicodedata.combining(c)).replace("ς", "σ")


def enclitic(word):
    """απέναντί (μου) → απέναντι: drop the second accent a short pronoun adds."""
    decomposed = unicodedata.normalize("NFD", word)
    if decomposed.count(ACUTE) < 2:
        return word
    head, _, tail = decomposed.rpartition(ACUTE)
    return unicodedata.normalize("NFC", head + tail)


def main():
    text = "\n".join(pathlib.Path(p).read_text() for p in sys.argv[1:]) or sys.stdin.read()
    text = unicodedata.normalize("NFC", text)
    # Rejoin words split by markup (ψηλ**ός**, αυτ<span class="end">όν</span>)
    text = text.replace('<span class="alt">', " ")  # a second spelling, not part of the word
    text = re.sub(r"\*+|</?(?:span|strong|b|em)\b[^>]*>", "", text)
    # A word before an apostrophe is elided (απ' το), and one beside a hyphen is an ending
    words = re.findall(r"(?<![\w-])[Ͱ-Ͽἀ-῿]{2,}(?![\w'’-])", text)
    with tempfile.NamedTemporaryFile(suffix=".db") as tmp:
        tmp.write(gzip.decompress(DB.read_bytes()))
        tmp.flush()
        db = sqlite3.connect(tmp.name)
        known = {}
        for table, column in (("headword", "word"), ("form", "form"), ("inflection", "form")):
            for (form,) in db.execute(f"SELECT DISTINCT {column} FROM {table}"):
                known.setdefault(strip(form), set()).add(unicodedata.normalize("NFC", form.lower()))
        db.close()
    misses = 0
    for word in dict.fromkeys(words):
        lower = word.lower()
        spellings = known.get(strip(word), set())
        if lower in EXTRA or lower in spellings or enclitic(lower) in spellings:
            continue
        misses += 1
        print(word, "→ " + ", ".join(sorted(spellings)) if spellings else "(not in the dictionary)")
    print(f"{len(set(words))} different Greek words, {misses} to look at")


if __name__ == "__main__":
    main()
