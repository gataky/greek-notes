// Writes exports/anki-verbs.json: the word list's active verbs as Anki cards, for the
// "Greek verb" and "Greek aspect" note types that anki/ pushes (`make push-verbs`).
//   node scripts/build_anki_verbs.js              (make anki-verbs)
//   node scripts/build_anki_verbs.js --week 3     (make week WEEK=3: sets study-plan.json's current week first)
//   node scripts/build_anki_verbs.js --check      (make check-data, CI: fail if the committed file is out of date)
//
// Nothing here is new data. Each verb's forms, group and highlighted letters are the aspect
// fork's (aspect-fork.js on verbToShow()'s merge of the dictionary's cells), so the cards show
// what the verb tables and aspect forks pages show. The cloze sentences are the tense and
// aspect drill's past-tense ones (aspect-sentences.json), with the answer found the way the
// drill finds it.
//
// The study plan (study-plan.json) gives each verb a week: its own, or the one after the last
// for verbs it doesn't list. Sentences come out in the plan's aspect week, or with their verb if
// that's later. The plan's current week (`make week WEEK=n`) is released in Anki and the
// later weeks are kept suspended. Verbs come out by week, in the plan's order within a week, and the unlisted ones in
// the aspect forks page's group order, regular groups first and irregular last, so Anki's
// new-card queue follows it. The file is committed, so a diff shows which cards a push will change.

const fs = require("fs");
const path = require("path");
const VF = require("../docs/javascripts/verb-forms.js");
const AF = require("../docs/javascripts/aspect-fork.js");
const AD = require("../docs/javascripts/aspect-drill.js");
const VD = require("../docs/javascripts/voice-drill.js");
const { CHECK, writeOutput } = require("./output.js");

const DATA = path.join(__dirname, "../docs/data");
const OUT = path.join(__dirname, "../exports/anki-verbs.json");
const read = file => JSON.parse(fs.readFileSync(path.join(DATA, file), "utf8"));

// --week n (or all) sets the plan's current week, editing only that line of the hand-laid file.
const weekArg = process.argv.indexOf("--week");
if (weekArg > 0 && CHECK) {
  console.error("--check doesn't take --week: it checks the file against the plan as committed");
  process.exit(2);
}
if (weekArg > 0) {
  const value = process.argv[weekArg + 1] || "";
  if (!/^([1-9]\d*|all)$/.test(value)) {
    console.error(`--week must be a week number from 1, or "all", not "${value}"`);
    process.exit(2);
  }
  const file = path.join(DATA, "study-plan.json");
  const text = fs.readFileSync(file, "utf8");
  const next = text.replace(/^"current": .*,$/m, `"current": ${value === "all" ? '"all"' : value},`);
  if (next === text && !text.includes(`"current": ${value === "all" ? '"all"' : value},`)) {
    console.error(`Couldn't find the "current" line in ${file}`);
    process.exit(2);
  }
  fs.writeFileSync(file, next);
  console.log(`Study plan: week ${value}`);
}
const sheet = read("verbs.json");
const forms = read("verb-forms.json");
const sentences = read("aspect-sentences.json").filter(s => s.tense === "past");
const plan = read("study-plan.json");

// Groups whose aorist doesn't look like the present, so reading it needs its own card.
const RECOGNIZE = new Set(["irregular", "strong", "no-perf"]);
const REASONS = {
  once: "a single, finished action",
  repeated: "a habit or repeated action",
  ongoing: "in progress at the time",
};
const groupOrder = new Map(AF.GROUPS.map((g, i) => [g.id, i]));
const problems = [];

// Each listed verb's week and its place in that week. Unlisted verbs come in the week after the last.
const planned = new Map();
plan.weeks.forEach(w => w.verbs.forEach((verb, i) => {
  if (planned.has(verb)) problems.push(`study-plan.json lists ${verb} twice`);
  planned.set(verb, { week: w.week, index: i });
}));
const later = Math.max(...plan.weeks.map(w => w.week)) + 1;
const aspectWeek = (plan.weeks.find(w => w.aspect) || { week: 1 }).week;

// "*answered*" marks the verb in the drill's English; the card doesn't need the marks.
const unmark = en => en.replace(/\*/g, "");

// The card for a plan verb that isn't active (είμαι, έρχομαι). analyse() draws no fork for a
// -μαι verb, so the card shows the dictionary's 1st singular forms with no highlights.
function plainFork(conjugation) {
  const first = (tense, aspect) => {
    const forms = ((conjugation.indicative[tense] || {})[aspect] || [])[0] || [];
    return forms.length ? VD.expand(forms[0])[0] : "";
  };
  const present = first("present", "continuous") || conjugation.greek;
  const imperfect = first("past", "continuous");
  const aorist = first("past", "simple");
  return {
    group: aorist ? "irregular" : "no-perf",
    present, imperfect, aorist,
    future: (aorist ? first("future", "simple") : "") || first("future", "continuous"),
  };
}

// The answer word in a Greek sentence, wrapped as a cloze with the dictionary form as its
// hint. The drill's answersIn() gives it lowercased, so it's found again in the original text
// to keep a capital at the start of the sentence.
function cloze(s, conjugation) {
  const cell = AD.CELLS.find(c => c.tense === "past" && c.aspect === s.aspect);
  const answers = AD.answersIn(s.el, AD.formsOf(conjugation), cell, s.person);
  if (answers.length !== 1) return null;
  const words = [...s.el.matchAll(/[\p{L}\p{M}]+/gu)].filter(m => VD.lower(m[0]) === answers[0]);
  if (words.length !== 1) return null;
  const { index } = words[0], word = words[0][0];
  return `${s.el.slice(0, index)}{{c1::${word}::${s.verb}}}${s.el.slice(index + word.length)}`;
}

// The irregular group's note is written for the aspect forks page, which draws no fork for them.
const groupNote = group => group.note.replace("These don't get a fork: their stems", "Their stems");

function plainVerb(entry, shown, inPlan) {
  const f = plainFork(shown.conjugation);
  const group = AF.GROUP[f.group];
  return {
    greek: entry.greek,
    english: entry.english,
    group: f.group,
    groupName: group.name,
    groupRule: group.rule,
    groupNote: groupNote(group),
    week: inPlan.week,
    order: [inPlan.week, inPlan.index, 0],
    present: f.present,
    imperfect: f.imperfect,
    aorist: f.aorist,
    future: f.future,
    marked: {
      present: AF.markHTML(f.present),
      imperfect: AF.markHTML(f.imperfect),
      aorist: f.aorist ? AF.markHTML(f.aorist) : "",
      future: AF.markHTML(f.future),
    },
    notes: [],
    recognize: f.aorist || f.imperfect,
    example: null,
  };
}

const verbs = [];
const clozes = [];
const seen = new Set();
sheet.forEach((entry, sheetIndex) => {
  const inPlan = planned.get(entry.greek);
  if ((entry.voice !== "active" && !inPlan) || seen.has(entry.greek)) return;
  seen.add(entry.greek);
  const shown = VF.verbToShow(entry.greek, { sheet, forms });
  if (shown && entry.voice !== "active") {
    verbs.push(plainVerb(entry, shown, inPlan));
    return;
  }
  const fork = shown && AF.analyse(shown.conjugation, shown.verb);
  if (!fork || fork.group === "missing") {
    problems.push(`${entry.greek}: the dictionary and the word list don't give its past and future forms, so it has no card`);
    return;
  }
  const group = AF.GROUP[fork.group];
  const generated = Object.entries(fork.generated).filter(([, g]) => g).map(([cell]) => cell);
  const notes = [...fork.notes];
  if (generated.length) notes.push(`Not in the dictionary, so generated by rule: the ${generated.join(", ")}.`);

  const week = inPlan ? inPlan.week : later;
  const order = inPlan ? [week, inPlan.index, 0] : [week, groupOrder.get(fork.group), sheetIndex];
  const own = sentences.filter(s => s.verb === entry.greek);
  const example = own.find(s => s.aspect === "simple") || own[0];
  for (const s of own) {
    const text = cloze(s, shown.conjugation);
    if (!text) {
      problems.push(`${entry.greek}: can't find the answer in "${s.el}"`);
      continue;
    }
    clozes.push({
      verb: entry.greek, group: fork.group, week: Math.max(week, aspectWeek), order,
      aspect: s.aspect, reason: REASONS[s.reason] || s.reason,
      // The English keeps the drill's *marks* around the verb: the card shows it in bold, so
      // the front says who did it, which the Greek often doesn't.
      el: s.el, en: s.en, text, note: s.note || "",
    });
  }

  const noPerf = fork.group === "no-perf";
  verbs.push({
    greek: entry.greek,
    english: entry.english,
    group: fork.group,
    groupName: group.name,
    groupRule: group.rule,
    // The irregular group's note is written for the aspect forks page, which draws no fork for them.
    groupNote: groupNote(group),
    week,
    order,
    // 1st singular forms, plain and with the fork's highlights as HTML spans.
    present: fork.present ? AF.plainText(fork.present) : entry.greek,
    imperfect: AF.plainText(fork.imperfect),
    aorist: AF.plainText(fork.aorist),
    future: noPerf ? `θα ${AF.plainText(fork.present)}` : `θα ${AF.plainText(fork.dependent)}`,
    marked: {
      present: AF.markHTML(fork.present),
      imperfect: AF.markHTML(fork.imperfect),
      aorist: AF.markHTML(fork.aorist),
      future: AF.markHTML(noPerf ? `θα ${fork.present}` : `θα ${fork.dependent}`),
    },
    notes,
    // The form shown on the recognition card: the aorist, or the only past there is.
    recognize: RECOGNIZE.has(fork.group) ? AF.plainText(noPerf ? fork.imperfect : fork.aorist) : "",
    example: example ? { el: example.el, en: unmark(example.en) } : null,
  });
});

for (const [verb] of planned) {
  if (!verbs.some(v => v.greek === verb)) problems.push(`${verb} is in study-plan.json but has no card: is it spelled as in the sheet?`);
}

const byOrder = (a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2];
verbs.sort(byOrder);
// Sentences by week, then their verbs' order, the continuous sentence before the simple one, as
// the drill pairs them.
clozes.sort((a, b) => a.week - b.week || byOrder(a, b) || (a.aspect === b.aspect ? 0 : a.aspect === "continuous" ? -1 : 1));
const strip = x => { const { order, ...rest } = x; return rest; };

const groups = AF.GROUPS.filter(g => verbs.some(v => v.group === g.id)).map(({ id, name, rule, note }) => ({ id, name, rule, note }));
// One item per line, like the other data files, so diffs show which cards changed.
const lines = list => list.map(x => JSON.stringify(strip(x))).join(",\n");
// The current week as a number: "all" is the week after the last, which releases every verb.
const current = plan.current === "all" ? later : Number(plan.current) || 0;
const planJSON = JSON.stringify({ weeks: plan.weeks.map(({ week, focus }) => ({ week, focus })), later, current });
const json = `{
"plan": ${planJSON},
"groups": [
${lines(groups)}
],
"verbs": [
${lines(verbs)}
],
"cloze": [
${lines(clozes)}
]
}
`;
const wrote = writeOutput(OUT, json, "make anki-verbs");

const counts = {};
verbs.forEach(v => { counts[v.group] = (counts[v.group] || 0) + 1; });
if (wrote) console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${verbs.length} verbs (${verbs.filter(v => v.recognize).length} with a recognition card), ${clozes.length} cloze sentences`);
if (wrote) console.log("  " + groups.map(g => `${g.id} ${counts[g.id]}`).join(", "));
problems.forEach(p => console.log("  ! " + p));
if (problems.length) process.exitCode = 1;
