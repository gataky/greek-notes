---
name: add-words
description: Take the words just added to the Greek vocabulary sheet, of any part of speech, all the way to the site and Anki in one run - check each row's basics, write or fix its example and note, fill a verb's columns, pull everything into the site, write a new verb's drill sentences, preview and push both Anki decks, and commit. Use this whenever the user has added words after class, says they've added words or verbs to the sheet, asks to "add the new words", "add a verb", "process today's words" or "sync the sheet", or asks why a new word isn't showing up on the site or in Anki.
---

# Add words

After class the owner types new words into the `words` tab: verbs, nouns, adjectives, phrases, anything. This skill takes all of them through every step at once. It calls the two sheet editors for their parts and does the rest itself.

Everything here gets studied as correct Greek, so a gap is better than a guess. Leave a form, example or sentence out and say why, rather than invent it.

Run every command from the repo root. CLAUDE.md has the background on each piece: "Verbs", "Anki" and "Drills".

The two editors this skill calls each end by saying not to push to Anki, or by reminding the user to push. Skip those parts: step 7 here pushes.

## 1. Find the sheet and the new rows

Read `google_sheet_id` and `sheet_name` from `~/.config/sync/config.yaml`. This repo is public, so the ID stays in that file. Load the Google Sheets `get_values` and `update_values` tools. If they're missing, ask the user to enable the Google Sheets connector and stop.

Read row 1 of `words` and find the columns by header: `anki id` (A), `checksum` (B), `english` (C), `greek` (D), `examples` (E), `notes` (F), `part of speech` (G), `attributes` (H), `tag`, `main word` (R) and `variant type` (S). If any of these is missing, or A–H, R or S has moved, stop and tell the user.

The new rows are the ones not yet pushed to Anki: Greek in D, and both `anki id` and `checksum` blank. Pushing writes them back. A secondary word (one with a `main word`) has no card of its own, so after a push it has a checksum but no Anki ID.

- **The user names rows or words:** use those instead.
- **Read:** `words!A:H`, the `tag` column and `words!R:S`. Array position + 1 is the row number.
- **No new rows and none named:** say so and stop. Still run `make sync` (step 5) if the user expected something on the site, since the words may be in Anki already but not on the site.

List the new rows grouped by part of speech before going on, so the user sees what the run covers.

## 2. The basics of each row

Check these for every new row, and collect anything that needs the user into the step 3 preview. Don't write anything yet.

- **G, part of speech:** it must be one of the values already used in the column (read the distinct values of `words!G:G`). The site only picks up rows whose G is exactly `verb`, `noun` or `adjective`. Propose a fix for a typo or a blank.
- **H, attributes:**
  - A noun's H is its gender: `masculine`, `feminine`, `neuter`, or `invariable` (ο/η γιατρός). The noun drills need it.
  - A verb's H is its class: `a1`, `a2`, `b1`, `b2`, `c1`–`c4` or `irregular`, as in `'verb tenses'`.
  - Other parts of speech leave H as the sheet already does for them.
  - Propose a value where H is blank. Flag one that looks wrong; don't change it.
- **Duplicates:** a new row whose Greek is already on an older row. Flag it, and don't process it further until the user says which row to keep.
- **R and S, main word and variant type:** a new word that means the same as a word already on the sheet, so that its English prompt in Anki would have two right answers. Propose making the less everyday one secondary: R is the main word's Greek exactly as in its D, S is `formal` or `variant`. The secondary word gets no card; it shows, with its example, on the back of the main word's card. The main word must not itself have an R. If the two words differ in meaning, propose sharper English for one of them instead. Never choose a main word without the user's approval.
- **The tag column:** new nouns have a tag in the sheet's existing vocabulary (read the distinct values). Propose one if it's blank. The agreement drill pairs adjectives with nouns by tag.

## 3. Examples, notes and the basics: one preview

Follow `.claude/skills/update-examples-notes/SKILL.md` steps 3 to 6 for the new rows, with these differences:

- New rows often have a blank E. Write an example for each one that has none, following that skill's format rules. Its "review, don't rewrite" rule still applies to any text the user typed.
- Add the step 2 proposals (G, H, tag, R and S) to the same preview, one line each, so the user approves everything for the sheet in one go.
- Write E and F with that skill's step 5. Write G, H, the tag, R and S the same way: re-read D first, and send `null` for every cell that isn't changing.

Wait for the user's approval before writing anything.

## 4. Verb columns

For the new rows whose G is `verb`, follow `.claude/skills/fill-verb-forms/SKILL.md` steps 3 to 5 (the sheet is already found and the rows chosen). It writes the columns without a preview; step 6 shows the results before anything is pushed.

## 5. Pull everything into the site

```sh
make sync
```

This downloads the sheet into `verbs.json` and `words.json`, rebuilds `declensions.json`, runs every test, then rebuilds `exports/anki-verbs.json` and `aspect-map.json`. Read its output:

- **The `git diff --stat`** should show the new verbs, nouns and adjectives. If one is missing, check its G is exactly `verb`, `noun` or `adjective`.
- **`No table for …`:** a new noun or adjective that the dictionary has no table for. The noun drills leave it out. That's fine, but tell the user.
- **`Gender from the word list, not the dictionary, …`:** if a new noun is listed here, its H may be wrong. Check it with the user.
- **`note: … have no aorist yet`:** verbs step 4 left incomplete. This should match step 4's report.
- **If any test fails, it stops before rebuilding the exports.**
  - `<verb> has no sentences` is expected for a new active verb. Go on to the next step.
  - Any other failure means the sheet change broke existing data, for example a re-entered verb whose forms changed under its sentences. Stop and show the user. Don't edit old sentences or sheet rows to make it pass without asking.

**Dictionary forms.** For each new verb, run `grep -c '^"<verb>":' docs/data/verb-forms.json`.
- If any is missing, run `make verb-forms` (about a minute).
- If a verb is still missing after that, the dictionary has no table for it. Its forms then come from the engine and the sheet's columns, so tell the user they're only as good as step 4.

## 6. Drill sentences for new verbs

**Active verbs:** write each one's sentences in `docs/data/aspect-sentences.json`. CLAUDE.md under "Drills" has the format.
- One object per line, grouped by verb, with the verbs in `verbs.json`'s order. Insert the new verb's block where it falls, not at the end.
- Most verbs get six sentences: the past, the future and να, each continuous and simple.
  - The two past sentences matter most. Each becomes an Anki cloze card, and the past simple one is the example on the verb's own card.
  - If one aspect isn't natural for a verb, leave it out rather than force it.
  - A verb with one form for both aspects (like κάνω) gets one sentence per tense.
- Use only words on the words tab, including today's. Mark the verb in the English once, `*like this*`, and write "you (sg)" or "you (pl)".
- Choose the aspect by what the sentence means (`ongoing` or `repeated` for continuous, `once` for simple). Make the Greek context show it: κάθε μέρα, χθες, όταν….

Then run `node tests/test_aspect_sentences.js --gaps`. Fix every problem it reports, check the gaps it lists for the new verbs, and run `make sync` again until it passes.

**Passive and deponent verbs** don't go in that file. Run `node tests/test_voice_sentences.js --gaps` and offer to write sentences for the active or passive drill (`voice-sentences.json`). The drill works without them.

**New adjectives** aren't in the agreement drill until they're added to `ADJECTIVE_TAGS` in `docs/javascripts/noun-drill.js`. Offer to add them with the noun tags they suit; don't add them without asking.

## 7. Preview, push and commit

Anki must be open with AnkiConnect. Run `make anki DRY=1`. If it can't reach AnkiConnect, ask the user to open Anki and run it again.

Show the user one summary:

- **The words, by part of speech:** the Greek, English, example and note. For each verb, also its present, past continuous, aorist and future, and its group.
- **The drill sentences you wrote**, Greek and English.
- **The dry run's counts for both decks.** Expect one note per new word, plus each new verb's card and cloze notes. A new secondary word adds no note: its main word's note is updated instead. Point out anything else that changes, above all any deletions.

Wait for approval, or for a correction. After a correction, go back to the step it belongs to: step 3 for examples, notes and basics, step 4 for verb columns, step 6 for sentences.

Then push with `make anki`. Commit what changed: `docs/data/verbs.json`, `words.json`, `declensions.json`, `aspect-map.json`, and `aspect-sentences.json`, `voice-sentences.json`, `verb-forms.json` and `noun-drill.js` if you changed them, plus `exports/anki-verbs.json`. Name the words in the message: `Add μοιάζω, σπουδάζω and nine more words`, as earlier commits do.

Ask before `git push`: pushing to `main` deploys the site.

## Report

End with a short table of every new word: its part of speech, what was written for it (example, note, verb columns, sentences), and whether it reached the site and Anki. Under the table, list anything left out and why: a blank form, a missing aspect, a noun with no dictionary table, a passive with no drill sentences, a duplicate waiting on the user.
