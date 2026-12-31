# CLAUDE.md

Personal Modern Greek study site (MkDocs Material). A hub at the root links to four apps (dictionary, drills, notes & tools, labs), each installable on its own. `.github/workflows/deploy.yml` deploys it to GitHub Pages (https://gataky.github.io/greek-notes/) on every push to `main` that touches more than `anki/` or `.claude/`. `anki/` is the owner's Go tool that pushes the same vocabulary sheet to Anki. There's no backend: data goes from the sheet and the dictionary to committed JSON to the browser.

## Layout

```
docs/                   the site
  index.md              the hub: cards for the four apps
  notes/                notes app: index.md (cards), grammar/ (the notes), tools/ (full-page tools), manifest
  drills/, labs/        index.md (cards), one full-page page per drill or lab, manifest
  dictionary/           index.md (full-page), manifest
  apps/                 standalone HTML apps, embedded by the pages above
  javascripts/          all JS: site-wide scripts (listed in mkdocs.yml) and the apps' modules
  stylesheets/          all CSS; theme.css holds every colour, text size and corner
  data/                 JSON the apps fetch, and the gzipped dictionary (downloaded, not in git)
  vendor/               sql.js/, d3/ (d3 and d3-sankey), vendored for offline use
  fonts/, icons/        self-hosted Greek font subsets, app icons
  sw.js                 service worker; must stay at the site root
overrides/              theme templates: main.html (every page), app.html (full-page apps), partials/
hooks/                  MkDocs hooks: apps.py, notes.py, redirects.py, version.py, pwa.py
scripts/                build_*.py / build_*.js: write docs/data/ and exports/
exports/                anki-verbs.json, for anki/ (not served)
prototypes/             mock-ups kept for reference (not served)
tests/                  test_*.js, run by tests/run.js
anki/                   the Anki sync tool (Go; its own README)
.claude/skills/         add-words (new sheet rows → site → Anki), and the sheet editors it runs: fill-verb-forms, update-examples-notes; add-notes (notes tab or class notes → notes pages)
```

Put new files by type, not next to the page that uses them. Apps refer to the rest with `../javascripts/`, `../stylesheets/`, `../data/` and `../vendor/`. Don't name a folder `assets/`: Material writes its own files there.

## Commands

Tools are pinned in `.tool-versions` (asdf: Python, Node, uv, Go), Python packages in `pyproject.toml` + `uv.lock` (uv uses asdf's Python, `python-preference = "only-system"`). `.envrc` (direnv) loads them; the Makefile works without it. MkDocs is capped below 2.0 because Material doesn't support 2.0.

```sh
make serve / build      # dev server at :8000 / mkdocs build --strict (CI fails on any warning)
make test               # build_themes.py --check, then tests/run.js: every tests/test_*.js (T="nouns verbs" for some)
make check-data         # fail if a committed generated file is stale (about a minute)
make check              # test, check-data, Go tests, build: what CI runs, plus Go
make sync               # sheet → verbs.json, words.json; rebuild declensions; test; rebuild anki-verbs, aspect-map
make verb-forms         # dictionary → verb-forms.json; test; rebuild anki-verbs, aspect-map
make declensions        # dictionary → declensions.json; test
make anki-verbs / aspect-map   # rebuild one export
make anki               # sync, push-words, push-verbs: the whole flow after editing the sheet
make push-words / push-verbs   # push one Anki deck
make week WEEK=n        # set study-plan.json's current week (or all), rebuild the export, push-verbs
make dictionary / publish-dictionary / fetch-dictionary   # see Dictionary data
make themes             # write the colour themes from scripts/build_themes.py
make dump               # print every verb's conjugation, for review
```

- The push targets take `DRY=1` and need Anki running with AnkiConnect. A push writes to the owner's Anki collection, so always preview with `DRY=1` first.
- `tests/run.js` runs every test file, carries on past failures and lists them at the end. Nothing keeps a list of tests, so a new `test_*.js` is picked up automatically. To check one verb's forms, add or edit its entry in `EXPECTED` in `tests/test_verbs.js`.
- **Generated files.** `declensions.json`, `verb-forms.json`, `exports/anki-verbs.json` and `aspect-map.json` are built from other committed files. Each script takes `--check`: it rebuilds in memory and fails if the committed copy differs (`scripts/output.js` does this for the Node scripts). `make check-data` runs all four in CI. A new script that writes a committed file should do the same and be added to `check-data`. CI can't check `verbs.json` and `words.json`, which come from the sheet.
- When changing the conjugation engine, also diff all generated forms against the previous commit's engine. Most verbs aren't in `EXPECTED`, so the tests alone can miss regressions.

## Site conventions

- **Notes** are Markdown in `docs/notes/grammar/`. Each needs a `nav` entry in `mkdocs.yml` (its title there is the bar's, so keep it short enough for a phone) and a card in `docs/notes/index.md`. No front matter: `hooks/notes.py` makes every note a full-page page. A note's path is its URL, so moving or renaming one breaks links to it.
- **Notes are references, not lessons.** They're for looking something up, so keep them short, and go deep only when the owner asks for it. `prepositions.md` is the model.
  - Open with the rule in a line or two, then one table. No introduction, and no "why" unless it helps remember the rule.
  - Each section is the same: a rule of one or two lines, then at most one table. Outside tables, give at most three examples, and at most one trap ("**Watch out:**").
  - A topic page's visible part is at most about three phone screens. A section that answers one question is a few lines.
  - Anything beyond that (finer points, more examples, formal words) goes under a last `## More` heading, in folds: `??? "Title"` with the content indented four spaces (`folds.css`), closed, one per question, with a title that says what's inside. Add a fold only when the owner asks for depth, or to keep material an older note already had.
  - Keep the headings other pages link to.
  - Rough notes wait in the sheet's `notes` tab (`date`, `source`, `topic`, `note`, `example`, `depth`, `status`; a blank `status` is waiting). The `add-notes` skill files them. No script reads that tab.
- **Colours** live only in `docs/stylesheets/theme.css`: `--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--accent`(`-soft`), `--good`/`--warn`/`--bad` (with `-soft`), `--aug`, and the dictionary's part-of-speech and gender colours, light and dark. Don't define colours anywhere else.
  - Every app in `docs/apps/` links `theme.css` first. The site loads it through `extra_css`, where it also sets Material's `--md-*` colours.
  - `theme-color` in the manifests and `main.html` repeats `--bg`. `pwa.js` keeps the phone's bars in step with light/dark and the colour theme.
  - Apps get dark tokens under both `prefers-color-scheme` and `[data-theme="dark"]`; site pages under `[data-md-color-scheme="slate"]`.
- **Text sizes and corners** also live only in `theme.css`: `--text-xs` to `--text-3xl` and `--radius-xs`, `-s`, `-l`, `-full`, each with a comment on its use. Elsewhere, use one of them (or `em`, relative to the text around it).
  - `tests/test_sizes.js` fails on any other size or corner in `docs/stylesheets`, `docs/apps`, `docs/javascripts` and `overrides`.
  - The same step looks the same size in Greek and in English, so don't make Greek bigger to match.
- **Colour themes** (`palette.js`) are `data-palette` on `<html>`, none for the default.
  - `scripts/build_themes.py` holds every theme's colours, and writes them between the `BEGIN THEMES` markers in `theme.css` and `palette.js`. Change colours there, never in the generated part.
  - The script also fixes contrast: text and pills need 4.5:1, part-of-speech bars 3:1, `--line` 1.7:1.
  - `make test` fails if the generated part is out of date.
  - `overrides/main.html` sets the theme from localStorage before the page draws. The manifests and icons keep the default's colours.
- **Greek font picker** (`greek-font.js`, `FONTS`): a choice registers the font's Greek subset as "Chosen Greek".
  - **Every font stack starts with `"Chosen Greek"`**, and every app loads `greek-font.js`. Until a choice is made, no such font exists and the stacks fall through to their own fonts.
  - The default Greek font is GFS Neohellenic, always as the self-hosted Greek-only subset "Greek Neohellenic" (`docs/fonts/`, `size-adjust: 124%`), so other letters fall through to Commissioner. `theme.css` defines it and the two stacks, `--display` (Greek) and `--body`; the site pages' `--gn-greek` and `--gn-body` are the same two.
- **Theme and font choices reach the app frames.** The page passes a new colour theme or font into its frames, and `drill-frame.js` passes them into frames that load later. The pickers share `pickers.css` (`.picker*`).
- **Tables** on note pages (`tables.css`) match the verb grid (`verb-grid.css`); keep the two looking alike.
  - Plain Markdown tables need no markup: `tables.js` marks Greek cells `lang="el"`, and the other cells are muted as glosses. Bold in a Greek cell shows in the accent colour.
  - Paradigm grids are hand-written HTML: `<div class="grid-card"><table class="grid">`, with these classes:
    - `th.group`/`th.sub` headings, `td.who` row labels, `td.gloss`;
    - `span.end` (accent), `span.pre` (muted), `td.gap` spacer columns;
    - an optional `p.grid-note` underneath.

    Row labels can shorten on phones: `masc<span class="full">uline</span><span class="abbr">.</span>`.
- Drills focus the answer box only with a fine pointer (`AUTO_FOCUS`). On a phone it would open the keyboard and make the page jump.

## Apps and full-page pages

- `hooks/apps.py` (`APPS`) puts each page in the app whose folder holds it. It gives the templates that app's names (from its manifest), its part of `nav` (one `nav` in `mkdocs.yml` serves all apps) and `site_name`.
- The hub's manifest (`docs/manifest.webmanifest`) is scoped to the whole site, and the other apps are nested in it. Its id is the old notes app's, so don't change it.
- Icons are `docs/icons/<app>-{512,192,180}.png`. Their source is `scripts/icon.html?app=`, with the commands to render them.
- **Old URLs:** `hooks/redirects.py` writes redirect pages at the old `grammar/` and `tools/` addresses, keeping the `#fragment`. Never put a new page at an old address. The hub forwards a Greek `/#σπίτι` to `dictionary/#σπίτι`.
- **Full-page pages** (`template: app.html`): every page. The hub, notes, drills, labs, tools and the dictionary. They have no Material header, menu or footer (hidden by `app-page.css`; they stay in the page for instant navigation), only a sticky bar (`app-bar.js`). Front matter:
  - `app: x.html`: the app in `docs/apps/` to show in an iframe. The page's Markdown then becomes the ⓘ popover. Keep it short.
  - `back`, `back_label`: where the back link goes, relative to the site (`""` is the hub).
  - `pass_hash: true`: forward the page's `#fragment` into the frame (`notes/tools/verb-tables/#γράφω`).
  - `saved_words: true`, `sheet_list: true`: the dictionary's two bar buttons.
  - `notes_search: true`: the notes' search button. `note: true`: a note's look (`notes.css`). `hooks/notes.py` sets both on every note.
- Without `app` (the hub, the notes, and the notes', drills' and labs' lists), the Markdown is the page. Their cards (`a.app-card`) use directory links, which the strict build doesn't check, so check them by hand.
- Nothing links to the bare `apps/x.html` files. `drill-frame.js` (site-wide) hides the app's `<header>` (unless the iframe has `data-keep-header`), sizes the iframe and passes `data-theme` in.
- **Notes search** (`notes-search.js`): the notes' own, in place of Material's, which is off (`plugins: []`).
  - `hooks/notes.py` writes `notes/search.json` at build time, one entry per section and fold, and gives each fold an id (`more-<title>`) so a result can open it.
  - It ignores accents, case and final sigma. `tests/test_notes_search.js` checks the matching and order.
- **Build stamp:** `hooks/version.py` puts the commit into `config.extra.build`, and `overrides/partials/build.html` shows it on every page. There's no `repo_url`, on purpose: it would add Material's GitHub button to the header.

## Offline (PWA)

- One service worker, `docs/sw.js`, registered by `pwa.js`. After every build, `hooks/pwa.py` fills in the worker's placeholders: every built file, the Google Fonts stylesheets, and a version stamp hashed from both. A new stamp replaces the installed cache. Nothing needs updating when pages are added.
- Large data files (`*.db.gz`) stay out of the stamp. They're in `DATA` with their own hash, and the worker keeps them in a separate cache, downloaded on first use and again only when they change.
- `mkdocs serve` serves the unfilled template, which caches nothing. Keep the template valid JS.

## Verbs

**The dictionary is the source of truth for forms.** The engine and the sheet only fill cells the dictionary doesn't have.

1. **The sheet:** the `words` tab of the owner's Google Sheet. Its ID is in `scripts/build_verbs.py` and the Makefile.
   - Verb rows are the ones whose part of speech is exactly `verb`; a substring match would also catch `adverb`.
   - Columns are read by header name. Other scripts and the Anki tool depend on the column order, so new columns go after the existing ones.
   - Used: `greek`, `attributes` (class a1/a2/b1/b2/c1–c4/irregular), `voice`, `active form`, `future simple`, `aorist`, `overrides`.
2. **`scripts/build_verbs.py`** writes `verbs.json`, and `words.json` (nouns and adjectives), one item per line. The site never contacts the sheet.
3. **`greek-verbs.js`**, the engine, derives every form from the dictionary form plus the two principal parts. It works in the browser and in Node.
   - Forms are strings with `|` before the ending (`γράψ|ουμε`), and a cell is a list of alternatives.
   - Per-verb exceptions come only from the sheet's `overrides` column (README documents the format, `parseOverrides()` reads it). Prefer an override over special-casing a verb in code; only είμαι is hardcoded.
4. **`scripts/build_verb_forms.py`** copies the grid's cells from the dictionary into `verb-forms.json`: the sheet's verbs plus every verb headword with a table, about 2,500 verbs.
   - It reads `docs/data/`'s pinned dictionary (`DICT_DB=path` for another).
   - It looks for a table in this order: the headword's own, then its `form` link, then its `active` link (passive cells), then the sheet's `active form`.
   - The voice comes from the dictionary, not the sheet.
   - A cell's `[]` means the form doesn't exist; `null` means the data doesn't say.
5. **`verb-forms.js`** merges those cells over `conjugate()`.
   - `verbToShow()` is the one entry point for "which verb and forms to show". The verb tables, dictionary, aspect forks, drills and Anki export all use it, so they agree.
   - A dictionary cell replaces the engine's, overrides included. The engine only shows in `null` cells and for sheet verbs with no table, and `generated` flags those cells (an orange `*`).
   - There's no way yet to correct a dictionary form per verb.
   - `apps/conjugation-patterns.html` uses the engine alone.
6. **`verb-grid.js`** draws the grid as a timeline, left to right: past simple, past continuous, present, future continuous, future simple.
   - On a desktop it shouldn't scroll: those pages are 1180px wide for it.
   - Phones (≤560px) scroll it sideways, with the person column fixed.
   - An alternative phone layout is in `prototypes/verb-grid-timeline.html`.

**Aspect forks** (`aspect-fork.js`) shows a verb's present forking into its imperfective and perfective stems. It generates no forms.
- `analyse()` marks the 1st singular forms: `[έ]` augment, `{ψ}` changed or added in the perfective, `(ν)` lost in it, `<γ>` added in the imperfective.
- Groups come from rules on the stem endings (`GROUPS`). A verb that fits no rule is `irregular`, with a one-line note.
- Notes on single verbs are generated only; don't add hand-written ones.
- `#κλείνω` opens a verb on the aspect forks page, `#labials` a group.

**Aspect map** (labs, d3-sankey) draws every active dictionary verb as flows: present ending → group → what the perfective stem does.
- Its data is `scripts/build_aspect_map.js` → `aspect-map.json`.
- Its colours are one per outcome, from the dataviz skill's categorical palette, the same in every colour theme. They're the one exception to "colours only in theme.css".

## Anki

**Export** (`scripts/build_anki_verbs.js` → `exports/anki-verbs.json`). The cards show what the site shows, so the forms and highlights are worked out in JS, not ported to Go.
- **Study plan** (`docs/data/study-plan.json`): the owner's weeks for learning the past tense.
  - `current` is the week reached. It's the one source for both Anki and the verb timeline drill, and `make week` rewrites it.
  - `aspect: true` marks the week the cloze sentences start; `noSimple` lists verbs taught with one past only.
  - Verbs come out by week, then the unlisted ones in `GROUPS` order. That sets Anki's new-card order when a note is created; it can't be changed afterwards.
- `cloze` holds every past-tense sentence from `aspect-sentences.json`, with the answer as `{{c1::έγραψα::γράφω}}`. `example` is the verb's past simple sentence.
- The script fails if a listed verb has no card or a sentence's answer can't be found.
- `anki/internal/verbs/export_test.go` decodes the committed export strictly. When changing a field, change `anki/internal/verbs` in the same commit, rebuild the export, and run `make anki-test`.

**Sync tool** (`anki/`, Go, cobra). It reads the sheet through the Sheets API and writes to Anki through AnkiConnect. Nothing is pulled back. `anki/README.md` has the details.
- Config and secrets live in `~/.config/sync/`, never in the repo, which is public.
- `./sync push` writes the words tab to the "Greek" deck, with TTS audio.
- A row with a `main word` (column R, with `variant type` `formal` or `variant` in S) is a secondary word: it has no card and shows on the back of its main word's card. A push deletes the note it had and clears its Anki ID; the site and the verb deck still use the row.
- `./sync verbs` writes the export to the "Greek Verbs" deck. Run it after `push`, since it reuses the vocabulary cards' audio.
- Notes are tagged `plan::week-N`. Each push unsuspends the new cards of weeks up to `current` and suspends later weeks' new cards. Reviewed cards are never touched.
- The site (CSV export) and the tool (Sheets API) read the words tab with their own filters. Check a sheet column change against both, and against the skills.

## Drills

Each drill is a page in `docs/drills/` and an app in `docs/apps/`, with a browser-and-Node module that holds the logic the page and its test share. Progress is per device in localStorage under a per-drill prefix: `gav-` (active or passive), `gta-` (tense and aspect), `gvb-` (verb groups), `gvt-` (verb timeline), `gng-` (noun gender), `gag-` (agreement), `gnm-` (numbers), `gpp-` (prepositions), `gop-` (object pronouns).

- **Sentence files** are one object per line. Use only words from the sheet's words tab. Mark the verb or phrase in the English once, `*like this*`, and write "you (sg)" or "you (pl)".
- **Marking** (Exact / Accents optional / Forgiving) only decides whether accent and spelling slips count as right (`MARKING`, `countsAsRight()` in `voice-drill.js`). A wrong person, voice, aspect, tense or particle never counts as right.
- Every drill shares `drill.css`; an app's own `<style>` holds only what no other drill needs. All but passive-verbs and tense-aspect, which still inline those pieces, also share `drill-kit.js`. Prepositions and object pronouns share `gap-drill-page.js` and `gap-sentences.js` too.

**Active or passive** (`passive-verbs`, `voice-drill.js`, `voice-sentences.json`)
- Present tense: the learner picks the active or the -μαι form, and the person.
- Fields: `verb`, `person` (`1sg`…`3pl`), `reason`, `en`, `el`, `note`?
- `reason` is `object` or `intransitive` for active verbs, `self`, `each`, `done` or `happens` for passives, and `deponent`. Everything else (voice, partner, answer) comes from `verbs.json`.

**Tense and aspect** (`aspect-drill.js`, `aspect-sentences.json`)
- Active verbs only. The cells are present, past, future (θα) and να, each continuous or simple.
- Fields: `verb`, `person`, `tense` (`present`/`past`/`future`/`na`), `aspect` (`continuous`/`simple`; the present is always continuous), `reason` (`ongoing`/`repeated` for continuous, `once` for simple), `en`, `el`, `note`?
- Write both aspects of a tense where both are natural, so the page can pair them.
- Verbs with one form for both aspects get one sentence per tense: κάνω, περιμένω, σερβίρω, προσφέρω, and πάω (its continuous sentences are under πηγαίνω). έχω and ξέρω get continuous sentences only.
- Every active verb needs sentences, or the test fails. These sentences also become the Anki clozes.

**Verb groups** (`verb-buckets.js`): folds the aspect-fork groups into six buckets (ψ, ξ, σ, -ήσω, no σ, irregular), then asks for the simple future. Nothing is stored; it follows `analyse()`.

**Verb timeline** (`verb-timeline.js`): the study plan's verbs up to `current`.
- Each plan verb needs an entry in `docs/data/verb-english.json`: base, past, -ing, `stative`?, `cells`? for phrases no rule makes.
- Before the plan's aspect week, only the simple past, the simple future and the present are asked.

**Noun drills** (noun gender, agreement, numbers, prepositions) take their nouns from `words.json` and their forms from `declensions.json`. No noun or adjective form is generated; only the articles (`noun-drill.js`) and the numbers (`number-words.js`) are tables in code.
- `scripts/build_declensions.js` writes `declensions.json` through `greek-dictionary.js`, so the cells match the dictionary page. The word list's gender wins over the dictionary's.
- `ADJECTIVE_TAGS` in `noun-drill.js` pairs adjectives with noun tags. Adjectives not in it aren't drilled.
- `preposition-sentences.json` fields: `prep` (`σε`, `δίπλα σε`… or `none`), `noun`, `en`, `el`, `answer` (as written in `el`), `also`?, `note`?

**Object pronouns** (`pronoun-drill.js`, `pronoun-sentences.json`)
- Fields: `rule` (`before`/`negation`/`particle`/`imperative`/`dont`), `en`, `el`, `answer`, `also`?, `note`?
- Put the referent in `el` before the gap, so its gender shows.

**Tests:** each sentence file is checked against its grader and the verb or noun forms. `--gaps` on `test_aspect_sentences.js` and `test_voice_sentences.js` lists the missing sentences (βλέπομαι in the singular and most of βάζομαι are left out on purpose). A sheet or `verb-forms.json` change can break sentences, which is why `sync` and `verb-forms` run every test.

## Dictionary

A Greek ↔ English dictionary in the browser: sql.js (vendored) opens the gzipped SQLite file in memory. `dictionary/#σπίτι` opens a word. It's only a dictionary, so don't add links to the notes there.

- **`greek-dictionary.js`** ports `sqlite-database.md`'s Python reference: the search keys, Greek and English search, entry lookup.
  - The keys must match the stored ones exactly; `test_dictionary.js` recomputes them for every form.
  - sql.js has no FTS5, so the English fallback scans glosses with `LIKE`.
- **Entries:** one section per entry (`entryHTML()`), each followed by its own tables.
  - A verb's entry shows its conjugation grid, from `verbToShow()`. Before the first render, the page waits for `verbs.json` and `verb-forms.json`.
  - A verb with a table shows the dictionary's forms; never call those guessed. Only a verb with no table at all is guessed: `principalParts()` supplies a future and aorist, and the grid carries a "guessed" note.
  - Noun tables (`declensions()`) and adjective/participle tables (`adjectiveDeclensions()`, positive degree only) are read straight from the database. Articles are added when drawing.
  - Rows tagged rare, archaic or dated are hidden unless the cell has nothing else.
- **Reading mode** (`#read`, `reading.js`): a pasted text where every Greek word opens a card with its headwords.
  - θα, να, δεν, μη/μην and ας have no dictionary entry, so `PARTICLES` gives each a note. Add to it only for words the dictionary lacks.
  - Don't add known/new word highlighting.
- **Saved words** (`saved-words.js`, `gdict-saved`) and **the list for the sheet** (`sheet-list.js`, `gdict-sheet`) are per device. The frame and the page sync them through storage events.
  - The list copies as tab-separated rows for the words tab's columns C–H: english, greek, two empty columns, part of speech, attributes.
- **Dictionary data:** `lemma_greek_en.db.gz` (schema version 4, from English Wiktionary via kaikki.org, CC BY-SA; the page credits it).
  - The owner builds it in `../lemma` (`make sqlite` there).
  - It isn't in git. It's a GitHub release asset (`dictionary-YYYYMMDD`), pinned in the Makefile by `DICT_URL` and `DICT_SHA256`.
  - `make fetch-dictionary` downloads it when it's missing; `build`, `serve`, `test` and CI run that first. A local copy that isn't the pinned build is left alone, with a note.
  - For a new build: `make dictionary`, `make verb-forms`, `make declensions`, then `make publish-dictionary` (which creates the release and rewrites the pin). Commit the Makefile.
  - Never write to the database. Refer to words by spelling, since row ids change between builds.
