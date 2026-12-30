// Checks the notes' search (docs/javascripts/notes-search.js) on a small index shaped like
// notes/search.json, which hooks/notes.py writes when the site is built.
const { plain, prepare, search } = require("../docs/javascripts/notes-search.js");

let failures = 0;
function check(name, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failures++;
  console.error(`✗ ${name}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`);
}

const entry = (note, section, id, text) => ({ note, url: `grammar/${note.toLowerCase()}/`, section, id, text });
const index = prepare([
  entry("Conjunctions", "", "", "επειδή because: can open a sentence Επειδή βρέχει, θα μείνουμε μέσα. ότι, πως that που who, which, that"),
  entry("Conjunctions", "Because and so: αφού, τόσο… που", "more-because", "αφού since: a reason the listener knows"),
  entry("Pronouns · Relative", "που: who, which, that", "who-which-that", "ο άντρας που πήρε τηλέφωνο the man who called"),
  entry("Pronouns · Interrogative", "", "", "whose τίνος Τίνος είναι αυτή η τσάντα; πού μένεις;"),
  entry("Numerals", "Halves", "more-halves", "μισός, μισή, μισό (half) is an adjective: μισή ώρα"),
]);
const found = query => search(index, query).map(hit => hit.id || hit.note);

check("plain drops accents, case and final sigma", plain("Τίνος ΐ Ϋ Άσος"), "τινοσ ι υ ασοσ");
check("plain keeps one letter per letter", plain("Ό,τι — ½ ΐ").length, "Ό,τι — ½ ΐ".normalize("NFC").length);
check("without accents", found("επειδη"), ["Conjunctions"]);
check("capitals and final sigma", found("ΤΙΝΟΣ"), ["Pronouns · Interrogative"]);
check("decomposed accents (some keyboards)", found("επειδή".normalize("NFD")), ["Conjunctions"]);
check("the section named for the word comes first", found("που")[0], "who-which-that");
check("English", found("half"), ["more-halves"]);
check("a short word matches only the start of words", found("ωρα"), ["more-halves"]);
check("not the middle of a word, if short", found("ρα"), []);
check("every word has to be there", found("because sentence"), ["Conjunctions"]);
check("words in the note's name count", found("relative τηλέφωνο"), ["who-which-that"]);
check("nothing found", found("ζζζ"), []);
check("blank", found("  "), []);
check("signs are not a pattern", found("(half)"), ["more-halves"]);

const [before, match, after] = search(index, "βρεχει")[0].snippet;
check("the snippet keeps the accents", [match, after.startsWith(", θα μείνουμε")], ["βρέχει", true]);
check("the snippet starts at a word", before.startsWith("…") && / /.test(before), true);

if (failures) {
  console.error(`${failures} failed`);
  process.exit(1);
}
console.log("notes search OK");
