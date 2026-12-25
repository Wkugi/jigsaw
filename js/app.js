// Oberfläche: Leisten, Dialoge, Speichern, Wechsel zwischen Puzzle und Bildertausch.
import { ABLAGEN, Spiel, Tauschspiel, raster, Schnitt } from "./logik.js";
import { Puzzletisch, TISCHE } from "./puzzle.js";
import { Tauschbrett } from "./tausch.js";
import { MUSTER, zeichneMuster } from "./muster.js";
import { MOTIVE } from "./motive.js";
import { spiele, laufend, optionen, merkeOptionen } from "./speicher.js";

if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...k) { this.textContent = ""; this.append(...k); };
const $ = s => document.querySelector(s);
const opt = Object.assign({ start: "puzzle", pruefen: "wunsch", pruefenTausch: "wunsch", tisch: "Filz grün", tempo: 2, teile: 48, drehen: false, spalten: 4, zeilen: 5, quadrat: true }, optionen());
const merke = () => merkeOptionen(opt);
const zeit = s => { s = Math.floor(s); const z = n => String(n).padStart(2, "0"); return s >= 3600 ? `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}` : `${Math.floor(s / 60)}:${z(s % 60)}`; };
const zufallszahl = () => Math.floor(Math.random() * 2 ** 31);

function el(art, eigenschaften = {}, ...kinder) {
  const e = document.createElement(art);
  for (const [k, w] of Object.entries(eigenschaften)) if (k === "klasse") e.className = w; else if (k.startsWith("on")) e.addEventListener(k.slice(2), w); else e[k] = w;
  e.append(...kinder.filter(k => k !== null && k !== undefined));
  return e;
}
const knopf = (text, ruf, klasse = "") => el("button", { type: "button", textContent: text, klasse, onclick: ruf });

let meldeUhr;
function melde(text, ms = 3500) { const m = $("#meldung"); m.textContent = text; m.hidden = false; clearTimeout(meldeUhr); if (ms) meldeUhr = setTimeout(() => { m.hidden = true; }, ms); }

/** Dialog zeigen; knoepfe = [[Text, Wert, wichtig]]. Liefert den Wert, bei Abbruch null. */
function frage(titel, inhalt, knoepfe, klasse = "", bereit) {
  return new Promise(ja => {
    let wert = null;
    const d = el("dialog", { klasse });
    const zu = w => { wert = w; d.close(); };
    d.append(el("h2", { textContent: titel }), el("div", { klasse: "inhalt" }, inhalt),
      el("div", { klasse: "knoepfe" }, ...knoepfe.map(([t, w, wichtig]) => { const k = knopf(t, () => zu(w), wichtig ? "wichtig" : ""); if (wichtig) k.dataset.wichtig = 1; return k; })));
    d.addEventListener("close", () => { d.remove(); ja(wert); });
    document.body.append(d);
    if (!d.showModal) {                      // iOS vor 15.4 kennt <dialog> noch nicht
      const grund = el("div", { klasse: "abdunkeln" }); d.before(grund); d.classList.add("ersatz");
      d.close = () => { grund.remove(); d.dispatchEvent(new Event("close")); }; d.showModal = () => d.setAttribute("open", "");
    }
    d.showModal();
    if (bereit) bereit(d, zu);
  });
}
const sicher = async (text, ja) => (await frage(text, "", [["Abbrechen", null], [ja, true, true]])) === true;
async function frageName(titel, wert) {
  const e = el("input", { type: "text", value: wert, maxLength: 60, enterKeyHint: "done" });
  const n = await frage(titel, e, [["Abbrechen", null], ["Speichern", true, true]], "", (d, zu) => { e.select(); e.addEventListener("keydown", k => { if (k.key === "Enter") { k.preventDefault(); zu(true); } }); });
  return n && e.value.trim() ? e.value.trim() : null;
}
const wahl = (liste, wert, ruf) => { const s = el("select", { onchange: () => ruf(s.value) }, ...liste.map(([t, w]) => el("option", { value: w, textContent: t }))); s.value = liste.some(l => String(l[1]) === String(wert)) ? wert : liste[0][1]; return s; };
const zeile = (name, ...k) => el("div", { klasse: "zeile" }, el("span", { klasse: "name", textContent: name }), ...k);

// ---------------------------------------------------------------------- Bilder
async function bildAus(quelle) {
  const url = typeof quelle === "string" ? quelle : URL.createObjectURL(quelle);
  try {      // onload statt decode(): Safari lehnt decode() bei großen Bildern gelegentlich ab
    return await new Promise((ja, nein) => { const b = new Image(); b.onload = () => ja(b); b.onerror = () => nein(new Error("Bild nicht lesbar: " + (typeof quelle === "string" ? quelle : "Foto"))); b.src = url; });
  } finally { if (typeof quelle !== "string") URL.revokeObjectURL(url); }
}
const masse = b => [b.naturalWidth || b.width, b.naturalHeight || b.height];
function zuschneiden(bild, [x, y, b, h], seite) {
  const f = seite / Math.max(b, h), l = el("canvas", { width: Math.round(b * f), height: Math.round(h * f) }), c = l.getContext("2d");
  c.imageSmoothingQuality = "high"; c.fillStyle = "white"; c.fillRect(0, 0, l.width, l.height); c.drawImage(bild, x, y, b, h, 0, 0, l.width, l.height);
  return l;
}
function mittig(bild, format, anteil = 1, mx = .5, my = .5) {
  const [b, h] = masse(bild), w = Math.min(b, h * format) * anteil, v = w / format;
  return [Math.min(Math.max(b * mx - w / 2, 0), b - w), Math.min(Math.max(h * my - v / 2, 0), h - v), w, v];
}
const alsBlob = (l, art = "image/jpeg", q = .93) => new Promise((ja, nein) => l.toBlob(b => (b ? ja(b) : nein(new Error("Bild zu groß"))), art, q));
const mini = l => { const k = zuschneiden(l, [0, 0, l.width, l.height], 240); return k.toDataURL("image/jpeg", .8); };

// ------------------------------------------------------- Dialog für neues Spiel
let muster = MUSTER.map(a => [a, zufallszahl()]), eigene = [];
async function neuDialog(art) {
  const puzzle = art === "puzzle", w = { teile: opt.teile, drehen: opt.drehen, format: "bild", spalten: opt.spalten, zeilen: opt.zeilen, quadrat: opt.quadrat, anteil: 1, mx: .5, my: .5 };
  let bild = null, name = "", marke = 0;
  const gitter = el("div", { klasse: "motive" }), flaeche = el("div", { klasse: "schnitt" }), c = el("canvas"), anzeige = el("b");
  flaeche.append(c);
  const format = () => { const [b, h] = masse(bild); return puzzle ? (w.format === "bild" ? b / h : +w.format) : w.quadrat ? w.spalten / w.zeilen : b / h; };
  const feld = () => mittig(bild, format(), w.anteil, w.mx, w.my);
  const teilung = () => { const f = feld(); return puzzle ? raster(w.teile, f[2], f[3]) : [w.spalten, w.zeilen]; };
  let bestellt = false;
  const male = () => { if (!bestellt) { bestellt = true; requestAnimationFrame(() => { bestellt = false; zeichne(); }); } };
  function zeichne() {
    if (!bild || !flaeche.clientWidth) return;
    const d = devicePixelRatio || 1, B = flaeche.clientWidth, H = flaeche.clientHeight, [b, h] = masse(bild), f = Math.min(B / b, H / h) * .98, ox = (B - b * f) / 2, oy = (H - h * f) / 2;
    c.width = B * d; c.height = H * d; const k = c.getContext("2d"); k.scale(d, d); k.translate(ox, oy); k.scale(f, f);
    c.abbild = f; k.drawImage(bild, 0, 0, b, h);
    const [x, y, u, v] = feld(), [sp, ze] = teilung();
    k.fillStyle = "rgba(20,20,24,.72)"; k.beginPath(); k.rect(0, 0, b, h); k.rect(x, y, u, v); k.fill("evenodd");
    k.translate(x, y); k.beginPath();
    if (puzzle) { const s = new Schnitt(sp, ze, u, v, 1); for (const l of [...s.waagrecht.slice(1, -1), ...s.senkrecht.slice(1, -1)]) { k.moveTo(...l[0][0]); for (const e of l) for (const i of [1, 4, 7]) k.bezierCurveTo(...e[i], ...e[i + 1], ...e[i + 2]); } }
    else { for (let i = 1; i < sp; i++) { k.moveTo(u * i / sp, 0); k.lineTo(u * i / sp, v); } for (let i = 1; i < ze; i++) { k.moveTo(0, v * i / ze); k.lineTo(u, v * i / ze); } }
    for (const [s, l] of [["rgba(0,0,0,.45)", 2], ["rgba(255,255,255,.65)", .9]]) { k.strokeStyle = s; k.lineWidth = l / f; k.stroke(); }
    k.strokeStyle = "white"; k.lineWidth = 2 / f; k.strokeRect(0, 0, u, v);
    anzeige.textContent = puzzle ? `${sp} × ${ze} = ${sp * ze} Teile` : `${sp} × ${ze}`;
  }
  c.addEventListener("pointerdown", e => { c.setPointerCapture(e.pointerId); c.zieht = [e.clientX, e.clientY]; });
  c.addEventListener("pointermove", e => {
    if (!c.zieht || !bild) return;
    const [b, h] = masse(bild), f = feld(); w.mx = (f[0] + f[2] / 2 + (e.clientX - c.zieht[0]) / c.abbild) / b; w.my = (f[1] + f[3] / 2 + (e.clientY - c.zieht[1]) / c.abbild) / h;
    const g = feld(); w.mx = (g[0] + g[2] / 2) / b; w.my = (g[1] + g[3] / 2) / h; c.zieht = [e.clientX, e.clientY]; male();
  });
  for (const n of ["pointerup", "pointercancel"]) c.addEventListener(n, () => { c.zieht = null; });
  async function nimm(knopf_, titel, laden) {
    const meine = ++marke;
    gitter.querySelectorAll(".an").forEach(k => k.classList.remove("an")); knopf_.classList.add("an");
    try { const b = await laden(); if (meine === marke) { bild = b; name = titel; w.mx = w.my = .5; male(); } } catch { melde("Dieses Bild kann nicht gelesen werden."); }
  }
  function fuelle(erstes) {
    gitter.replaceChildren();
    const rein = (vorschau, titel, laden) => { const k = el("button", { type: "button" }, vorschau, titel); k.addEventListener("click", () => nimm(k, titel, laden)); gitter.append(k); return k; };
    for (const e of eigene) rein(el("img", { src: e.mini, alt: "" }), "Eigenes Foto", async () => e.bild);
    for (const n of MOTIVE) rein(el("img", { src: `motive/mini/${n}.jpg`, alt: "", loading: "lazy" }), n, () => bildAus(`motive/${n}.jpg`));
    for (const [a, s] of muster) rein(zeichneMuster(a, s, 160, 200), a, async () => zeichneMuster(a, s));
    (erstes ? [...gitter.children].find(k => k.textContent === erstes) || gitter.children[0] : gitter.children[0]).click();
  }
  const datei = el("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => {
    if (!datei.files[0]) return;
    try { const b = await bildAus(datei.files[0]), [x, y] = masse(b), l = zuschneiden(b, [0, 0, x, y], Math.min(2600, Math.max(x, y))); eigene.unshift({ bild: l, mini: mini(l) }); eigene = eigene.slice(0, 4); fuelle(); } catch { melde("Dieses Bild kann nicht gelesen werden."); }
    datei.value = "";
  } });
  const groesse = el("input", { type: "range", min: 30, max: 100, value: 100, ariaLabel: "Größe des Ausschnitts", oninput: () => { w.anteil = groesse.value / 100; male(); } });
  let einst;
  if (puzzle) {
    const lo = Math.log(12), hi = Math.log(500), regler = el("input", { type: "range", min: 0, max: 1000, ariaLabel: "Teilezahl", oninput: () => { w.teile = Math.round(Math.exp(lo + (hi - lo) * regler.value / 1000)); male(); } });
    const setze = n => { w.teile = n; regler.value = 1000 * (Math.log(n) - lo) / (hi - lo); male(); }; setze(w.teile);
    einst = [zeile("Teile", regler, anzeige), el("div", { klasse: "zeile eng" }, ...[12, 24, 48, 100, 200, 300, 500].map(n => knopf(String(n), () => setze(n)))),
      zeile("Schwierigkeit", wahl([["Normal: Teile richtig herum", "0"], ["Schwer: zufällig verdreht", "1"]], w.drehen ? "1" : "0", v => { w.drehen = v === "1"; })),
      zeile("Format", wahl([["Wie das Bild", "bild"], ["3 : 2", 3 / 2], ["4 : 3", 4 / 3], ["16 : 9", 16 / 9], ["1 : 1", 1], ["3 : 4 hoch", 3 / 4], ["2 : 3 hoch", 2 / 3]], "bild", v => { w.format = v; male(); }))];
  } else {
    const st = (k, a, b) => wahl([...Array(b - a + 1).keys()].map(i => [String(a + i), a + i]), w[k], v => { w[k] = +v; male(); }), sp = st("spalten", 2, 10), ze = st("zeilen", 2, 12);
    einst = [zeile("Größe", ...[[3, 4], [4, 5], [5, 6], [6, 8]].map(([a, b]) => knopf(`${a} × ${b}`, () => { w.spalten = a; w.zeilen = b; sp.value = a; ze.value = b; male(); }))),
      zeile("Frei wählbar", sp, "×", ze), zeile("Form", wahl([["Quadratische Teile", "1"], ["Rechteckig, ganzes Bild", "0"]], w.quadrat ? "1" : "0", v => { w.quadrat = v === "1"; male(); }))];
  }
  const inhalt = el("div", { klasse: "wahl" },
    el("div", {}, el("div", { klasse: "zeile" }, knopf("Eigenes Foto …", () => datei.click(), "wichtig"), knopf("Andere Muster", () => { muster = MUSTER.map(a => [a, zufallszahl()]); fuelle(name); }), datei), gitter),
    el("div", {}, flaeche, zeile("Ausschnitt", groesse), ...einst));
  const beob = window.ResizeObserver ? new ResizeObserver(male) : { observe() { setTimeout(male, 50); }, disconnect() {} };
  const ok = await frage(puzzle ? "Neues Puzzle" : "Neuer Bildertausch", inhalt, [["Abbrechen", null], ["Starten", true, true]], "breit", () => { beob.observe(flaeche); fuelle(); });
  beob.disconnect();
  if (!ok || !bild) return null;
  const [sp, ze] = teilung();
  Object.assign(opt, puzzle ? { teile: w.teile, drehen: w.drehen } : { spalten: w.spalten, zeilen: w.zeilen, quadrat: w.quadrat }); merke();
  return { bild: zuschneiden(bild, feld(), puzzle && sp * ze > 200 ? 2000 : 1600), sp, ze, drehen: w.drehen, name };
}

// ---------------------------------------------------------------------- Puzzle
const P = { id: null, name: null, geaendert: false, davor: null, blob: null, titel: "Puzzle" };
let modus = "puzzle";
const tisch = new Puzzletisch($("#tisch"), {
  stand(neu) { if (neu) { P.geaendert = true; sichereBald(); } stand(); },
  geloest() { const s = tisch.spiel; melde(`Geschafft! Alle ${s.anzahl} Teile sind an ihrem Platz. ${s.automatik ? "Die Automatik hat mitgebaut." : "Zeit: " + zeit(s.sekunden)}`, 9000); },
  innenteil() { schalte("nurRand", false); },
  ablageBei(x, y) { const e = document.elementFromPoint(x, y), k = e && e.closest("#ablagen button"); return k ? +k.dataset.nr : 0; },
  ziel(nr) { document.querySelectorAll("#ablagen button").forEach(k => k.classList.toggle("ziel", +k.dataset.nr === nr)); },
  automatikEnde() { stand(); leisten(); sichere(); },
});
let sicherUhr;
const sichereBald = () => { clearTimeout(sicherUhr); sicherUhr = setTimeout(sichere, 900); };
async function sichere() {
  clearTimeout(sicherUhr);
  if (!tisch.spiel) return;
  const { blob, ...rest } = P;
  try { await laufend.schreibe("puzzle", { ...rest, stand: tisch.spiel.alsObjekt(), ansicht: { untergrund: tisch.untergrund, nurRand: tisch.nurRand } }); } catch { /* privates Fenster o. Ä. */ }
}
async function zeigePuzzle(spiel, bild, blob, angaben) {
  Object.assign(P, { id: null, name: null, geaendert: false, davor: null, titel: "Puzzle" }, angaben, { blob });
  tisch.nurRand = tisch.herausnehmen = false;
  try { await laufend.schreibe("puzzleBild", blob); } catch { /* s. o. */ }
  tisch.lade(spiel, bild); $("#vorlage img").src = bild.toDataURL("image/jpeg", .8);
  $("#meldung").hidden = true;
  stand(); leisten(); sichere();
}
async function beginnePuzzle(e) {
  const r = $("#flaeche").getBoundingClientRect(), s = new Spiel(e.sp, e.ze, e.bild.width, e.bild.height, zufallszahl(), e.drehen);
  s.format = Math.min(2, Math.max(.55, r.width / Math.max(1, r.height))); s.mische();
  await zeigePuzzle(s, e.bild, await alsBlob(e.bild), { titel: e.name });
}
async function aufCanvas(blob) { const b = await bildAus(blob), [w, h] = masse(b); return zuschneiden(b, [0, 0, w, h], Math.max(w, h)); }
async function darfWechseln() {
  if (!P.geaendert || (tisch.spiel.fertig && !P.id)) return true;
  const a = await frage(P.name ? `„${P.name}“ vorher speichern?` : "Das aktuelle Puzzle vorher speichern?", "", [["Abbrechen", null], ["Nicht speichern", "nein"], ["Speichern", "ja", true]]);
  return a === "nein" || (a === "ja" && await speichere());
}
async function speichere(unter = false) {
  let { id, name } = P;
  if (!id || unter) {
    name = await frageName("Puzzle speichern", name || `${P.titel} ${tisch.spiel.anzahl}`);
    if (!name) return false;
    const da = (await spiele.liste().catch(() => [])).find(e => e.name.toLowerCase() === name.toLowerCase());
    if (da && da.id !== id && !await sicher(`„${name}“ gibt es schon. Überschreiben?`, "Überschreiben")) return false;
    id = da ? da.id : String(Date.now());
  }
  try { await spiele.schreibe({ id, name, zeit: Date.now(), stand: tisch.spiel.alsObjekt(), bild: P.blob, mini: mini(tisch.bild), titel: P.titel }); }
  catch { melde("Das Speichern hat nicht geklappt. Im privaten Modus ist das nicht möglich."); return false; }
  Object.assign(P, { id, name, geaendert: false }); sichere(); melde(`„${name}“ gespeichert.`, 2500);
  return true;
}
async function ladeDialog() {
  tisch.stopp();
  let l; try { l = await spiele.liste(); } catch { l = []; }
  const kasten = el("div", { klasse: "liste" });
  const fuelle = zu => {
    kasten.replaceChildren(...l.map(e => {
      const s = e.stand, n = s.spalten * s.zeilen, fertig = s.gruppen.length === 1;
      return el("div", { klasse: "eintrag" }, el("img", { src: e.mini, alt: "" }),
        el("div", { klasse: "text" }, el("b", { textContent: e.name + (e.id === P.id ? " (offen)" : "") }), `${n} Teile${s.drehen ? ", verdreht" : ""} · ${fertig ? "fertig" : Math.floor((n - s.gruppen.length) / (n - 1) * 100) + " %"}`, el("br"), `${zeit(s.sekunden)} · ${new Date(e.zeit).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })}`),
        el("div", { klasse: "tun" }, knopf("Laden", () => zu(e.id), "wichtig"),
          knopf("Umbenennen", async () => { const n2 = await frageName("Umbenennen", e.name); if (n2 && !l.some(x => x !== e && x.name.toLowerCase() === n2.toLowerCase())) { e.name = n2; await spiele.schreibe(e); if (e.id === P.id) P.name = n2; fuelle(zu); } else if (n2) melde("Diesen Namen gibt es schon."); }),
          knopf("Löschen", async () => { if (await sicher(`„${e.name}“ endgültig löschen?`, "Löschen")) { await spiele.loesche(e.id); l = l.filter(x => x !== e); if (e.id === P.id) Object.assign(P, { id: null, name: null, geaendert: true }); fuelle(zu); } })));
    }));
    if (!l.length) kasten.append("Es ist noch kein Puzzle gespeichert.");
  };
  const id = await frage("Puzzle laden", kasten, [["Schließen", null]], "", (d, zu) => fuelle(zu));
  if (!id || !await darfWechseln()) return;
  try { const e = await spiele.lade(id); await zeigePuzzle(Spiel.ausObjekt(e.stand), await aufCanvas(e.bild), e.bild, { id: e.id, name: e.name, titel: e.titel }); }
  catch { melde("Dieses Puzzle kann nicht geladen werden."); }
}
async function neuesPuzzle() { tisch.stopp(); if (await darfWechseln()) { const e = await neuDialog("puzzle"); if (e) await beginnePuzzle(e); } }

// ---------------------------------------------------------------- Bildertausch
const T = { sekunden: 0 };
const brett = new Tauschbrett($("#brett"), {
  zug: stand, loesenEnde() { stand(); leisten(); },
  geloest() { const s = brett.spiel; melde(`${s.hilfe ? "Fertig, mit Hilfe" : "Geschafft!"}  ·  ${s.zuege} ${s.zuege === 1 ? "Zug" : "Züge"}  ·  ${zeit(T.sekunden)}`, 0); stand(); leisten(); },
});
function beginneTausch(bild, sp, ze) {
  brett.lade(new Tauschspiel(sp, ze), bild); T.sekunden = 0; $("#meldung").hidden = true;
  $("#vorlage img").src = bild.toDataURL("image/jpeg", .8); stand(); leisten();
}
async function neuerTausch() { brett.halteAn(); const e = await neuDialog("tausch"); if (e) beginneTausch(e.bild, e.sp, e.ze); }
async function ueberraschung() {
  let b = null;
  if (Math.random() < .4) try { b = await bildAus(`motive/${MOTIVE[Math.floor(Math.random() * MOTIVE.length)]}.jpg`); } catch { /* dann ein Muster */ }
  if (!b) b = zeichneMuster(MUSTER[Math.floor(Math.random() * MUSTER.length)], zufallszahl());
  const [w, h] = masse(b); beginneTausch(zuschneiden(b, mittig(b, opt.quadrat ? opt.spalten / opt.zeilen : w / h), 1600), opt.spalten, opt.zeilen);
}

// ------------------------------------------------------------ Leisten und Stand
function schalte(was, an = !tisch[was]) { tisch[was] = an; tisch.neu(); leisten(); sichereBald(); }
let vorlageAn = false, autoAn = false, versteckt = [];
const AKTIONEN = {
  puzzle: [
    ["Vorlage", () => { vorlageAn = !vorlageAn; leisten(); }, () => vorlageAn, "v", true],
    ["Tipp", () => { if (!tisch.tipp()) melde("Kein passendes Paar auf dem Tisch sichtbar."); }, null, "t", true, () => !tisch.laeuft && !tisch.spiel.fertig],
    ["Nur Rand", () => schalte("nurRand"), () => tisch.nurRand, "n", false, () => !tisch.laeuft],
    ["Untergrund", () => schalte("untergrund"), () => tisch.untergrund, "u"],
    ["Herausnehmen", () => schalte("herausnehmen"), () => tisch.herausnehmen, "e", false, () => !tisch.laeuft],
    ["Aufräumen", () => tisch.raeumeAuf(), null, "a", false, () => !tisch.laeuft],
    ["Alles zeigen", () => tisch.einpassen(), null, "f", true],
    ["Automatik", () => { autoAn = !autoAn; if (!autoAn) tisch.stopp(); leisten(); }, () => autoAn, "b"],
  ],
  tausch: [
    ["Vorlage", () => { vorlageAn = !vorlageAn; leisten(); }, () => vorlageAn, "v", true],
    ["Tipp", () => brett.zeigeTipp(), null, "t", true, () => !brett.spiel.fertig],
    ["Lösen", () => { if (brett.loest) brett.halteAn(); else brett.loeseVor(); leisten(); }, () => brett.loest, "l", true, () => !brett.spiel.fertig],
    ["Überraschung", ueberraschung, null, "z"],
    ["Neu mischen", () => beginneTausch(brett.bild, brett.spiel.spalten, brett.spiel.zeilen), null, "m"],
  ],
};
const MENUE = {
  puzzle: [["Bildertausch spielen", () => wechsle("tausch")], ["Neues Puzzle …", neuesPuzzle], ["Laden …", ladeDialog], ["Speichern", () => speichere()], ["Speichern unter …", () => speichere(true)]],
  tausch: [["Puzzle spielen", () => wechsle("puzzle")], ["Neues Spiel …", neuerTausch]],
};
const bereit = a => !!(modus === "puzzle" ? tisch.spiel : brett.spiel) && (!a[5] || a[5]());
function leisten() {
  const l = $("#leiste"), a = AKTIONEN[modus];
  const k = a.map(x => { const k = knopf(x[0], () => { x[1](); }, x[2] && x[2]() ? "an" : ""); k.disabled = !bereit(x); return k; });
  l.replaceChildren(knopf("☰ Menü", menue, "oben"), ...k);
  // Was nicht in die Leiste passt, wandert ins Menü; die wichtigsten Knöpfe zuletzt.
  versteckt = [];
  for (const wichtig of [false, true]) for (let i = a.length - 1; i >= 0 && l.scrollWidth > l.clientWidth; i--) if (!!a[i][4] === wichtig) { k[i].remove(); versteckt.unshift(a[i]); }
  $("#tisch").hidden = $("#ablagen").hidden = modus !== "puzzle"; $("#brett").hidden = modus !== "tausch";
  $("#vorlage").hidden = !vorlageAn;
  $("#auto").hidden = !(autoAn && modus === "puzzle");
  $("#autoStart").textContent = tisch.laeuft ? "Anhalten" : P.davor ? "Weiterbauen" : "Starten";
  $("#autoStart").disabled = !tisch.spiel || (!tisch.laeuft && tisch.spiel.fertig);
  $("#autoZurueck").hidden = !P.davor; $("#autoZurueck").disabled = tisch.laeuft;
  document.querySelectorAll("#ablagen button").forEach(k => { k.disabled = tisch.laeuft; });
  tempoText();
}
async function menue() {
  const wert = await frage(modus === "puzzle" ? (P.name ? `Puzzle „${P.name}“` : "Puzzle") : "Bildertausch", el("div", { klasse: "menue" }), [["Schließen", null]], "", (d, zu) => {
    const alle = [...MENUE[modus], ...versteckt, ["Optionen …", optionenDialog], ["Hilfe", hilfe]];
    if (document.fullscreenEnabled) alle.push([document.fullscreenElement ? "Vollbild beenden" : "Vollbild", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())]);
    d.querySelector(".menue").append(...alle.map((x, i) => { const k = knopf(x[0], () => zu(x[1]), i === 0 ? "wichtig" : x[2] && x[2]() ? "an" : ""); k.disabled = x.length > 3 && !bereit(x); return k; }));
  });
  if (wert) await wert();
}
function stand() {
  if (modus === "puzzle" && tisch.spiel) {
    const s = tisch.spiel, n = Array(ABLAGEN + 1).fill(0); for (const g of s.gruppen.values()) n[g.ablage] += g.teile.size;
    document.querySelectorAll("#ablagen button").forEach(k => { const i = +k.dataset.nr; k.textContent = innerWidth < 760 ? (n[i] ? `${i}: ${n[i]}` : `${i}`) : n[i] ? `Ablage ${i} · ${n[i]}` : `Ablage ${i}`; k.setAttribute("aria-label", `Ablage ${i}, ${n[i]} Teile`); });
    $("#stand").textContent = `${s.anzahl} Teile · ${Math.floor(s.verbunden * 100)} % · ${zeit(s.sekunden)}`;
    tempoText();
  } else if (modus === "tausch" && brett.spiel) {
    const s = brett.spiel; $("#stand").textContent = `${s.spalten} × ${s.zeilen} · ${s.zuege} ${s.zuege === 1 ? "Zug" : "Züge"} · ${Math.floor((s.anzahl - s.gruppen().length) / (s.anzahl - 1) * 100)} % · ${zeit(T.sekunden)}`;
  }
}
async function wechsle(m) {
  tisch.stopp(); brett.halteAn(); modus = opt.zuletzt = m; merke(); $("#meldung").hidden = true; leisten();
  if (m === "tausch" && !brett.spiel) await ueberraschung();
  if (m === "puzzle" && !tisch.spiel) await startePuzzle();
  const b = m === "puzzle" ? tisch.bild : brett.bild; if (b) $("#vorlage img").src = b.toDataURL("image/jpeg", .8);
  if (m === "puzzle") { tisch.groesse(); if (!tisch.gezeigt) { tisch.gezeigt = true; tisch.einpassen(); } tisch.neu(); } else brett.groesse();
  stand(); leisten();
}

// ------------------------------------------------------------- Optionen, Hilfe
async function optionenDialog() {
  const n = { ...opt };
  const ok = await frage("Optionen", el("div", {},
    zeile("Start mit", wahl([["Puzzle", "puzzle"], ["Bildertausch", "tausch"], ["Zuletzt benutztes Spiel", "zuletzt"]], n.start, v => { n.start = v; })),
    zeile("Tisch", wahl(Object.keys(TISCHE).map(t => [t, t]), n.tisch, v => { n.tisch = v; })),
    el("h3", { textContent: "Prüfrahmen (grün = passt, rot = liegt falsch)" }),
    zeile("Puzzle", wahl([["Aus", "aus"], ["Auf Wunsch", "wunsch"], ["Auch nach jedem Ablegen", "ablegen"]], n.pruefen, v => { n.pruefen = v; })),
    zeile("Bildertausch", wahl([["Aus", "aus"], ["Auf Wunsch", "wunsch"], ["Immer sichtbar", "immer"]], n.pruefenTausch, v => { n.pruefenTausch = v; })),
    el("p", { klasse: "hinweis", textContent: "Auf Wunsch: lang auf ein Teil drücken, am PC auch Alt + Klick. Lang auf eine freie Stelle gedrückt, werden alle Teile geprüft, beim Puzzle alle losen Teile im Rahmen. Beim Puzzle gilt Verbundenes immer als passend, ein loses Teil nur an seinem Platz im Rahmen." })),
  [["Abbrechen", null], ["Übernehmen", true, true]]);
  if (ok) { Object.assign(opt, n); merke(); wendeOptionenAn(); }
}
function wendeOptionenAn() { tisch.pruefen = opt.pruefen; brett.pruefen = opt.pruefenTausch; tisch.setzeTisch(opt.tisch); tisch.geprueft.clear(); brett.geprueft.clear(); tisch.male(); brett.male(); }
function hilfe() {
  const l = modus === "puzzle" ? [["Teil bewegen", "Mit Finger, Stift oder Maus ziehen. Passende Teile verbinden sich überall auf dem Tisch."], ["Zoomen und verschieben", "Zwei Finger oder Mausrad; leere Fläche ziehen verschiebt den Tisch."], ["Drehen", "Teil antippen, mit der Maus Rechtsklick (nur bei Schwierigkeit „Schwer“)."], ["Prüfen", "Lang auf ein Teil drücken oder Alt + Klick: grün heißt passt, rot heißt liegt falsch."], ["Herausnehmen", "Einschalten und ein Teil aus Verbundenem ziehen, mit der Maus auch Strg + Ziehen."], ["Ablagen", "Teile unten auf eine Ablage ziehen, Antippen holt sie zurück."], ["Untergrund", "Zeigt das Bild blass im Rahmen; Teile rasten dort an ihrem Platz ein."], ["Automatik", "Baut das Puzzle vor deinen Augen. Nach dem Anhalten kannst du selbst weiterbauen oder zum Stand davor zurückkehren."], ["Speichern", "Der offene Tisch wird laufend gesichert. Weitere Puzzles legst du im Menü unter eigenem Namen ab."]]
    : [["Tauschen", "Zieh ein Teil auf einen anderen Platz, die beiden tauschen."], ["Gruppen", "Passende Nachbarn wachsen zusammen und bewegen sich gemeinsam. Was im Weg liegt, rückt in die frei gewordenen Plätze."], ["Prüfen", "Lang auf ein Teil drücken oder Alt + Klick: grün heißt richtiger Platz, rot falscher. Neben dem Brett werden alle geprüft. In den Optionen lässt sich der Rahmen dauerhaft einschalten."], ["Tipp", "Zeigt eine Gruppe (gelb) und ihren endgültigen Platz (blau)."], ["Lösen", "Spielt die Lösung Zug für Zug vor. Ein Tipp aufs Brett hält sie an."]];
  return frage("Hilfe", el("dl", { klasse: "hilfe" }, ...l.flatMap(([a, b]) => [el("dt", { textContent: a }), el("dd", { textContent: b })])), [["Schließen", null, true]]);
}

// ------------------------------------------------------------- Automatik-Leiste
const T0 = .5, T1 = 100;
function tempoText() {
  const t = tisch.tempo; let s = (t < 10 ? t.toFixed(1).replace(".", ",") : Math.round(t)) + "-fach";
  if (tisch.spiel && !tisch.spiel.fertig) { const r = (tisch.spiel.gruppen.size - 1) * 3 / t; s += r > 100 ? ` · noch etwa ${Math.round(r / 60)} min` : ` · noch etwa ${Math.max(5, Math.round(r / 5) * 5)} s`; }
  $("#tempoText").textContent = s;
}
$("#tempo").value = 100 * Math.log(opt.tempo / T0) / Math.log(T1 / T0); tisch.tempo = opt.tempo;
$("#tempo").addEventListener("input", e => { tisch.tempo = opt.tempo = T0 * (T1 / T0) ** (e.target.value / 100); merke(); tempoText(); });
$("#autoStart").addEventListener("click", () => {
  if (tisch.laeuft) { tisch.stopp(); return; }
  if (!P.davor) { P.davor = tisch.spiel.alsObjekt(); leisten(); tisch.groesse(); tisch.einpassen(); }
  tisch.nurRand = tisch.herausnehmen = false; tisch.spiel.automatik = true; tisch.automatik(); leisten();
});
$("#autoZurueck").addEventListener("click", () => { const d = P.davor; P.davor = null; tisch.lade(Spiel.ausObjekt(d), tisch.bild); P.geaendert = true; stand(); leisten(); sichere(); });

// ------------------------------------------------------------------- Ereignisse
for (let i = 1; i <= ABLAGEN; i++) { const k = knopf(`${i}`, () => { if ([...tisch.spiel.gruppen.values()].some(g => g.ablage === i)) { tisch.nurRand = false; tisch.ausAblage(i); leisten(); } }); k.dataset.nr = i; $("#ablagen").append(k); }
const vorlage = $("#vorlage");
vorlage.addEventListener("click", e => {
  if (e.target.closest("button")) { const g = vorlage.classList.toggle("gross"); vorlage.querySelector("button").textContent = g ? "−" : "+"; } else vorlage.classList.toggle("mini");
});
let warHoch = innerHeight > innerWidth;
addEventListener("resize", () => {
  leisten(); stand();
  const hoch = innerHeight > innerWidth;                  // Gerät gedreht: Tisch neu einpassen
  if (hoch !== warHoch && !document.activeElement.matches("input[type=text]")) { warHoch = hoch; setTimeout(() => { if (tisch.spiel && modus === "puzzle") { tisch.groesse(); tisch.einpassen(tisch.spiel.fertig); } }, 250); }
});
addEventListener("keydown", e => {
  if (document.querySelector("dialog") || e.target.matches("input,select")) return;
  const t = e.key.toLowerCase(), strg = e.ctrlKey || e.metaKey;
  if (strg && modus === "puzzle" && (t === "s" || t === "o")) { e.preventDefault(); (t === "s" ? speichere(e.shiftKey) : ladeDialog()); return; }
  if (strg || e.altKey) return;
  if (modus === "puzzle" && tisch.spiel && (t === "+" || t === "-")) { tisch.zoome(t === "+" ? 1.25 : .8); return; }
  const a = AKTIONEN[modus].find(x => x[3] === t); if (a && bereit(a)) a[1]();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (modus === "puzzle") sichere(); } });
addEventListener("pagehide", () => sichere());
document.addEventListener("gesturestart", e => e.preventDefault());
let zuletzt = performance.now();
setInterval(() => {
  const j = performance.now(), d = Math.min(2, (j - zuletzt) / 1000); zuletzt = j;
  if (document.hidden || document.querySelector("dialog")) return;
  if (modus === "puzzle") { const s = tisch.spiel; if (s && !s.fertig && !tisch.laeuft) { s.sekunden += d; stand(); } } else if (brett.spiel && !brett.spiel.fertig && !brett.loest) { T.sekunden += d; stand(); }
}, 1000);

async function startePuzzle() {
  try {
    const d = await laufend.lade("puzzle"), blob = await laufend.lade("puzzleBild");
    if (d && blob) {
      const spiel = Spiel.ausObjekt(d.stand), bild = await aufCanvas(blob);
      if (bild.width === spiel.schnitt.breite && bild.height === spiel.schnitt.hoehe) {
        await zeigePuzzle(spiel, bild, blob, { id: d.id, name: d.name, geaendert: d.geaendert, davor: d.davor, titel: d.titel });
        Object.assign(tisch, d.ansicht); tisch.neu(); leisten();
        return;
      }
    }
  } catch { /* unbrauchbarer Stand: neu beginnen */ }
  const b = await bildAus(`motive/${MOTIVE[0]}.jpg`), [w, h] = masse(b), hoch = innerWidth < innerHeight, f = mittig(b, hoch ? 3 / 4 : w / h);
  const [sp, ze] = raster(opt.teile, f[2], f[3]);
  await beginnePuzzle({ bild: zuschneiden(b, f, 1600), sp, ze, drehen: false, name: MOTIVE[0] });
}

wendeOptionenAn();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  const alt = navigator.serviceWorker.controller, seit = Date.now();
  navigator.serviceWorker.register("sw.js").catch(() => {});
  // neue Fassung kurz nach dem Start gleich übernehmen
  navigator.serviceWorker.addEventListener("controllerchange", async () => { if (alt && Date.now() - seit < 20000 && !document.querySelector("dialog")) { await sichere(); location.reload(); } });
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
window.puzzle = { tisch, brett, P, opt, wechsle };      // für Tests in der Konsole
wechsle(opt.start === "tausch" || (opt.start === "zuletzt" && opt.zuletzt === "tausch") ? "tausch" : "puzzle")
  .then(() => { window.gestartet = true; }, f => window.zeigeFehler(f));
