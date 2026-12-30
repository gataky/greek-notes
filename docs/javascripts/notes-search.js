// Search over the notes: the button in the bar (overrides/app.html, notes_search) opens a dialog,
// and picking a result opens the note at that section, or with that fold open.
//
// The index is notes/search.json, one entry per section and fold: { note, url, section, id, text }
// (hooks/notes.py). It's fetched when the dialog first opens. Accents, case and final sigma don't
// matter, and every word typed has to be in the entry. The searching works in Node too
// (tests/test_notes_search.js).

(function () {
  // Lower case, no accents, σ for ς. One letter in is one letter out, so positions still match.
  const plain = s => [...s.normalize("NFC")]
    .map(c => c.normalize("NFD")[0].toLowerCase()[0]).join("").replace(/ς/g, "σ");

  // Where a word starts with `term` in `text`, or -1
  function wordAt(text, term) {
    for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1)) {
      if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) return at;
    }
    return -1;
  }

  const prepare = entries => entries.map(entry => {
    const text = [...entry.text.normalize("NFC")].join("");
    return { ...entry, text, inNote: plain(entry.note), inSection: plain(entry.section), inText: plain(text) };
  });

  // The best entries first: a section named for the query, then names, then text.
  function search(index, query, limit = 12) {
    const phrase = plain(query.trim()).replace(/\s+/g, " ");
    if (!phrase) return [];
    const terms = phrase.split(" ");
    const score = entry => {
      let total = entry.inSection.startsWith(phrase) ? 4 : 0;
      if (wordAt(entry.inText, phrase) >= 0) total += 2;
      for (const term of terms) {
        const found = (wordAt(entry.inSection, term) >= 0 ? 4 : 0) + (wordAt(entry.inNote, term) >= 0 ? 3 : 0)
          + (wordAt(entry.inText, term) >= 0 ? 2 : 0)
          || (term.length > 2 && entry.inText.includes(term) ? 1 : 0);
        if (!found) return 0;
        total += found;
      }
      return total;
    };
    return index.map((entry, order) => ({ entry, order, score: score(entry) }))
      .filter(hit => hit.score)
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, limit)
      .map(hit => ({ ...hit.entry, snippet: snippet(hit.entry, phrase, terms) }));
  }

  // The text around the match, as [before, match, after]
  function snippet(entry, phrase, terms) {
    for (const wanted of [phrase, ...terms]) {
      let at = wordAt(entry.inText, wanted);
      if (at < 0 && wanted.length > 2) at = entry.inText.indexOf(wanted);
      if (at < 0) continue;
      const from = at > 40 ? entry.text.indexOf(" ", at - 40) + 1 : 0;
      const start = from > at ? at : from;
      const end = at + wanted.length;
      return [(start ? "…" : "") + entry.text.slice(start, at), entry.text.slice(at, end), entry.text.slice(end, end + 70)];
    }
    return [entry.text.slice(0, 100), "", ""];
  }

  if (typeof module !== "undefined") {
    module.exports = { plain, prepare, search };
    return;
  }

  // ---------- The dialog ----------

  const NOTES = new URL("../notes/", document.currentScript.src);
  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  let dialog = null;
  let index = null;
  let failed = false;

  async function load() {
    if (index) return;
    failed = false;
    try {
      const response = await fetch(new URL("search.json", NOTES));
      if (!response.ok) throw new Error(response.status);
      index = prepare(await response.json());
    } catch (err) {
      failed = true;
    }
    render();
  }

  function render() {
    const results = dialog.querySelector(".notes-search__results");
    const query = dialog.querySelector("input").value;
    const message = text => { results.innerHTML = `<p class="notes-search__empty">${text}</p>`; };
    if (failed) return message("The search couldn't load. Check your connection and try again.");
    if (!query.trim()) return message("Type a Greek or English word. Accents don't matter.");
    if (!index) return message("Loading…");
    const hits = search(index, query);
    if (!hits.length) return message("Nothing found.");
    results.innerHTML = hits.map(hit => {
      const [before, match, after] = hit.snippet;
      return `<a href="${esc(new URL(hit.url, NOTES).href + (hit.id ? "#" + hit.id : ""))}">
        <span class="notes-search__name"><b>${esc(hit.note)}</b>${hit.section ? " · " + esc(hit.section) : ""}</span>
        <span class="notes-search__text">${esc(before)}<mark>${esc(match)}</mark>${esc(after)}…</span>
      </a>`;
    }).join("");
  }

  function build() {
    dialog = document.createElement("dialog");
    dialog.className = "notes-search";
    dialog.setAttribute("aria-label", "Search the notes");
    dialog.innerHTML = `<form method="dialog">
        <input type="search" placeholder="Search the notes" aria-label="Search the notes" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button>Close</button>
      </form>
      <div class="notes-search__results" aria-live="polite"></div>`;
    dialog.querySelector("input").addEventListener("input", render);
    // Enter opens the first result
    dialog.querySelector("input").addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      dialog.querySelector(".notes-search__results a")?.click();
    });
    dialog.addEventListener("click", e => {
      const link = e.target.closest("a");
      if (link) openFold(new URL(link.href).hash);
      if (link || e.target === dialog) dialog.close();
    });
    document.body.append(dialog);
  }

  // A fold on the page already open, picked again after it was closed: its #hash doesn't change,
  // so nothing else would open it. Material opens the fold of a new #hash.
  function openFold(hash) {
    const target = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
    if (target?.tagName === "DETAILS") target.open = true;
  }

  function open() {
    if (!dialog || !dialog.isConnected) build();
    render();
    dialog.showModal();
    dialog.querySelector("input").select();
    load();
  }

  document.addEventListener("click", e => {
    if (e.target.closest("[data-notes-search-open]")) open();
  });
  // "/" opens it too
  document.addEventListener("keydown", e => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || dialog?.open) return;
    if (!document.querySelector("[data-notes-search-open]") || e.target.closest("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    open();
  });
})();
