// The verb timeline drill (apps/verb-timeline.html): pick a verb's form from cards for an English
// prompt ("you (pl) were writing"), or tap where a Greek form sits in the verb's grid of persons
// and cells. Shared with tests/test_verb_timeline.js.
//
// The verbs are the study plan's (study-plan.json), up to its current week, the week `make week`
// sets for Anki too. The Greek is the verb tables' (verbToShow(), so the dictionary's cells); the
// English is built here from verb-english.json's parts. A cell is a tense and an aspect, drawn as
// a slot on a small timeline: a dot for the simple aspect (one finished event), a line for the
// continuous (ongoing or repeated). The continuous past and future join at the plan's aspect week.

(function (root) {
  "use strict";
  const VF = root.VerbForms || require("./verb-forms.js");
  const VD = root.VoiceDrill || require("./voice-drill.js");

  // The five cells, in the verb grid's timeline order: the simple stem on the outside.
  const CELLS = [
    { id: "past-simple", tense: "past", aspect: "simple", label: "Past simple", short: "Past" },
    { id: "past-continuous", tense: "past", aspect: "continuous", label: "Past continuous", short: "Past" },
    { id: "present", tense: "present", aspect: "continuous", label: "Present", short: "Now" },
    { id: "future-continuous", tense: "future", aspect: "continuous", label: "Future continuous", short: "Future" },
    { id: "future-simple", tense: "future", aspect: "simple", label: "Future simple", short: "Future" },
  ];
  const CELL = Object.fromEntries(CELLS.map(c => [c.id, c]));

  const PERSONS = ["1sg", "2sg", "3sg", "1pl", "2pl", "3pl"];
  const WHO = { "1sg": "I", "2sg": "you", "3sg": "he/she/it", "1pl": "we", "2pl": "you", "3pl": "they" };
  const plural = p => p.endsWith("pl");
  // "you" is the only pronoun that needs its number spelled out.
  const numberTag = p => p[0] === "2" ? (plural(p) ? "pl" : "sg") : "";

  // ---------- The plan ----------

  // The plan's state: its current week as a number ("all" is every week), whether the
  // continuous past and future are in yet, and its verbs up to that week, each with its week.
  function planState(plan) {
    const last = Math.max(...plan.weeks.map(w => w.week));
    const current = plan.current === "all" ? last : Math.max(1, Number(plan.current) || 1);
    const aspectWeek = (plan.weeks.find(w => w.aspect) || { week: 1 }).week;
    const verbs = [];
    for (const w of plan.weeks) if (w.week <= current) for (const greek of w.verbs) verbs.push({ greek, week: w.week });
    return { current, aspectOn: current >= aspectWeek, aspectWeek, verbs, noSimple: new Set(plan.noSimple || []) };
  }

  // ---------- A verb's forms ----------

  // One verb for the drill: per cell, per person, the form to show and every spelling that counts.
  // Where the dictionary lists another present first (πηγαίνω for πάω), the present and the
  // continuous future use the headword's own pattern (πάω, πας …).
  function verbOf(greek, { sheet, forms, english, noSimple }) {
    const shown = VF.verbToShow(greek, { sheet, forms });
    if (!shown) return null;
    const ind = shown.conjugation.indicative;
    const presentAlts = ((ind.present || {}).continuous || [])[0] || [];
    const own = Math.max(0, presentAlts.findIndex(a => VD.expand(a).includes(greek)));
    const cells = {};
    for (const c of CELLS) {
      if (c.aspect === "simple" && noSimple && noSimple.has(greek)) continue;
      const raw = (ind[c.tense] || {})[c.aspect] || [];
      if (raw.length !== 6 || raw.some(alts => !alts.length)) continue;
      const usesOwn = c.id === "present" || c.id === "future-continuous";
      cells[c.id] = raw.map(alts => {
        const all = alts.flatMap(a => VD.expand(a));
        const first = VD.expand(alts[usesOwn && alts[own] ? own : 0])[0];
        return { show: first, all: [...new Set(all)] };
      });
    }
    return { greek, gloss: (sheet.find(v => v.greek === greek) || {}).english || "", english: english || null, cells };
  }

  // The verb's cells that are drilled: the simple ones and the present always, the continuous
  // past and future from the aspect week, or before it when the verb has no simple form in that
  // tense (ήμουν, θα είμαι are είμαι's only past and future).
  function drillCells(verb, aspectOn) {
    return CELLS.filter(c => {
      if (!verb.cells[c.id]) return false;
      if (c.aspect === "simple" || c.id === "present" || aspectOn) return true;
      return !verb.cells[c.tense + "-simple"];
    }).map(c => c.id);
  }

  // The verb's cells that exist, drilled or not: the timeline shows them all.
  const timelineCells = verb => CELLS.filter(c => verb.cells[c.id]).map(c => c.id);

  // A cell's name for this verb: just "Past" or "Future" when the verb has one form there
  // (ήμουν), since there's no aspect to choose.
  function cellLabel(verb, cell) {
    const c = CELL[cell];
    if (c.aspect === "continuous" && c.tense !== "present" && !verb.cells[c.tense + "-simple"]) return c.short;
    return c.label;
  }

  // ---------- English ----------

  const IRREGULAR_3SG = { have: "has", do: "does", go: "goes", be: "is" };
  function third(base) {
    const [w, ...rest] = base.split(" ");
    const s = IRREGULAR_3SG[w] || (/(s|sh|ch|x|z|o)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s");
    return [s, ...rest].join(" ");
  }

  // The verb phrase for a cell and person: "were writing", "will write", "is able to".
  function phrase(verb, cell, person) {
    const e = verb.english;
    if (e.cells && e.cells[cell]) return e.cells[cell];
    const [base, past, ing] = e.parts.split(",").map(s => s.trim());
    const be = base === "be" || base.startsWith("be ");
    const rest = be ? base.slice(2) : "";
    const was = person === "1sg" || person === "3sg" ? "was" : "were";
    const am = person === "1sg" ? "am" : person === "3sg" ? "is" : "are";
    // Verbs whose continuous English sounds wrong (was knowing), and verbs with one past and one
    // future, whose only past is the plain one (I had).
    const plain = be || e.stative || !verb.cells[CELL[cell].tense + "-simple"];
    switch (cell) {
      case "present": return be ? am + rest : person === "3sg" ? third(base) : base;
      case "past-simple": return be ? was + rest : past;
      case "past-continuous":
        if (be) return was + rest;
        if (!plain) return `${was} ${ing}`;
        return verb.cells["past-simple"] ? `used to ${base}` : past;
      case "future-continuous": return plain ? `will ${base}` : `will be ${ing}`;
      case "future-simple": return `will ${base}`;
    }
    return "";
  }

  // The English prompt in parts, so the page can put the person's icon and number beside it.
  function english(verb, cell, person) {
    return { who: WHO[person], number: numberTag(person), plural: plural(person), verb: phrase(verb, cell, person) };
  }
  const englishText = (verb, cell, person) => {
    const e = english(verb, cell, person);
    return `${e.who}${e.number ? ` (${e.number})` : ""} ${e.verb}`;
  };

  // ---------- Questions ----------

  const formAt = (verb, cell, person) => verb.cells[cell][PERSONS.indexOf(person)];

  // Every (cell, person) of the drilled cells where a Greek form is right: κάνω's έκανα is both
  // pasts, είναι is he and they.
  function placesOf(verb, form, cells) {
    const out = [];
    for (const cell of cells) for (const person of PERSONS) {
      if (formAt(verb, cell, person).all.includes(form)) out.push({ cell, person });
    }
    return out;
  }

  // The person whose form is most often mixed up with this one's.
  const NUMBER_TWIN = { "1sg": "1pl", "2sg": "2pl", "3sg": "3pl", "1pl": "2pl", "2pl": "2sg", "3pl": "3sg" };
  const CLOSEST_CELL = { "past-simple": "past-continuous", "past-continuous": "past-simple",
    "future-simple": "future-continuous", "future-continuous": "future-simple", present: "future-continuous" };

  // The cards for an English → Greek question: the right form and n - 1 others, the ones most
  // often confused first: the other aspect, the other number, then the same person in the other
  // tenses, then anything else in the drilled cells. No two cards say the same, and no wrong card
  // is a spelling the asked cell accepts.
  function choices(verb, target, cells, n = 4, rand = Math.random) {
    const right = formAt(verb, target.cell, target.person);
    const taken = new Set([right.show, ...right.all]);
    const cards = [{ text: right.show, cell: target.cell, person: target.person, right: true }];
    const add = (cell, person) => {
      if (cards.length >= n || !cells.includes(cell)) return;
      const f = formAt(verb, cell, person);
      if (taken.has(f.show)) return;
      taken.add(f.show);
      cards.push({ text: f.show, cell, person, right: false });
    };
    const shuffle = list => {
      const a = [...list];
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    };
    add(CLOSEST_CELL[target.cell], target.person);
    add(target.cell, NUMBER_TWIN[target.person]);
    for (const cell of shuffle(cells)) add(cell, target.person);
    add(CLOSEST_CELL[target.cell], NUMBER_TWIN[target.person]);
    for (const cell of shuffle(cells)) for (const person of shuffle(PERSONS)) add(cell, person);
    return shuffle(cards);
  }

  // What a wrong pick got wrong, for the feedback and the stats: number (you sg / you pl),
  // person, aspect (same tense, the other aspect), tense, or both.
  function mistake(target, picked) {
    if (picked.cell === target.cell && picked.person === target.person) return "right";
    const samePerson = picked.person === target.person;
    if (picked.cell === target.cell) return picked.person[0] === target.person[0] ? "number" : "person";
    if (!samePerson) return "other";
    return CELL[picked.cell].tense === CELL[target.cell].tense ? "aspect" : "tense";
  }

  const api = { CELLS, CELL, PERSONS, WHO, plural, numberTag, planState, verbOf, drillCells, timelineCells, cellLabel,
    third, phrase, english, englishText, formAt, placesOf, choices, mistake };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VerbTimeline = api;
})(this);
