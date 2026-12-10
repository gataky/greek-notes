# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Personal Modern Greek study notes: an MkDocs Material site: a hub at the root linking to four apps (dictionary, drills, notes & tools, labs), each installable on its own, deployed to GitHub Pages (https://gataky.github.io/greek-notes/) by `.github/workflows/deploy.yml` on every push to `main` (except pushes that only touch `anki/` or `.claude/`). `anki/` is the owner's Go tool that pushes the same vocabulary sheet to Anki, merged in from gataky/go-anki-sync with its history.

## Layout

```
docs/                   the site (MkDocs serves everything here)
  index.md              the hub, "Greek": cards for the four apps and install help (overrides/app.html)
  notes/                the notes app: index.md, its manifest, grammar/ (the notes) and tools/ (full-page tools)
  drills/               the drills app: index.md (the drills' cards), one full-page page per drill, its manifest
  dictionary/           the dictionary app: index.md (full-page) and its manifest
  labs/                 the labs app: index.md (the labs' cards), one full-page page per lab, its manifest
  apps/                 standalone HTML apps, embedded by the pages above
  javascripts/          all JS: site-wide scripts (listed in mkdocs.yml) and the apps' modules
  stylesheets/          all CSS: site-wide (listed in mkdocs.yml), theme.css (every page's colours), and verb-grid.css and drill.css for the apps
  data/                 JSON the apps fetch, and the gzipped dictionary (downloaded, not in git)
  vendor/               third-party code, vendored for offline use: sql.js/, d3/ (d3 and d3-sankey)
  fonts/, icons/        self-hosted Greek font, app icons
  sw.js                 must stay at the site root (service worker scope)
  manifest.webmanifest  the hub's (its scope is the whole site)
overrides/              theme templates (custom_dir): main.html (every page), app.html (full-page apps), partials/ (the build stamp, and the notes' footer that shows it)
hooks/                  MkDocs hooks: apps.py (which app a page is in), redirects.py (old URLs), version.py (the build stamp), pwa.py (offline)
scripts/                build_*.py, build_declensions.js: write the files in docs/data/; build_anki_verbs.js writes exports/
exports/                data for anki/, not served by the site (anki-verbs.json)
prototypes/             standalone HTML mock-ups kept for reference, not served (verb-grid-timeline.html)
tests/                  test_*.js, all run by tests/run.js (make test, CI); a new file is picked up without listing it
sqlite-database.md      the lemma dictionary's developer guide (a copy)
anki/                   the Anki sync tool (Go module, its own Makefile and README)
.claude/skills/         add-verb (sheet → site → Anki), and the sheet editors it uses (fill-verb-forms, update-examples-notes)
```

Put new files by type, not next to the page that uses them. Apps refer to the rest with `../javascripts/`, `../stylesheets/`, `../data/` and `../vendor/`. Don't name a folder `assets/`: Material writes its own files there.

## Commands

Tools are pinned in `.tool-versions` (asdf: Python, Node, uv, Go); Python packages in `pyproject.toml` + `uv.lock`, Go modules in `anki/go.mod`. `.envrc` (direnv) loads them and `.venv`, and `anki/.envrc` adds a GOPATH on top; the Makefile works without direnv.

```sh
make install   # uv sync
make serve     # dev server at http://127.0.0.1:8000
make build     # mkdocs build --strict (CI fails on any warning)
make check     # test, check-data, the Go tests, then strict build: what CI runs before deploying, plus Go
make test      # build_themes.py --check, then node tests/run.js: every tests/test_*.js (T="nouns verbs" for some)
make check-data  # fail if a committed generated file is stale: declensions, verb-forms, anki-verbs, aspect-map (--check on each script; CI runs it; about a minute)
make dump      # print every verb's conjugations for review
make themes    # write the colour themes into theme.css and palette.js from scripts/build_themes.py
make sync      # pull verbs, nouns and adjectives from the Google Sheet into docs/data/verbs.json, words.json and declensions.json, run every test, then rebuild anki-verbs and aspect-map
make fetch-dictionary  # download the pinned dictionary into docs/data/ (build, serve and test do this)
make dictionary  # gzip a new lemma dictionary build into docs/data/, then test
make publish-dictionary  # upload docs/data's dictionary as a GitHub release and pin the Makefile to it
make verb-forms  # copy our verbs' forms from docs/data's dictionary into docs/data/verb-forms.json, then test
make declensions  # copy our nouns' and adjectives' tables from the dictionary into docs/data/declensions.json, then test
make anki-verbs  # write the verb cards for anki/ into exports/anki-verbs.json (sync and verb-forms do too)
make aspect-map  # write the aspect map's data into docs/data/aspect-map.json (sync and verb-forms do too)
make anki-build  # go build anki/sync
make anki-test   # go test ./... in anki/
make push-words  # anki/sync push: the words tab to the Greek deck
make push-verbs  # anki-verbs, then anki/sync verbs --cards exports/anki-verbs.json
make anki        # sync, push-words, push-verbs: the whole flow after editing the sheet
make week WEEK=n # move the study plan to week n (or all): set it in study-plan.json, push-verbs; commit and push for the drill
make upgrade   # uv lock --upgrade
```

The push targets take `DRY=1` (`--dry-run`) and need Anki running with AnkiConnect. Preview with `DRY=1` before pushing for the owner; a push writes to their Anki collection.

`node tests/run.js` runs every test file, carrying on past failures and listing them at the end; `node tests/run.js nouns verbs` (or `make test T="nouns verbs"`) runs some. Every target that runs tests runs them all (about 15 seconds), so there are no hand-kept lists. `tests/test_verbs.js` checks a table of hand-verified forms (`EXPECTED`) and prints each mismatch. To check one verb, add or edit its entry there.

**Generated files** that are committed and built from other committed files (`declensions.json`, `verb-forms.json`, `exports/anki-verbs.json`, `aspect-map.json`) are checked by `make check-data` in CI: each script takes `--check`, rebuilds in memory and fails if the committed copy differs (`scripts/output.js` for the Node ones). A new script that writes a committed file should do the same and be added to `check-data`. `verbs.json` and `words.json` come from the sheet, so CI can't check them.

uv is configured with `python-preference = "only-system"`, so it uses asdf's Python from `.tool-versions` (and setup-python's in CI) instead of downloading one. uv does not read `.tool-versions` itself. MkDocs is capped below 2.0 because Material doesn't support 2.0.

## Content

- Notes are Markdown in `docs/notes/grammar/`. Each must be added to `nav` in `mkdocs.yml`. Each app's menu shows only its own part of `nav` (see Apps below). A note's path is its URL (`notes/grammar/articles.md` is `notes/grammar/articles/`), so moving or renaming one breaks links to it.
- **Colours** are the same in all three apps and live only in `docs/stylesheets/theme.css`: `--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--accent`, `--accent-soft`, `--good`/`--warn`/`--bad` (with `-soft` tints), `--aug`, and the dictionary's part-of-speech and gender colours, light and dark. Every app in `docs/apps/` links it first, and the site loads it through `extra_css`, where it also sets Material's `--md-*` colours (palette `custom` in `mkdocs.yml`). Don't define colours anywhere else; the manifests' and `main.html`'s `theme-color` repeat `--bg` (the phone's status and navigation bars), and `pwa.js` keeps the tags in step with the site's light/dark toggle.
- **Colour themes** (`docs/javascripts/palette.js`, the palette button left of the font button, in the Notes header and in the full-page apps' bar): the default (the site's high-contrast gruvbox), Gruvbox, Kanagawa (Wave/Lotus), Tokyo Night (Night/Day) and Melange, each with a light and a dark set; the light/dark toggle still picks between them.
  - **`scripts/build_themes.py`** (stdlib, `make themes`) holds every theme's colours, taken from the Neovim schemes' palettes, and writes them between the `BEGIN THEMES` markers in `theme.css` (the CSS) and `palette.js` (the picker's list and previews). Change colours there, never in the generated part. It checks each colour against the backgrounds it's drawn on (text and pills 4.5:1, part-of-speech bars 3:1, `--line` 1.7:1) and moves any that fall short, darker or lighter at the same hue, printing each one. `make test` runs it with `--check`, which fails when the files are out of date.
  - A theme is `data-palette` on `<html>` (none for the default); its rules are more specific than the default's. `overrides/main.html` sets it from localStorage (`palette`) before the page draws, every app loads `palette.js` in its `<head>`, and the page passes a new choice into its frames (and `drill-frame.js` into frames that load later). `pwa.js` repaints the phone's bars when it changes. The manifests and the icons keep the default's colours.
  - The pickers' dialog styles are shared in `docs/stylesheets/pickers.css` (`.picker*`).
- Every table on the note pages is styled by `docs/stylesheets/tables.css` to match the verb grid (`docs/stylesheets/verb-grid.css`). Keep the two looking alike: card, uppercase headings, row rules, accent highlights.
  - **Plain Markdown tables** need no markup. `docs/javascripts/tables.js` sets `lang="el"` on cells with Greek, which get the Greek font while the other cells in that table are muted as glosses. Bold inside Greek cells shows in the accent colour. Header cells with Greek aren't uppercased.
  - **Grid layouts** (paradigms with grouped columns) are hand-written HTML: `<div class="grid-card"><table class="grid">` with `th.group`/`th.sub`, `td.who` row labels, `td.gloss`, `span.end` (accent), `span.pre` (muted), `td.gap` spacer columns, and an optional `p.grid-note` underneath. Row labels can shorten on phones: `masc<span class="full">uline</span><span class="abbr">.</span>`.
  - Greek is in GFS Neohellenic everywhere, as in the dictionary. Where Greek and English mix (the note tables, the notes' prose through `greek-font.css`, the drills' `--display`), it's a self-hosted Greek-only subset, regular and bold (`docs/fonts/`, OFL), registered as "Greek Neohellenic" with a Greek `unicode-range` and `size-adjust: 124%`, so Latin in the same cell falls through to Commissioner (or the notes' text font). The apps' display text (`--display` in `verb-grid.css`) uses Google's full "GFS Neohellenic", Latin included, at its own size.
- **Greek font picker** (`docs/javascripts/greek-font.js`, `docs/stylesheets/greek-font.css`): the translate-icon button, in the Notes header and in the full-page apps' bar, opens a dialog with `FONTS`: the default (GFS Neohellenic) and 5 other fonts with Greek (Alegreya, LXGW WenKai Mono TC, GFS Didot, Ubuntu Mono, Carlito). A choice registers its faces, the Greek subsets only, as "Chosen Greek" with a `size-adjust` that matches Commissioner's letter height. So **every font stack starts with `"Chosen Greek"`** (`--display`, `--body`, `--gn-body`, `--gn-greek`, Material's `--md-text-font-family`), and every app in `docs/apps/` loads `greek-font.js`. Until something is chosen, no such font exists and the stacks fall through to their own fonts. The choice is per device, in localStorage (`greek-font`, with its faces, so pages don't fetch the stylesheet again). The page passes a new choice into its frames, and `drill-frame.js` passes it into frames that load later. Fonts come from Google Fonts and are cached by the service worker on first use, not ahead of time; Didot's Greek subset is self-hosted, like the default's.
- Interactive pages are standalone HTML apps in `docs/apps/`, shown full-page by a Markdown page with `template: app.html` and `app: x.html` in its front matter (see Full-page apps below). Nothing links to the bare `apps/x.html` files any more. `docs/javascripts/drill-frame.js` (loaded site-wide) hides the app's `<header>`, sizes the iframe to its content, and syncs the light/dark theme by setting `data-theme` on the app's root. theme.css therefore gives the apps dark tokens under both `prefers-color-scheme` and `[data-theme="dark"]`, and the site's pages under Material's `[data-md-color-scheme="slate"]` on the body. Add `data-pass-hash` to an iframe to forward the page's `#fragment` into it, which is how `notes/tools/verb-tables/#γράφω` opens a verb (`pass_hash: true` in front matter). Add `data-keep-header` to keep the app's header showing (nothing does now).
- Drills move focus to their answer box only with a mouse or trackpad (`AUTO_FOCUS`, `(hover: hover) and (pointer: fine)`). On a phone, focusing it opens the on-screen keyboard and the page jumps, so there the learner taps the box.

## Apps

One site and one build. The root page is a hub, "Greek", with a card for each of four apps, installable on their own so a drill and the dictionary can be open at once. Each has a manifest in its folder:
- **Greek Dictionary:** `dictionary/` (`docs/dictionary/manifest.webmanifest`).
- **Greek Drills:** `drills/` (`docs/drills/manifest.webmanifest`).
- **Greek Notes:** `notes/`, the grammar and the tools (`docs/notes/manifest.webmanifest`).
- **Greek Labs:** `labs/`, experiments with the data that may become tools or drills (`docs/labs/manifest.webmanifest`).
- **Greek** (the hub): the rest (`docs/manifest.webmanifest`, scope the whole site; the others are nested in it, and a more specific scope wins). Installing it gives one app that reaches all four. Its manifest id is the old notes app's, so a notes app installed before the hub became the hub.

`hooks/apps.py` (`APPS`) puts each page in the app whose folder holds it, and gives the templates:
- `app`: that app's names, read from its manifest. `overrides/main.html` uses it for the manifest link, the apple-touch-icon and the home-screen name.
- `nav` with only that app's top-level sections: one `nav` in `mkdocs.yml` serves them all. Its homepage, which the Notes header's logo links to, is the hub.
- `config.site_name`: the app's name, so the header and titles say Greek Drills, and an app's first page is titled with the name alone.

Links between apps are ordinary links. Inside an installed app, one that leaves the app's scope still works, shown with the browser's address bar. Search still covers the whole site.

Icons are `docs/icons/<app>-{512,192,180}.png`, on gruvbox's blue, orange, aqua or purple (dictionary, drills, notes, and `home` for the hub). The hub's has the Αα and Greek key; the others a cream Material Symbols glyph: an open book with an A (dictionary), a dumbbell (drills), a page (notes). The hub's cards show them too. `scripts/icon.html?app=` is the source, with the commands to render them. The favicon is the hub's.

The dictionary used to be the home page. The home page sends a Greek `#fragment` (`/#σπίτι`) on to `dictionary/#σπίτι`, so old links still open the word.

The notes and tools were at `grammar/` and `tools/` until they moved under `notes/`. `hooks/redirects.py` writes a page at each old address after every build that sends the browser on, keeping the `#fragment` (`tools/verb-tables/#γράφω`). Don't put a new page at an old address; the hook refuses to overwrite one.

### Full-page apps (`overrides/app.html`)

The hub, the drills' list, each drill, each tool and the dictionary have no site header, menu or footer (`docs/stylesheets/app-page.css` hides them with `body:has(.app-bar)`; they stay in the page because instant navigation needs them). A slim sticky bar takes their place: a back link, the page's title from `nav`, then the saved words and the list for the sheet (the dictionary only), about (ⓘ), colour theme, Greek font and light/dark buttons (`docs/javascripts/app-bar.js` picks the next of Material's palettes through its hidden radio inputs, reading the current one from `body[data-md-color-scheme]`). Front matter:
- `back` and `back_label`: the back link, relative to the site (`""` is the hub, `drills/`, `notes/`).
- `app`: the app in `docs/apps/` to show in the frame. The page's Markdown is then its description, in a popover under the ⓘ button (the `# heading` is hidden), with its links to the notes. Keep it short; the drill itself comes first.
- `pass_hash: true` to pass the `#fragment` into the frame (verb tables, aspect forks, the dictionary).
- `saved_words: true` adds the saved words button to the bar (the dictionary).
- `sheet_list: true` adds the list for the sheet's button to the bar (the dictionary). On phones (480px and under), a bar with six buttons tightens them and drops the back link's label so the title fits.

Without `app` (the hub, the drills' list), the Markdown is the page, under the bar; its `# heading` is hidden since the bar has the title. Their cards are hand-written HTML (`.app-cards`, `a.app-card`) with directory links (`noun-gender/`), which the strict build doesn't check, so check them by hand. Notes pages keep Material's layout (menu, search, table of contents).

**Build stamp:** every page shows the commit it was built from ("Build 55ef2ac · 2026-11-15", linked to the commit on GitHub), so an installed app shows which version it's running, with a GitHub icon on the right of the same line (`extra.repo` in `mkdocs.yml`; in the notes' footer it's Material's `extra.social`). There's no `repo_url`, which would add Material's GitHub button to the notes' header. `hooks/version.py` reads it from git into `config.extra.build`, adding "local changes" when the working tree has uncommitted changes (a local build, never CI); `overrides/partials/build.html` draws it, at the bottom of full-page apps (`app.html`) and in the notes' footer (`partials/copyright.html`, Material's with the stamp added). Since every page changes with every commit, every deploy gives the service worker a new version stamp.

## Offline (PWA)

All the apps work offline through one service worker:
- `overrides/main.html` (theme `custom_dir`) adds the page's app's manifest and the home-screen tags.
- `docs/javascripts/pwa.js` registers `docs/sw.js`.
- `hooks/pwa.py` (an MkDocs hook, so it also runs in CI) fills placeholders in the built `sw.js` after every build:
  - the list of every built file, skipping `*.map` and lunr language packs for languages search doesn't use;
  - the Google Fonts stylesheets found in the pages;
  - a version stamp: a hash of every listed file plus the worker's own source.
- A new stamp makes installed apps cache the new copy and delete the old one. The worker also caches the Latin and Greek font subsets, kept across versions.
- Nothing needs updating when pages are added. Pages are cached under their directory URL (`notes/tools/verb-tables/`), matching how they're linked.
- Large data files (`*.db.gz`, the dictionary) stay out of the file list and the version stamp. The hook lists them in `DATA` with their own content hash, and the worker keeps them in a separate `data` cache, so a deploy doesn't download them again unless they changed. A new version only pre-downloads the data files this browser has saved before. Otherwise a file waits for its first use, since only the dictionary reads it and a phone may give each home-screen app its own storage.
- `mkdocs serve` hands out the unfilled `docs/sw.js`. Its empty file list caches nothing, so dev edits show on reload; keep the template valid JS for that reason.

## Verb tables (`docs/notes/tools/`, `docs/apps/verb-tables.html`)

Data flows from the sheet and the dictionary to JSON to the browser. There is no backend. **The dictionary is the source of truth for forms:** the verb tables page shows its cells, and the engine and sheet only fill what it doesn't have.

1. **Source:** the `words` tab of the owner's Google Sheet (link-shared; ID in `scripts/build_verbs.py` and the Makefile). Rows with part of speech exactly `verb` (not a substring match, which would also catch `adverb`). The fields used are `greek` (dictionary form), `attributes` (class a1/a2/b1/b2/c1–c4/irregular), `voice`, plus three columns the owner added for this: `future simple` (1sg, e.g. γράψω / γραφτώ), `aorist` (1sg, e.g. έγραψα / γράφτηκα) and `overrides`. Other scripts depend on the sheet's column order, so new columns go after the existing ones. Columns are read by header name.
2. **`scripts/build_verbs.py`** (stdlib only) downloads the CSV export, merges duplicate verbs, and writes `verbs.json` one verb per line. `verbs.json` is committed; the site never contacts the sheet.
3. **`greek-verbs.js`** is the conjugation engine (works in the browser and in Node). It derives every form from the dictionary form plus the two principal parts:
   - The pattern is detected from the ending; the sheet's class only breaks ties (πάω is a2, αγαπάω is b1) and a mismatch produces a note.
   - Accent rules work on syllable nuclei (digraphs, and an unaccented ι before a vowel is a glide). Past tenses use recessive accent, and the augment survives only while it carries the accent (έγραψα/γράψαμε, παρέλαβα/παραλάβαμε). One-syllable forms lose their accent.
   - Forms are strings with `|` between stem and ending (`γράψ|ουμε`). The UI uses this to highlight endings and tests strip it. Cells are arrays of alternatives (μιλάω / μιλώ); `ουν(ε)` notation collapses optional letters.
   - Per-verb exceptions come only from the `overrides` column: `past: ήθελα; imp: έλα, ελάτε; imp-cont: …; no perfective` (`—` means not used). Prefer an override over special-casing a verb in code; only είμαι is hardcoded.
4. **`verb-grid.js` + `verb-grid.css`** render the shared grid as a timeline, left to right: past (simple, continuous), present, future (continuous, simple), so the simple stem is on the outside and the continuous one in the middle. That's the order of the owner's sheet (the `verb tenses` tab) and the aspect map's table.
   - Each column's heading gives its aspect, Greek name and stem, with the simple stem's changed letters in bold. The aspects are coloured as on the aspect forks (continuous the accent, simple the warm colour, its columns tinted).
   - The futures are written out with θα, and the pasts' augment is highlighted (`augmentAt()`: an added ε/η, an ε for a prefix's last vowel, an η for the first vowel).
   - The imperatives sit under the futures, singular over plural, and the perfects along the timeline (είχα, έχω, θα έχω + participle). The να forms are written out underneath.
   - It shouldn't scroll on a desktop. The verb tables, conjugation patterns and dictionary pages are 1180px wide for it (prose capped at 75ch), which fits every word-list verb and 99% of the dictionary's. Windows under 1240px get slightly smaller type, and the five columns share the width evenly where their forms allow.
   - Phones (560px and under) scroll it sideways, with the person column fixed and the columns snapping beside it. There's no stacked layout; `.wide`/`.stacked` in the CSS are the dictionary's declensions'.
   - The other phone layout considered, one card per tense from top to bottom (A), is in `prototypes/verb-grid-timeline.html`, next to this one (C). Open it in a browser to compare before switching.
5. **Pages:** `apps/verb-tables.html` (search, a list grouped by class, URL hash = current verb) and `apps/conjugation-patterns.html` (one regular example verb per class; the c3/c4 examples are defined inline because they aren't in the sheet).

6. **`scripts/build_verb_forms.py`** (stdlib `sqlite3`, read-only) copies the grid's cells from the lemma database into the committed `verb-forms.json` (about 2,500 verbs, 2.9 MB, 320 KB gzipped), so the verb tables page doesn't load the dictionary. It has the sheet's verbs, keyed by the sheet's spelling, and every other verb headword it can find a table for. The verb tables page reads the forms; the dictionary page only reads which verbs are there.
   - Refresh with `make verb-forms` (about a minute) after `make dictionary`, and after `make sync` adds verbs. A verb missing from the file just shows the engine's forms. It reads docs/data's gzipped dictionary, the pinned build, so it matches what `make check-data` checks in CI; `DICT_DB=path` reads another (a `.db` or `.db.gz`).
   - Finding a table: the headword's own, then `form` (βοηθώ → βοηθάω), then the headword line's `active` link (σηκώνομαι → σηκώνω, whose passive cells are used), then the sheet's `active form`. With several tables, it takes the one listing the verb first.
   - The voice comes from which voice's present lists the verb, not from the sheet: deponents are tagged `passive`, but είμαι is `active`.
   - Rows tagged `rare`, `archaic` or `dated` are hidden unless the cell has nothing else. Elisions (`γράφ'`) are left out. The script prints anything it can't read.
   - A cell is a list, most usual first. `[]` means the form doesn't exist (a dash), `null` that the data doesn't say.
7. **`verb-forms.js`** (browser and Node) merges those cells over `conjugate()`, keeping its shape, and `cardHTML(verb, { conjugation })` shows the result.
   - A dictionary cell replaces the engine's, overrides included, and the dictionary's order is kept. The engine and its overrides only show in `null` cells and for the 6 sheet verbs with no table. There's no way yet to correct a dictionary form per verb.
   - `dictionaryVerb()` makes the verb object for a verb that isn't in the sheet: its principal parts are its table's 1st singular dependent and past (or `no perfective` without either), and the engine's notes about sheet columns are dropped.
   - The future, subjunctive and perfect are built from the merged present, dependent and `infinitive-aorist`.
   - The result's `generated` flags the cells the engine filled where the dictionary had nothing, and the grid marks them with an orange `*` and a footnote. Blank engine cells aren't flagged. A sheet verb with no table, and a dictionary verb with no simple stem at all, get one note each above the grid instead.
   - Ending highlights come from the engine's forms in the same cell: same word, else same ending, else same stem, else none.
   - `apps/conjugation-patterns.html` and the drill still use the engine alone, so they can differ from the verb tables.

When changing the engine, run `make test` and also diff all generated forms against the previous commit's engine. Most verbs aren't in `EXPECTED`, so the checks alone can miss regressions.

## Aspect forks (`docs/notes/tools/aspect-forks.md`, `docs/apps/aspect-forks.html`)

A verb's present forking into its two stems, imperfective and perfective, each with its past and future, with the augment and the changed letters highlighted. Active verbs only. **`aspect-fork.js`** (browser and Node) draws it from a conjugation, normally `verbToShow()`'s, so it shows the same forms as the verb tables. It generates no forms:
- `analyse(conjugation, verb)` compares the 1st singular present, past continuous, aorist and dependent, ignoring accents and diaeresis, and returns them in a bracket notation: `[έ]` augment, `{ψ}` changed or added in the perfective, `(ν)` lost in the perfective, `<γ>` added in the imperfective. `forkHTML()` turns it into spans.
- **Groups** come from rules on the end of the present and dependent stems (labials, velars, dentals, ν → σ, -ησ- ...), in `GROUPS`. The word list's class decides b1/b2, else the 2nd singular. A verb that fits no rule, whose pasts don't come from its stems (πήγαινα), or that has ή-/εί- on a consonant (ήθελα, είδα) is `irregular` and gets a one-line note, no fork. Passives return null.
- Notes on single verbs are generated (internal augment, an extra letter change, -ηκ-). There are no hand-written ones; don't add any.
- Always shown, never folded: under the grid on the verb tables page and in dictionary entries, and on the aspect forks page, which groups the word list's active verbs. `notes/tools/aspect-forks/#κλείνω` opens a verb, `#labials` a group.
- `tests/test_aspect_forks.js` checks hand-checked groups, markup and notes, and that every dictionary verb's markup spells its forms. `--groups` prints the counts (about 1,880 active verbs, 95 irregular). Run it after changing the rules or `verb-forms.json`; `make verb-forms` and `make sync` do.

## Aspect map (`docs/labs/aspect-map.md`, `docs/apps/aspect-map.html`)

The labs app's first page: every active dictionary verb as a flow chart (d3-sankey) from the ending of its present, through its aspect-fork group, to what its perfective stem does, then each group's share of the verbs against its share of usage. Clicking a band, a box or a group lists its verbs in a table: past perfective, past continuous, present, future continuous, future perfective, then the meaning.
- **Data:** `scripts/build_aspect_map.js` (Node) writes `docs/data/aspect-map.json`: the endings and outcomes (`endings`, `signatures`), then one verb per line. Each verb goes through `verbToShow()` and `analyse()`, so its group and markup are the aspect forks'. The script adds:
  - `ending`: from the present's 1st singular, with -χνω, -σσω and -ττω as velars and -πτω and -φτω as labials. All contracted verbs share one ending, -ώ / -άω: their group tells b1 from b2.
  - `signature`: from the letters `analyse()` marks as added in the perfective stem (`{ψ}`), or from the group when nothing is added (strong, same, no perfective, irregular). Irregular stays one band; it isn't split further.
  - `f`: the dictionary's frequency (subtitle counts of the dictionary form only, a rough ranking), and `english`: the word list's, else the first gloss.
  - Spellings with the same table (αγαπώ, αγαπάω) are one verb, under the word list's spelling, with their frequencies added (`also`).
- `make aspect-map` rebuilds it; `make sync` and `make verb-forms` run it, since it follows `verbs.json` and `verb-forms.json`. Commit the JSON with them.
- **Colours** are one per outcome, not from `theme.css`: the dataviz skill's reference categorical palette in its fixed order, checked with its validator on the default theme's surfaces in both modes, and greys for no perfective and irregular. They stay the same in every colour theme. Every outcome is labelled, since several are under 3:1 on the light surface.
- d3 7.9.0 and d3-sankey 0.12.3 are vendored in `docs/vendor/d3/`, with their licences.

## Anki verb cards (`scripts/build_anki_verbs.js`, `exports/anki-verbs.json`)

The Anki sync tool in `anki/` pushes a "Greek Verbs" deck from this file with `./sync verbs` (`make push-verbs`). The cards show what the site shows, so the forms and highlights are worked out here in JavaScript rather than ported to Go.

- **Study plan** (`docs/data/study-plan.json`): the owner's weeks for learning the past tense, each with its focus and verbs in teaching order, and one `aspect: true` week for the cloze sentences. `current` is the week reached, the one source for both Anki and the verb timeline drill: `make week WEEK=n` (or `all`) rewrites that line (`build_anki_verbs.js --week n`), rebuilds the export and pushes the verbs, and a commit and push deploys the drill. `noSimple` lists verbs the plan teaches with one past (θέλω), which the drill doesn't ask the simple forms of. Each verb gets `week` (unlisted verbs get `plan.later`, the week after the last), and each sentence the later of its verb's week and the aspect week. A listed verb that isn't active in the sheet (είμαι, έρχομαι, κάθομαι, γίνομαι) still gets a card: `analyse()` draws no fork for it, so its 1st singular forms come straight from `verbToShow()`, unhighlighted, in the irregular or no-perfective group. The script fails if a listed verb has no card.
- **Verbs:** the word list's active verbs and the plan's, by week, in the plan's order within a week, then the unlisted ones in `AspectFork.GROUPS` order (regular groups first, irregular last). That becomes Anki's new-card order for notes created after this. Each has its 1st singular present, past continuous, aorist and `θα` future, plain and as `markHTML()` spans, the group's name, rule and note, and the fork's notes.
- **`recognize`** is the form for an aorist → present card, set for the irregular, strong and no-perfective groups.
- **`example`** is the verb's past simple sentence from `aspect-sentences.json`.
- **`cloze`** holds every past-tense sentence from `aspect-sentences.json`, with the answer wrapped as `{{c1::έγραψα::γράφω}}`. The answer is found with `answersIn()`, as in the drill. The English keeps its `*marks*`: the card's front shows it, with the verb in bold, above the Greek blank. That gives the person, which the Greek often drops, so the card tests the aspect and the form.
- Committed, one item per line, so the diff shows which cards a push will change. `make sync` and `make verb-forms` rebuild it. The script exits non-zero if a verb has no forms or a sentence's answer can't be found.
- Don't rename fields without changing `anki/internal/verbs` in the same commit, and run `make anki-test`.

## Anki sync tool (`anki/`)

A Go CLI (cobra) that reads the sheet through the Sheets API with a service account and writes to Anki through AnkiConnect. The sheet is the source of truth; nothing is pulled back. `anki/README.md` documents it in full.

- **Config and secrets** are in `~/.config/sync/` (`config.yaml`, `service-account.json`, TTS keys), never in the repo, which is public. The sheet ID stays in that config for the Go tool and the skills.
- **`./sync push`** (`make push-words`): one note per row of the words tab in the "Greek" deck, with change detection by checksum and Greek audio from ElevenLabs or Google TTS.
- **`./sync verbs`** (`make push-verbs`): the "Greek Verbs" deck from `exports/anki-verbs.json`. `--cards` sets the file, else `verbs.cards_path` in the config. Run it after `push`, since a verb's present reuses the vocabulary card's audio. The export decides which verbs are in; the sheet must list them as verbs, and gives their meaning.
  - **Study plan:** notes are tagged `plan::week-N` (`plan::later` for unlisted verbs). Every push follows the export's `plan.current`: it unsuspends the new cards of weeks 1 to it and suspends later weeks' new cards (`later` releases everything; 0 suspends nothing). `--week n` overrides it for one push, which `make week WEEK=n DRY=1` uses to preview. Cards that have been reviewed are never suspended or unsuspended. AnkiConnect can't reposition new cards, so a note's place in the new-card queue is set when it's created.
- Both the site (`scripts/build_verbs.py`, CSV export) and the tool (Sheets API) read the words tab, with their own filters. A column change in the sheet has to be checked against both, and against the skills.
- Go code and tests: `anki/internal/` (anki, sheets, sync, verbs, tts, mapper, ...), `anki/pkg/models/`. `.github/workflows/anki.yml` runs `go vet`, `go test` and a build on changes to `anki/`, `exports/` or the export script.
- `anki/internal/verbs/export_test.go` decodes the committed `exports/anki-verbs.json` strictly, so a field the script writes but Go doesn't read, or a required field left empty, fails the Go tests. Rebuild the export (`make anki-verbs`) before running them after changing the script.

## Active or passive drill (`docs/drills/`, `docs/apps/passive-verbs.html`)

Present tense: an English sentence, and the learner types the Greek verb, choosing the active or the -μαι form and the person. It replaced an older conjugation-only passive drill and kept its URL (`drills/passive-verbs/`), so links and installed apps still work.

- **Verbs:** the sheet's passives whose `active form` is also in the sheet, those active partners, and the deponents except είμαι.
- **Sentences:** `voice-sentences.json`, one object per line: `verb` (dictionary form), `person` (`1sg`…`3pl`), `reason`, `en`, `el`, and an optional `note`. Reasons are `object` or `intransitive` for active verbs, `self`, `each`, `done` or `happens` for passives, and `deponent`. Nothing else is stored: the voice, the active partner, which word is the answer and the paradigm all come from `verbs.json` through `greek-verbs.js`. Sentences use only words from the words tab.
- **`voice-drill.js`** (browser and Node) has the logic the page and the test share: present forms with `ουν(ε)` expanded, finding the answer word in a sentence, and grading (correct, accent, spelling, wrong person, wrong voice).
- **`tests/test_voice_sentences.js`** runs in `make test`, `make sync` and CI. It fails when a sentence's Greek doesn't contain exactly one word that is its verb in its person, when the reason doesn't fit the voice, when "you" isn't marked (sg) or (pl), or on duplicates. A changed verb in the sheet can break sentences, which is why `make sync` runs it. `--gaps` lists verb/person pairs with no sentence; βλέπομαι in the singular and most of βάζομαι are left out on purpose.
- **Page:** pairs come back to back (the same verb once active, once -μαι), unseen sentences come first until a verb's sentences are used up, persons with more misses come up more often, and missed sentences come back a few turns later. Progress is per device, in localStorage (`gav-history`, `gav-seen`, `gav-settings`).
- **Marking** (both drills): Exact, Accents optional (the default) or Forgiving decides whether `grade()`'s `accent` and `spelling` results count as right for the score, streak and retries (`MARKING` and `countsAsRight()` in `voice-drill.js`). Wrong person, voice, aspect, tense and θα / να never do. Either way the feedback lights up the letters that differ (`changes()`), and the history keeps the raw result.

## Tense and aspect drill (`docs/drills/tense-aspect.md`, `docs/apps/tense-aspect.html`)

Active verbs only, since the owner hasn't learned the passive past yet. The learner reads an English sentence with one verb marked, `*like this*`, and types the Greek, with θα or να when the form takes one. Seven cells are drilled: the present, the past (continuous/simple), the future (θα + continuous/simple) and after να (continuous/simple).

- **Sentences:** `aspect-sentences.json`, one object per line, with these fields:
  - `verb`: an active verb in verbs.json.
  - `person`, `en`, `el`, and an optional `note`.
  - `tense`: `present`, `past`, `future` or `na`.
  - `aspect`: `continuous` or `simple`. The present is always `continuous`.
  - `reason`: `ongoing` or `repeated` for the continuous, `once` for the simple.

  Use only words from the words tab. Write a verb's two aspects in the same tense where both are natural, so the page can pair them. Verbs with one form for both aspects get one sentence per tense: κάνω, περιμένω, σερβίρω, προσφέρω, and πάω (whose continuous sentences are under πηγαίνω). έχω and ξέρω get continuous sentences only.
- **Forms come from the verb tables' merge** (`verbToShow()` in `verb-forms.js`, so the dictionary's cells), not from the engine alone. A change to `verb-forms.json` can therefore break sentences, which is why `make verb-forms` and `make sync` run the test.
- **`aspect-drill.js`** (browser and Node) holds what the page and the test share:
  - `CELLS`: each cell's particle, and where its forms are in `conjugate()`'s shape.
  - `answersIn()` finds the answer in a sentence: the form, with its particle in front. Object pronouns and μη(ν) may stand between: θα το γράψω.
  - `grade()` returns one of: correct, accent, particle (right verb form, θα or να missing or wrong), spelling, wrong person, wrong aspect, wrong tense, wrong. It reuses `voice-drill.js`'s helpers.
- **`tests/test_aspect_sentences.js`** fails in these cases:
  - a sentence's Greek doesn't contain exactly one matching form;
  - the verb has no form for that cell;
  - the reason doesn't fit the aspect;
  - the English doesn't mark the verb once;
  - "you" isn't marked (sg) or (pl);
  - a sentence is a duplicate;
  - an active verb has no sentences.

  `--gaps` lists the verb/cell pairs with no sentence.
- **Page:**
  - A verb's two aspects in one tense come back to back.
  - Tenses with more misses come up more often, and missed sentences come back a few turns later.
  - Chips turn each tense on or off.
  - Marking works as in the active or passive drill.
  - Progress is per device, in localStorage (`gta-history`, `gta-seen`, `gta-settings`).

## Verb groups drill (`docs/drills/verb-groups.md`, `docs/apps/verb-groups.html`)

The word list's active verbs, sorted by what the perfective stem does with σ, then the simple future typed after θα. The past and future aren't shown before the answer, since working out the change is the point.

- **`verb-buckets.js`** (browser and Node) folds the aspect forks' groups into six buckets with fixed buttons (keys 1–6): ψ (labials, -εύω), ξ (velars, -ζω that take ξ), σ (dentals, vowel stems, -νω, -αίνω → -ησ-), -ήσω (b1, b2), no σ (liquids, strong aorists, same form, no perfective) and irregular. `why()` writes the reason from the verb's own stem; `futureAnswers()` reads the simple future from `verbToShow()`'s forms (the present for έχω, ξέρω); `gradeFuture()` returns correct, accent, spelling, present (θα + the present, the continuous future) or wrong. Nothing is stored or generated: the group comes from `analyse()`, so it follows `verb-forms.json` and `aspect-fork.js`.
- **`tests/test_verb_buckets.js`**: every group is in one bucket, hand-checked verbs land where they should, and every active verb gets a bucket, a reason with no bracket marks, and a future its own answer passes. `make sync` and `make verb-forms` run it.
- **Page:** a group is picked first, weighted by the square root of its size and by misses, then one of its verbs, unseen ones first; missed verbs come back a few turns later. Rounds of 10 end with the missed pairs to say out loud. After each answer, the continuous (present, θα + present, past continuous) and simple (θα, να, aorist) forms side by side, with the fork's highlights. Chips choose which groups' verbs come up; all six buttons stay. Marking works as in the other drills.
- Progress is per device, in localStorage (`gvb-history`, `gvb-seen`, `gvb-settings`).

## Verb timeline drill (`docs/drills/verb-timeline.md`, `docs/apps/verb-timeline.html`)

The study plan's verbs, up to its `current` week, so a `make week` moves the drill with the Anki deck. Two ways to practise: an English verb ("you (pl) were writing") with four Greek cards, or a Greek form and the verb's empty grid of persons by cells, to tap where it goes. Either way the grid fills in afterwards, with the asked cell and a wrong pick marked.

- **Cells:** the verb grid's five, in its timeline order: past simple, past continuous, present, future continuous, future simple. The page draws them as a strip of slots under past, now and future, the asked one filled: a dot for the simple aspect, a line for the continuous, in the aspect colours (`--warn`, `--accent`). Persons get an icon, one figure or two, and "you" a sg/pl tag. Before the plan's aspect week only the simple past and future and the present are asked, plus the only past and future of a verb with no simple forms (ήμουν, είχα), which are labelled just Past and Future.
- **Forms** come from `verbToShow()`, so the verb tables' cells, every spelling accepted. Where the dictionary lists another present first (πηγαίνω for πάω), the present and continuous future use the headword's (πάω, πας). A form in two places (κάνω's έκανα, είναι) is right in either.
- **English** is built from `docs/data/verb-english.json`: each plan verb's base, past and -ing, with the 3rd singular by rule, `stative` for verbs whose continuous English is wrong (used to see, will understand), and `cells` for phrases no rule makes (μπορώ: can, could). A new plan verb needs an entry there.
- **`verb-timeline.js`** (browser and Node): `planState()`, `verbOf()`, `drillCells()`, `english()`, `placesOf()`, `choices()` (the other aspect, the other number, the same person's other tenses, then the rest; no repeated text, no wrong card that's a right spelling) and `mistake()` (number, person, aspect, tense, other).
- **Page:** the newest week's verbs half the time when earlier weeks are on; cells and persons weighted by misses, the second persons a little more; misses come back a few questions later. Chips turn weeks and the two directions on or off. Progress per device in localStorage (`gvt-settings`, `gvt-history`).
- **`tests/test_verb_timeline.js`**: every plan verb has English and a form in every drilled cell, hand-checked forms and English, the cards for every cell and person, κάνω and είναι's double places, and the plan's weeks. `make sync` and `make verb-forms` run it.

## Noun drills (`docs/drills/noun-gender.md`, `agreement.md`, `numbers.md`, `prepositions.md`)

Noun gender, agreement (article + adjective + noun in a case), numbers and prepositions draw from the word list's nouns and adjectives, with the dictionary's forms. No noun or adjective form is generated; only the article and the numbers are fixed tables in code.

- **`words.json`**: the words tab's nouns and adjectives (`greek`, `english`, `pos`, `gender`, `tag`), written by `scripts/build_verbs.py` next to `verbs.json`. `gender` is the sheet's `attributes` column, `invariable` for ο/η γιατρός.
- **`declensions.json`** (`scripts/build_declensions.js`, Node, through `greek-dictionary.js`'s `declensions()` and `adjectiveDeclensions()`, so the cells are the dictionary page's): one word per line, `{ greek, pos, gender, cells }`, plus `name: true` for proper names (Ελλάδα, Απρίλιος; `declensions(word, "name")`) and `indeclinable: true` (ταξί). The word list's gender wins over the table's; the script prints disagreements and the words with no table (about 55: multi-word nouns, plurals the dictionary files under a singular, spellings it files under another, like αυγό for αβγό). Rebuild with `make declensions` after `make sync` (which runs it) or a new dictionary.
- **`noun-drill.js`** (browser and Node): articles and the ν rule (`articleForms`: τη before most consonants, την before a vowel and κ π τ ξ ψ), phrases as slots (`phrase()`), and `gradePhrase()`, which aligns the typed words to the slots and names a wrong form by its case, number or gender. `ADJECTIVE_TAGS` is a small hand-made list of which adjectives suit which noun tags, so the agreement drill doesn't pair "hungry" with "spoon"; adjectives not in it aren't drilled.
- **`number-words.js`**: cardinals 0 to 999.999.999 in words, by gender and case, with spelling variants (εφτά/επτά), following `notes/grammar/numerals.md`.
- **`preposition-drill.js`** and `preposition-sentences.json`: one object per line, `prep` (`σε`, `από`, `δίπλα σε`… or `none`), `noun` (word list spelling), `en` with the phrase `*marked*`, `el`, `answer` (as it appears in `el`), optional `also` (other accepted answers) and `note`. `analyse()` reads the answer as preposition + accusative against the noun's table.
- Progress is per device in localStorage: `gng-*` (noun gender), `gag-*` (agreement), `gnm-*` (numbers), `gpp-*` (prepositions).
- `tests/test_nouns.js` checks the data and grades every phrase the agreement drill can ask for against its own answer; `test_numbers.js` checks hand-checked numbers; `test_preposition_sentences.js` checks every sentence against its noun's table and the grader.

## Object pronoun drill (`docs/drills/object-pronouns.md`, `docs/apps/object-pronouns.html`)

Weak pronouns and where they go. `pronoun-sentences.json`: one object per line, `rule` (`before`, `negation`, `particle`, `imperative`, `dont`), `en` with the verb phrase `*marked*`, `el` (with the referent before the gap, so its gender shows), `answer`, optional `also` and `note`. **`pronoun-drill.js`** grades: correct, accent (the second accent of διάβασέ το), order, pronoun, particle, spelling, verb. τη/την, δε/δεν and μη/μην are accepted wherever the ν may drop. `tests/test_pronoun_sentences.js` checks each answer is built the way its rule says (`ruleProblem`). Progress: `gop-*`.

## Shared drill pieces

The six newer drill apps share `docs/stylesheets/drill.css` (layout and fonts) and `docs/javascripts/drill-kit.js` (storage, feedback box, score, tabs, slip cells). The two gap-fill drills, prepositions and object pronouns, also share `gap-drill-page.js` (the page) and `gap-sentences.js` (finding and blanking the answer in the Greek). The older passive and tense-aspect apps still inline their own.

Marking works in these drills as in the verb drills, through `voice-drill.js`'s `MARKING` and `countsAsRight()`: `DrillKit.marking()` draws the radios, and `DrillKit.counts()` maps their slips onto it (`accent`, `spelling`, and `n` for τη where the ν must stay, marked like a typo). Forgiven slips also count as right in Where you slip; the feedback lights up the letters that differ (`changes()`).

## Dictionary (`docs/apps/dictionary.html`)

A Greek ↔ English dictionary that runs entirely in the browser. It's an app of its own at `dictionary/`, so `dictionary/#σπίτι` opens a word.

- **Page:** `docs/dictionary/index.md` is a full-page app (`overrides/app.html`, see Apps): the bar, with a back link to the hub, and the dictionary. The point is that the app is only a dictionary, so don't add links to the notes there.
- **Saved words** (`docs/javascripts/saved-words.js`, loaded by the site and by the app): the pin next to an entry's headword saves the word, and the history button in the bar (`saved_words: true` in front matter) opens a picker-style dialog listing them, newest first. Picking one sets the frame's hash; × removes one, and Clear all empties the list, with an undo until the dialog closes. Per device, in localStorage (`gdict-saved`): `{ word, gloss, pos }`, by spelling, with the gloss and part-of-speech colour kept from when it was saved, since the page has no dictionary. The frame and the page follow each other's changes through storage events.

- **Reading mode** (the Read tab, hash `#read`; `docs/javascripts/reading.js`, browser and Node): paste a text and every Greek word becomes tappable. A tap opens a card under the word (over it near the bottom of the window): each headword the word can be, at most three, with its article, part of speech, the pin, which form was written ("είπα: past simple, 1st singular") and its first meanings, and "Full entry →", from which Back returns to the text at the same place.
  - `candidates()` finds headwords by spelling only (`headwordsOf()` in `greek-dictionary.js`, no sound matches), keeping exact spellings where there are any (που, not πού), except for words in capitals. Elisions keep their apostrophe (σ’, stored with ’), with a few the dictionary lacks mapped in `ELISIONS`.
  - θα, να, δεν, μη/μην and ας have no entry in the dictionary, so `PARTICLES` gives each a one-line note, which the card says is reading mode's. Add to it only for words the dictionary lacks.
  - `describe()` labels the form from the cells of the headword's tables that hold it (`formTags()`), the headword lines' tags only when no table has it. `labelOf()` turns Wiktionary's tags into the label.
  - Words with no headword (names, slang, typos, ’ρθω) get a dotted underline and no card. The text is kept per device in localStorage (`gdict-reading`), one at a time. The dictionary doesn't track which words the learner knows; don't add known/new highlighting.
  - The list for the sheet shows beside the text (under it below 900px), and + on a card adds the word with the card's entry (see below).
  - `tests/test_reading.js` checks splitting, candidates and labels against the database, and the sheet rows.
- **The list for the sheet** (`docs/javascripts/sheet-list.js`, loaded by the site and by the app, the sheet helpers also in Node): words to paste into the vocabulary sheet, separate from the saved words. The + next to each part-of-speech heading in an entry, and on reading mode's word cards, adds that headword with that entry, so μικρός can go in as an adjective and as a noun. The playlist button in the bar (`sheet_list: true` in front matter) opens a picker-style dialog with the list from either tab; reading mode also shows it beside the text. The copy button (in both) copies it as tab-separated rows for the words tab's columns C–H (`rows()`): english, greek, two empty columns for examples and notes, part of speech, attributes. A paste into column C fills the cells.
  - Each item is worked out in the app when it's added, since the page has no dictionary: the first meaning without its bracketed explanation (`sheetGloss()`), the part of speech in the sheet's words (`sheetPos()`), and the attributes, a noun's gender from its headword line (`invariable` for masculine or feminine, `nounAttributes()`) or a verb's class (the word list's, else the engine's pattern, with b1/b2 from the 2nd singular as on the aspect forks).
  - Per device, in localStorage (`gdict-sheet`): `{ word, english, pos, attributes, colour }`, one per headword and part of speech, oldest first (the paste order). Copying keeps the list; × removes a word, and Clear all empties it, with an undo (in the dialog until it closes, beside the text until the next add or copy). The frame and the page follow each other's changes through storage events (`sheet-list`).
- **Data:** `lemma_greek_en.db.gz` is the lemma SQLite dictionary (schema version 4, built from English Wiktionary via kaikki.org, CC BY-SA, so the page credits it), gzipped. The owner's copy is built in `../lemma` (`make sqlite` there, output `lemma_greek_en/lemma_greek_en.db`), and its developer guide is copied to `sqlite-database.md`. It changes about once a year: `make dictionary`, then `make verb-forms` and `make declensions`, then `make publish-dictionary`.
  - **It isn't in git** (23 MB; ignored). It's an asset on a GitHub release of this repo (`dictionary-YYYYMMDD`). The Makefile pins it by `DICT_URL` and `DICT_SHA256`, and `make fetch-dictionary` downloads it when missing; `build`, `serve`, `test` and CI run that first. A local file that isn't the pinned build is left alone, with a note, so a fresh `make dictionary` isn't overwritten. `publish-dictionary` creates the release with `gh` and rewrites the two pin lines; commit the Makefile after. Older copies remain in git history (before 2026-11-07); history was deliberately not rewritten.
  - Never write to the database, and refer to words by spelling (`#σπίτι`), since row ids change between builds.
- **Engine:** sql.js 1.14.2 is vendored in `docs/vendor/sql.js/` (no CDN, so it works offline). The app unzips the file with `DecompressionStream` and opens it in memory.
- **`greek-dictionary.js`** (browser and Node) ports the guide's Python reference: the `norm`/`phonetic`/Greeklish/English keys, Greek and English search, entry lookup. The keys must match the stored ones exactly; `tests/test_dictionary.js` recomputes them for every form. sql.js has no FTS5, so the English fallback for terms missing from `en_index` scans glosses with `LIKE` instead of using `sense_fts`.
- **`apps/dictionary.html`:** one search box. Greek input searches Greek. Latin input shows English and Greeklish results side by side, since it could be either. The hash is the open headword. Greek words in glosses link to their entries.
  - An open word has one section per entry (`entryHTML()`): the part of speech as a heading, the headword line, senses and etymology, then that entry's own tables. μικρός the adjective is followed by the adjective's declension, μικρός the noun by the noun's. `declensions()` and `adjectiveDeclensions()` return each table's `entry` id to match `lookup()`'s entries. The conjugation goes in the first verb entry, or after all of them when the word list has the verb but no entry is a verb.
- **A verb's entry shows its conjugation grid** (`conjugationHTML()`, drawn by `verb-grid.js`) after the senses, instead of linking to the verb tables. Before the first render the page waits for `verbs.json` and `verb-forms.json`, so a verb is never drawn from a guess when it has a table.
  - Which verb and forms come from `verbToShow()` in `verb-forms.js`, shared with the verb tables page so both always agree: the word list's verb (also under its other spelling, ξεχνάω → ξεχνώ), else the dictionary's table, else a guess.
  - A verb with a table in `verb-forms.json` shows the dictionary's own forms. Never call these guessed.
  - Only a verb with no table at all (about 700, like υποθέτω) is guessed: `principalParts()` supplies a future and aorist, the engine conjugates them, and the grid carries a "guessed" note.
  - The senses' `.ex` style is scoped to `.senses`, not `.entry`, because the grid (inside its entry now) uses `.ex` in its legend too.
- **A noun's entry shows its declension** (`declensionHTML()`), read straight from the database by `declensions()` in `greek-dictionary.js`: no data file and no engine. Nouns without a table (about 2,600) show nothing extra; their headword line already gives the plural.
  - One table per noun entry (37 nouns have two: two genders or two patterns), four cases by two numbers. A cell is a list, most usual first; `[]` is a dash (a form that doesn't exist, usually a genitive plural) and `null` means the table has no rows there. A number with no rows at all, like a noun with no plural, is left out.
  - Gender comes from the template (`el-nM-ος-οι-2a`), else the headword line. The article is added when drawing (`article()`), not stored; without a single gender (βάτος, 16 tables) there are no articles. The vocative takes none.
  - `nounForms()` cleans hand-made cells: several forms, articles and romanizations inside a cell, `(βάβες (váves))`. Tables declined by gender like adjectives (6, filed as nouns) are skipped.
  - Endings are split at the stem the template gives (`el-nN-ι-ια-2b`: σπίτ|ι, σπιτ|ιού), else at the letters all forms share. Rare, archaic and dated rows are hidden unless the cell has nothing else.
- **An adjective's or participle's entry shows its declension** (`adjectiveHTML()`), read from the database by `adjectiveDeclensions()` in `greek-dictionary.js`, in the same way as nouns. The entry's `pos` is `adj`, or its `pos_display` is `participle` (κουρασμένος).
  - One table per entry (about 5,900): four cases down, the three genders across, singular then plural. Four entries have two positive tables for one word: βαρύς (everyday βαριά, formal βαρεία), θαυματουργός and ευχετήριος (a feminine like the masculine), and καρδιακός (καρδιακιά). They're merged, each cell giving the forms of the table whose feminine the headword line lists first, then the other's as alternatives. Like the verb grid, it's one table on wide screens and one per number below 560px (`.wide`/`.stacked`). There are no articles; the column headings give the gender.
  - Only the positive degree. Comparative and superlative rows are dropped one by one, since some entries have tables of their own for them (ωραίος) and others mix them into the positive table (ελαφρύς).
  - Cells are built as for nouns (`cellOf()`): `[]` is a dash (the feminine genitive plural of -ης adjectives like αβανιάρης), and rare rows only count when the cell has nothing else. Endings are split at the letters every gender's forms share (καλ|ός, καλ|ή, καλ|ό).
- **The verb tables page** still opens from links like `verb-tables.html#υποθέτω,υποθέσω,υπέθεσα` (older dictionary links); for a verb that has a table, the table wins.
  - `principalParts()` works out the future and aorist from the dictionary's forms, which carry no labels. It tries each candidate pair through `greek-verbs.js` and keeps the one whose generated forms the dictionary also lists.
  - Candidates are filtered first: the aorist must share the future's consonants (κάπνισα/καπνίσω, not the imperfect κάπνιζα), and the verb's own present and imperfect, variant presents that are headwords, and unaccented forms are skipped.
  - It returns null when unsure, and then there's no link. `test_dictionary.js` checks it against the sheet's hand-entered parts, so re-run it after changing the engine.
