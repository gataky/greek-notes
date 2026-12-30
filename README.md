# Greek notes

My Greek site (https://gataky.github.io/greek-notes/) and the Anki sync tool (`anki/`). Pushing to `main` deploys. `make` lists the targets; CLAUDE.md has the details.

## New machine

```sh
asdf install && direnv allow && make install
```

The Anki tool's config and keys go in `~/.config/sync/` ([anki/SETUP.md](anki/SETUP.md)). Pushing to Anki needs Anki open with AnkiConnect.

## After editing the sheet

`make sheet` opens it. After class, ask Claude to "add the new words": the `add-words` skill takes every row not yet in Anki through all of this, with one preview of the sheet changes and one before pushing. By hand:

1. New verb: fill columns M–Q (voice, active form, future simple, aorist, overrides). The `fill-verb-forms` skill does it.
2. `make sync`. A new active verb fails with "has no sentences": write them in `docs/data/aspect-sentences.json` (`node tests/test_aspect_sentences.js --gaps`), then `make sync` again.
3. If a new verb isn't in `docs/data/verb-forms.json`, run `make verb-forms`.
4. `make anki DRY=1` to preview, then `make anki` to push both decks.
5. Commit `docs/data/` and `exports/`, then push.

## Notes from class and chats

Rough notes go in the sheet's `notes` tab, one row per rule or question. Leave `status` blank, and put `deep` in `depth` only for a full explanation. Then ask Claude Code to "add my notes": the `add-notes` skill checks the Greek, puts each note on its page and previews it before changing anything. It also takes a photo or PDF of class notes directly.

To save from a Claude chat, put this in the instructions of a Claude project with the Google Sheets connector on, and say "save this to my Greek notes":

> When I say "save this to my Greek notes", add a row to the `notes` tab of my Google Sheet Λεξιλόγιο, one row per rule or question. Columns: date (YYYY-MM-DD), source (`chat`), topic (such as articles or prepositions), note (the rule in one or two plain sentences), example (one short Greek sentence — its English translation), depth (blank, or `deep` only if I ask for the full explanation), status (always blank). Keep it a reference, not a lesson. Leave out names and personal details. Change no other tab, and show me the row you added.

## New study week

```sh
make week WEEK=n DRY=1   # preview
make week WEEK=n         # release it in Anki
```

Then commit `docs/data/study-plan.json` and `exports/anki-verbs.json`, and push, so the verb timeline drill follows.

## Notes and the site

- `make serve` serves the site at http://127.0.0.1:8000.
- A new notes page goes in `docs/notes/grammar/` and needs a `nav` entry in `mkdocs.yml` and a card in `docs/notes/index.md`.
- Run `make check` before pushing: it runs what CI runs, plus the Go tests.

## New dictionary build (about once a year)

```sh
cd ../lemma && make sqlite && cd -
make dictionary          # gzip ../lemma's build into docs/data/ (or DICT_DB=path)
make verb-forms          # then the data that comes from it
make declensions
make serve               # look it over
make publish-dictionary  # GitHub release, and pins the Makefile to it
```

Then commit the Makefile and `docs/data/`, and push.

## When something fails

- **`check-data` says a file is out of date:** run the target it names, then commit the file.
- **`test_dictionary.js` fails only on my machine:** the local dictionary isn't the pinned one (`make fetch-dictionary` prints a note). Fix: `rm docs/data/lemma_greek_en.db.gz && make fetch-dictionary`.
- **To run one test:** `make test T=nouns` (the names are `tests/test_<name>.js`).
- **To find missing sentences:** `node tests/test_aspect_sentences.js --gaps` and `node tests/test_voice_sentences.js --gaps`.
- **Verb looks wrong:** `make dump` prints every verb's conjugation.

## Overrides (sheet column Q)

Only for forms the engine can't work out. The dictionary's forms win anyway, so an override shows only where the dictionary has no form.

| Entry | Example |
|---|---|
| `no perfective` (leave O and P blank) | είμαι |
| `past: X`, the 1st singular past continuous | θέλω → `past: ήθελα` |
| `imp: sg, pl`, the simple imperative | έρχομαι → `imp: έλα, ελάτε` |
| `imp-cont: sg, pl`, the continuous imperative | πάω → `imp-cont: πήγαινε, πηγαίνετε` |

- Separate entries with `; `: `no perfective; past: είχα`.
- Write `—` for a form that doesn't exist.
- Keys are lowercase. A typo is silently ignored.

## Installing on a phone

Open the hub, `notes/`, `drills/`, `dictionary/` or `labs/` and add it to the home screen (iPhone: Safari → Share → Add to Home Screen). Each one works offline after the first visit.
