// Dauerhafte Ablage im Browser: Optionen in localStorage, Puzzles samt Bild in IndexedDB.
const warte = a => new Promise((ja, nein) => { a.onsuccess = () => ja(a.result); a.onerror = () => nein(a.error); });
let db = null;
function oeffne() {
  return new Promise((ja, nein) => {
    // Manche iOS-Fassungen antworten beim ersten Öffnen nie; das Spiel soll dann trotzdem starten.
    setTimeout(() => nein(new Error("Speicher antwortet nicht")), 3000);
    const a = indexedDB.open("woku-puzzle", 1);
    a.onupgradeneeded = () => { a.result.createObjectStore("spiele", { keyPath: "id" }); a.result.createObjectStore("laufend"); };
    a.onsuccess = () => ja(a.result);
    a.onerror = () => nein(a.error);
  });
}
async function lager(modus, name = "spiele") {
  if (!db) db = oeffne().catch(f => { db = null; throw f; });
  try { return (await db).transaction(name, modus).objectStore(name); }
  catch (f) { db = null; throw f; }          // iOS schließt die Verbindung manchmal im Hintergrund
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
export function optionen() { try { return JSON.parse(localStorage.getItem("woku-puzzle")) || {}; } catch (f) { return {}; } }
export function merkeOptionen(o) { try { localStorage.setItem("woku-puzzle", JSON.stringify(o)); } catch (f) { /* dann eben nur für jetzt */ } }
