// The dictionary's list for the vocabulary sheet: words the learner adds while looking words up or
// reading, copied as rows to paste into the words tab's columns C–H. Shared with
// tests/test_reading.js (the helpers only).
//
// Three parts, in one file because they all need the list:
//   - the helpers that put an entry in the sheet's words: sheetPos(pos), nounAttributes(head),
//     sheetGloss(gloss), and rows(items), the tab-separated rows;
//   - in the dictionary app (apps/dictionary.html), the + next to an entry's part of speech and on
//     reading mode's word cards adds that headword and entry; reading mode also shows the list
//     beside the text;
//   - on the dictionary's page (overrides/app.html with sheet_list: true), the bar's button opens
//     a dialog with the list: pick a word to open it in the frame, × removes one, the copy button
//     copies the rows, and "Clear all" empties the list, with an undo until the dialog closes.
//
// The list is per device, in localStorage (`gdict-sheet`), oldest first, the order the rows are
// pasted in, and kept after copying. One item per headword and part of speech, so μικρός can go
// in as an adjective and as a noun. Each item is worked out in the app when it's added, since the
// page has no dictionary and entry ids change between builds: { word, english, pos, attributes,
// colour }, pos in the sheet's words and colour the dictionary's (verb, noun, adj, adv, prep, other).
//
// The frame and the page are separate windows on one origin, so a change in one reaches the other
// as a storage event; "sheet-list" fires for a change in either.

(function (root) {
  "use strict";

  // ---------- Entries in the sheet's words ----------

  // The dictionary's parts of speech in the sheet's words: adjective, adverb, preposition...
  const SHEET_POS = {
    adj: "adjective", participle: "adjective", adv: "adverb", prep: "preposition", conj: "conjunction",
    pron: "pronoun", prep_phrase: "prepositional phrase", name: "noun", num: "numeral",
    intj: "interjection", det: "determiner",
  };
  const sheetPos = pos => SHEET_POS[pos] || String(pos || "").replace(/_/g, " ");

  // A noun's attributes from its headword line: its gender, or invariable for ο/η γιατρός.
  function nounAttributes(head) {
    const m = /^((?:masculine|feminine|neuter)(?: or (?:masculine|feminine|neuter))*)\b/.exec(head || "");
    if (!m) return "";
    if (!m[1].includes(" or ")) return m[1];
    return m[1] === "masculine or feminine" ? "invariable" : "";
  }

  // A meaning trimmed for the english column: without the explanation in brackets after it or a
  // full stop. "house, home (structure built or serving as an abode…)" -> "house, home".
  const sheetGloss = gloss => String(gloss || "").replace(/(\s*\([^()]*\))+\s*\.?\s*$/, "").replace(/\.$/, "").trim();

  // The rows for columns C–H: english, greek, examples, notes, part of speech, attributes.
  // Tab-separated, so a paste into column C fills the cells across and the rows down. Examples
  // and notes are left empty for the learner to write. A tab or line break inside a cell would
  // split it.
  const cell = s => String(s ?? "").replace(/\s+/g, " ").trim();
  const rows = items => items
    .map(i => [i.english, i.word, "", "", i.pos, i.attributes].map(cell).join("\t"))
    .join("\n");

  const helpers = { sheetPos, nounAttributes, sheetGloss, rows };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = helpers;
    return;
  }

  // ---------- The list ----------

  const KEY = "gdict-sheet";

  function list() {
    try {
      const items = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(items) ? items.filter(item => item && typeof item.word === "string") : [];
    } catch (err) {
      return [];
    }
  }

  function write(items) {
    try {
      if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
      else localStorage.removeItem(KEY);
    } catch (err) {}
    dispatchEvent(new Event("sheet-list"));
  }

  const same = (item, word, pos) => item.word === word && item.pos === pos;
  const has = (word, pos) => list().some(item => same(item, word, pos));
  const add = item => { if (!has(item.word, item.pos)) write([...list(), item]); };
  const remove = (word, pos) => write(list().filter(item => !same(item, word, pos)));
  // Clears the list and returns what it held, for an undo.
  function clear() {
    const items = list();
    write([]);
    return items;
  }
  const restore = items => write(items || []);

  // Copies the list's rows: the clipboard API, else a hidden textarea and the older copy command.
  async function copy(items = list()) {
    const text = rows(items);
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {}
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position: fixed; top: 0; left: 0; opacity: 0;";
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (err) {}
    area.remove();
    return ok;
  }

  root.SheetList = { KEY, ...helpers, list, has, add, remove, clear, restore, copy };
  addEventListener("storage", e => {
    if (e.key === KEY || e.key === null) dispatchEvent(new Event("sheet-list"));
  });

  // ---------- The dialog, on the page around the dictionary's frame ----------

  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Material Symbols' "close", "content_copy" and the sweep icon (Apache 2.0)
  const CLOSE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20" width="20" fill="currentColor" aria-hidden="true"><path d="M6.4,19L5,17.6L10.6,12L5,6.4L6.4,5L12,10.6L17.6,5L19,6.4L13.4,12L19,17.6L17.6,19L12,13.4L6.4,19Z"/></svg>';
  const COPY = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20" width="20" fill="currentColor" aria-hidden="true"><path d="M9,18q-0.82,0-1.41-0.59T7,16V4Q7,3.17 7.59,2.59T9,2h9q0.82,0 1.41,0.59T20,4V16q0,0.82-0.59,1.41T18,18H9Zm0-2h9V4H9V16ZM5,22q-0.83,0-1.41-0.59T3,20V6H5V20H16v2H5Zm4-6V4V16Z"/></svg>';
  const SWEEP = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20" width="20" fill="currentColor" aria-hidden="true"><path d="M11,11h2V4q0-0.43-0.29-0.71T12,3T11.29,3.29T11,4v7ZM5,15H19V13H5v2ZM3.55,21H6V19q0-0.43 0.29-0.71T7,18t0.71,0.29T8,19v2h3V19q0-0.43 0.29-0.71T12,18t0.71,0.29T13,19v2h3V19q0-0.43 0.29-0.71T17,18t0.71,0.29T18,19v2h2.45l-1-4H4.55l-1,4Zm16.9,2H3.55q-0.98,0-1.58-0.77T1.63,20.5L3,15V13q0-0.83 0.59-1.41T5,11H9V4Q9,2.75 9.88,1.88T12,1t2.13,0.88T15,4v7h4q0.83,0 1.41,0.59Q21,12.18 21,13v2l1.38,5.5q0.33,0.95-0.29,1.73T20.45,23ZM19,13H5H19Zm-6-2H11q0,0 0.29,0T12,11t0.71,0T13,11Z"/></svg>';

  let dialog = null;
  let cleared = null;   // what "Clear all" took, until the dialog closes
  let statusTimer = 0;

  const frame = () => document.querySelector("iframe.drill-frame");

  function render() {
    const items = list();
    const body = dialog.querySelector(".saved__body");
    dialog.querySelector(".sheet-list__count").textContent = items.length || "";
    if (cleared) {
      body.innerHTML = `<p class="saved__empty">Cleared ${cleared.length} ${cleared.length === 1 ? "word" : "words"}.
        <button type="button" class="saved__undo" data-undo>Undo</button></p>`;
    } else if (!items.length) {
      body.innerHTML = "<p class=\"saved__empty\">Nothing here yet. Press + next to a part of speech in a word's entry, or on a word's card in Read.</p>";
    } else {
      body.innerHTML = `<ul class="saved__list">${items.map(item => {
        const meta = [item.pos, item.attributes].filter(Boolean).join(" · ");
        return `<li class="saved__item pos-${esc(item.colour || "other")}">
          <button type="button" class="saved__word sheet-list__word" data-open="${esc(item.word)}">
            <span><span class="saved__greek" lang="el">${esc(item.word)}</span> <span class="sheet-list__meta">${esc(meta)}</span></span>
            <span class="saved__gloss">${esc(item.english || "")}</span>
          </button>
          <button type="button" class="saved__remove" data-remove="${esc(item.word)}" data-pos="${esc(item.pos)}" aria-label="Remove ${esc(item.word)}" title="Remove">${CLOSE}</button>
        </li>`;
      }).join("")}</ul>`;
    }
    dialog.querySelector("[data-clear]").hidden = !items.length || !!cleared;
    dialog.querySelector("[data-copy]").disabled = !items.length;
  }

  function say(text) {
    const status = dialog.querySelector(".picker__status");
    status.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { status.textContent = ""; }, 3000);
  }

  function build() {
    dialog = document.createElement("dialog");
    dialog.className = "picker saved sheet-list";
    dialog.setAttribute("aria-label", "For the sheet");
    dialog.innerHTML = `<form method="dialog">
      <h2>For the sheet <span class="sheet-list__count"></span></h2>
      <p>Copy, then paste into column C of the words tab. Each row fills english, greek, part of speech and attributes, with examples and notes left empty. Kept on this device.</p>
      <div class="saved__body"></div>
      <p class="picker__status" role="status"></p>
      <div class="saved__actions">
        <button type="button" class="saved__clear sheet-list__copy" data-copy>${COPY}<span>Copy rows</span></button>
        <button type="button" class="saved__clear" data-clear>${SWEEP}<span>Clear all</span></button>
        <button class="picker__done" value="done">Done</button>
      </div>
    </form>`;
    dialog.addEventListener("click", async e => {
      if (e.target === dialog) return dialog.close();
      const open = e.target.closest("[data-open]");
      const removing = e.target.closest("[data-remove]");
      if (open) {
        const win = frame()?.contentWindow;
        if (win) win.location.hash = "#" + encodeURIComponent(open.dataset.open);
        dialog.close();
      } else if (removing) {
        remove(removing.dataset.remove, removing.dataset.pos);
        dialog.querySelector("[data-open], [data-clear]:not([hidden]), .picker__done")?.focus();
      } else if (e.target.closest("[data-copy]")) {
        const items = list();
        if (!items.length) return;
        say(await copy(items) ? `Copied ${items.length} ${items.length === 1 ? "row" : "rows"}.` : "Couldn't copy.");
      } else if (e.target.closest("[data-clear]")) {
        cleared = clear();
        render();   // clear() drew the list before cleared was set
        dialog.querySelector("[data-undo]")?.focus();
      } else if (e.target.closest("[data-undo]")) {
        const items = cleared;
        cleared = null;
        restore(items);
      }
    });
    dialog.addEventListener("close", () => { cleared = null; });
    document.body.append(dialog);
  }

  // Added or removed here, in the frame, or in another tab: the open dialog follows.
  addEventListener("sheet-list", () => { if (dialog?.open) render(); });

  document.addEventListener("click", e => {
    if (!e.target.closest("[data-sheet-list-open]")) return;
    if (!dialog || !dialog.isConnected) build();
    cleared = null;
    dialog.querySelector(".picker__status").textContent = "";
    render();
    dialog.showModal();
  });
})(this);
