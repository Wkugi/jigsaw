// Dauerhafte Ablage im Browser: Optionen in localStorage, Puzzles samt Bild in IndexedDB.
const warte = a => new Promise((ja, nein) => { a.onsuccess = () => ja(a.result); a.onerror = () => nein(a.error); });
let db = null;
async function lager(modus, name = "spiele") {
  db ||= new Promise((ja, nein) => {
    const a = indexedDB.open("woku-puzzle", 1);
    a.onupgradeneeded = () => { a.result.createObjectStore("spiele", { keyPath: "id" }); a.result.createObjectStore("laufend"); };
    a.onsuccess = () => ja(a.result); a.onerror = () => nein(a.error);
  }).catch(f => { db = null; throw f; });
  return (await db).transaction(name, modus).objectStore(name);
}
export const spiele = {
  liste: async () => (await warte((await lager("readonly")).getAll())).sort((a, b) => b.zeit - a.zeit),
  lade: async id => warte((await lager("readonly")).get(id)),
  schreibe: async e => warte((await lager("readwrite")).put(e)),
  loesche: async id => warte((await lager("readwrite")).delete(id)),
};
export const laufend = {
  lade: async k => warte((await lager("readonly", "laufend")).get(k)),
  schreibe: async (k, w) => warte((await lager("readwrite", "laufend")).put(w, k)),
};
export function optionen() { try { return JSON.parse(localStorage.getItem("woku-puzzle")) || {}; } catch { return {}; } }
export function merkeOptionen(o) { try { localStorage.setItem("woku-puzzle", JSON.stringify(o)); } catch { /* dann eben nur für jetzt */ } }
