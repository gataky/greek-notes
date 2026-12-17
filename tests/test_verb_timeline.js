// Checks the verb timeline drill (docs/javascripts/verb-timeline.js) against the study plan:
// every verb the plan lists has its English and a form in each cell it drills, hand-checked
// English and forms come out right, the cards never offer a second right answer, and a form's
// places in the grid include the cell it was asked for.
//   node tests/test_verb_timeline.js

const fs = require("fs");
const path = require("path");
const VT = require("../docs/javascripts/verb-timeline.js");

const read = file => JSON.parse(fs.readFileSync(path.join(__dirname, "../docs/data", file), "utf8"));
const sheet = read("verbs.json");
const forms = read("verb-forms.json");
const plan = read("study-plan.json");
const english = read("verb-english.json").verbs;
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

// The plan: a current week, and every listed verb once.
check(plan.current === "all" || Number.isInteger(plan.current) && plan.current >= 1, `study-plan.json's current week is ${JSON.stringify(plan.current)}`);
const listed = plan.weeks.flatMap(w => w.verbs);
check(new Set(listed).size === listed.length, "study-plan.json lists a verb twice");

// Every listed verb, with every week released and the continuous cells in.
const state = VT.planState({ ...plan, current: "all" });
check(state.aspectOn, "all weeks should include the aspect week");
const verbs = {};
for (const { greek } of state.verbs) {
  check(english[greek], `${greek} has no English in verb-english.json`);
  const v = VT.verbOf(greek, { sheet, forms, english: english[greek], noSimple: state.noSimple });
  if (!v) { check(false, `${greek}: no forms`); continue; }
  verbs[greek] = v;
  const cells = VT.drillCells(v, true);
  check(cells.includes("present") && cells.some(c => c.startsWith("past")) && cells.some(c => c.startsWith("future")),
    `${greek} drills ${cells.join(", ")}: it needs a present, a past and a future`);
  if (!english[greek]) continue;
  for (const cell of cells) for (const person of VT.PERSONS) {
    const f = VT.formAt(v, cell, person);
    check(f.show && f.all.includes(f.show) && !/[|()]/.test(f.show), `${greek} ${cell} ${person}: form ${JSON.stringify(f)}`);
    const en = VT.englishText(v, cell, person);
    check(/^[a-z/ ()]+$/i.test(en) && !en.includes("undefined"), `${greek} ${cell} ${person}: English "${en}"`);
    // Its place in the grid, and four cards with one right answer.
    check(VT.placesOf(v, f.show, cells).some(x => x.cell === cell && x.person === person), `${greek} ${cell} ${person}: ${f.show} isn't placed in its own cell`);
    const cards = VT.choices(v, { cell, person }, cells);
    const texts = cards.map(c => c.text);
    check(new Set(texts).size === texts.length, `${greek} ${cell} ${person}: cards repeat: ${texts.join(", ")}`);
    check(cards.filter(c => c.right).length === 1, `${greek} ${cell} ${person}: ${cards.filter(c => c.right).length} right cards`);
    for (const c of cards) if (!c.right) check(!f.all.includes(c.text), `${greek} ${cell} ${person}: wrong card ${c.text} is a right spelling`);
    check(cards.length === Math.min(4, new Set(cells.flatMap(c => VT.PERSONS.map(p => VT.formAt(v, c, p).show))).size),
      `${greek} ${cell} ${person}: only ${cards.length} cards`);
  }
}
for (const greek of Object.keys(english)) check(listed.includes(greek), `verb-english.json has ${greek}, which the plan doesn't list`);

// Hand-checked: the form shown, and its English.
const EXPECTED = [
  ["είμαι", "past-continuous", "2pl", "ήσαστε", "you (pl) were"],
  ["είμαι", "present", "3sg", "είναι", "he/she/it is"],
  ["είμαι", "future-continuous", "1sg", "θα είμαι", "I will be"],
  ["έχω", "past-continuous", "2sg", "είχες", "you (sg) had"],
  ["θέλω", "past-continuous", "1sg", "ήθελα", "I wanted"],
  ["γράφω", "past-simple", "2pl", "γράψατε", "you (pl) wrote"],
  ["γράφω", "past-continuous", "2pl", "γράφατε", "you (pl) were writing"],
  ["γράφω", "present", "3sg", "γράφει", "he/she/it writes"],
  ["γράφω", "future-continuous", "1pl", "θα γράφουμε", "we will be writing"],
  ["γράφω", "future-simple", "3pl", "θα γράψουν", "they will write"],
  ["πάω", "present", "2sg", "πας", "you (sg) go"],
  ["πάω", "past-continuous", "1sg", "πήγαινα", "I was going"],
  ["ψάχνω", "present", "3sg", "ψάχνει", "he/she/it looks for"],
  ["μπορώ", "present", "1pl", "μπορούμε", "we can"],
  ["μπορώ", "past-simple", "3sg", "μπόρεσε", "he/she/it was able to"],
  ["μπορώ", "past-continuous", "2pl", "μπορούσατε", "you (pl) could"],
  ["καταλαβαίνω", "past-continuous", "1sg", "καταλάβαινα", "I used to understand"],
  ["τρώω", "future-simple", "2pl", "θα φάτε", "you (pl) will eat"],
  ["λέω", "past-simple", "1sg", "είπα", "I said"],
  ["κάνω", "present", "3sg", "κάνει", "he/she/it does"],
];
for (const [greek, cell, person, form, en] of EXPECTED) {
  const v = verbs[greek];
  if (!v) continue;
  check(v.cells[cell] && VT.formAt(v, cell, person).show === form, `${greek} ${cell} ${person}: ${v.cells[cell] && VT.formAt(v, cell, person).show}, want ${form}`);
  check(VT.englishText(v, cell, person) === en, `${greek} ${cell} ${person}: "${VT.englishText(v, cell, person)}", want "${en}"`);
}

// θέλω has one past and one future in the plan; είμαι has no simple forms at all.
check(!verbs.θέλω.cells["past-simple"], "θέλω shouldn't drill θέλησα (noSimple)");
check(VT.timelineCells(verbs.είμαι).join() === "past-continuous,present,future-continuous", `είμαι's timeline: ${VT.timelineCells(verbs.είμαι)}`);

// Before the aspect week: the simple past and future and the present, plus the only past of a
// verb with no simple forms.
check(VT.drillCells(verbs.γράφω, false).join() === "past-simple,present,future-simple", `γράφω before the aspect week: ${VT.drillCells(verbs.γράφω, false)}`);
check(VT.drillCells(verbs.έχω, false).join() === "past-continuous,present,future-continuous", `έχω before the aspect week: ${VT.drillCells(verbs.έχω, false)}`);

// One form in two places: κάνω's έκανα is both pasts.
const kano = VT.placesOf(verbs.κάνω, "έκανα", VT.drillCells(verbs.κάνω, true));
check(kano.length === 2, `έκανα fits ${kano.length} places`);
const einai = VT.placesOf(verbs.είμαι, "είναι", VT.drillCells(verbs.είμαι, true));
check(einai.map(x => x.person).join() === "3sg,3pl", `είναι fits ${einai.map(x => x.person)}`);

// The plan's week decides the verbs and the aspect.
const w2 = VT.planState({ ...plan, current: 2 });
const w2Count = plan.weeks.filter(w => w.week <= 2).reduce((n, w) => n + w.verbs.length, 0);
check(w2.verbs.length === w2Count && !w2.aspectOn, `week 2: ${w2.verbs.length} verbs, aspect ${w2.aspectOn}`);

// Mistakes.
const m = (tc, tp, pc, pp) => VT.mistake({ cell: tc, person: tp }, { cell: pc, person: pp });
check(m("past-simple", "2pl", "past-simple", "2sg") === "number", "2pl for 2sg is number");
check(m("past-simple", "2pl", "past-simple", "1pl") === "person", "1pl for 2pl is person");
check(m("past-simple", "2pl", "past-continuous", "2pl") === "aspect", "the other past is aspect");
check(m("past-simple", "2pl", "future-simple", "2pl") === "tense", "the future is tense");
check(m("past-simple", "2pl", "present", "3sg") === "other", "another cell and person is other");
check(VT.third("go out") === "goes out" && VT.third("pay") === "pays" && VT.third("pass") === "passes" && VT.third("have") === "has", "3rd singular");

if (fails.length) {
  console.log(fails.join("\n"));
  console.log(`\n${fails.length} problem${fails.length === 1 ? "" : "s"}`);
  process.exit(1);
}
console.log(`verb timeline OK (${Object.keys(verbs).length} verbs)`);
