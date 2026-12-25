// Der Puzzletisch: Zeichnen, Zeigereingabe (Maus, Finger, Stift) und Automatik.
import { ABLAGEN, drehe } from "./logik.js";
import { Baumeister } from "./baumeister.js";

export const TISCHE = { "Filz grün": "#2f5d46", "Filz blau": "#2c4a66", Holz: "#8a6847", Anthrazit: "#34363b", Hell: "#c9c5bb" };
const GUT = "#35d07f", SCHLECHT = "#ff4b4b";
const flaeche = (b, h) => { const l = document.createElement("canvas"); l.width = Math.max(1, Math.round(b)); l.height = Math.max(1, Math.round(h)); return l; };
const messen = flaeche(1, 1).getContext("2d");

function umriss(schnitt, nr) {
  const p = new Path2D(); let k = [1e9, 1e9, -1e9, -1e9], erste = true;
  for (const kante of schnitt.umriss(nr)) {
    if (erste) { p.moveTo(...kante[0]); erste = false; }
    if (kante.length === 2) p.lineTo(...kante[1]);
    else for (const i of [1, 4, 7]) p.bezierCurveTo(...kante[i], ...kante[i + 1], ...kante[i + 2]);
    for (const [x, y] of kante) k = [Math.min(k[0], x), Math.min(k[1], y), Math.max(k[2], x), Math.max(k[3], y)];
  }
  p.closePath();
  return [p, k];
}

class Teilebilder {
  constructor(schnitt, bild) {
    this.schnitt = schnitt; this.bild = bild; this.teile = new Map(); this.schatten = new Map();
    const r = Math.ceil(schnitt.zelle * 0.05) + 2;
    this.pfade = []; this.kaesten = [];
    for (let i = 0; i < schnitt.spalten * schnitt.zeilen; i++) {
      const [p, k] = umriss(schnitt, i);
      this.pfade.push(p); this.kaesten.push([Math.floor(k[0]) - r, Math.floor(k[1]) - r, Math.ceil(k[2]) + r, Math.ceil(k[3]) + r]);
    }
  }
  _maske(nr) {
    const [x0, y0, x1, y1] = this.kaesten[nr], l = flaeche(x1 - x0, y1 - y0), c = l.getContext("2d");
    c.translate(-x0, -y0); c.fill(this.pfade[nr]);
    return l;
  }
  teil(nr, drehung) {                       // Licht kommt auch nach dem Drehen von links oben
    const s = nr * 4 + drehung;
    if (this.teile.has(s)) return this.teile.get(s);
    const m = this._maske(nr), l = flaeche(m.width, m.height), c = l.getContext("2d"), [x0, y0] = this.kaesten[nr], h = flaeche(m.width, m.height), k = h.getContext("2d");
    c.drawImage(m, 0, 0); c.globalCompositeOperation = "source-in"; c.drawImage(this.bild, -x0, -y0); c.globalCompositeOperation = "source-atop";
    const d = Math.max(1, this.schnitt.zelle * 0.022);
    for (const [st, a] of [[d, .24], [d / 2, .35]]) for (const [v, f] of [[1, `rgba(255,255,255,${a})`], [-1, `rgba(0,0,0,${a + .06})`]]) {
      const [dx, dy] = drehe(v * st, v * st, -drehung);
      k.globalCompositeOperation = "copy"; k.drawImage(m, 0, 0);
      k.globalCompositeOperation = "destination-out"; k.drawImage(m, dx, dy);
      k.globalCompositeOperation = "source-in"; k.fillStyle = f; k.fillRect(0, 0, h.width, h.height);
      c.drawImage(h, 0, 0);
    }
    this.teile.set(s, l);
    return l;
  }
  schattenbild(nr) {
    if (!this.schatten.has(nr)) {
      const m = this._maske(nr), f = Math.max(2, this.schnitt.zelle * 0.05), l = flaeche(m.width / f, m.height / f), c = l.getContext("2d");
      c.imageSmoothingQuality = "high"; c.drawImage(m, 0, 0, l.width, l.height); c.globalCompositeOperation = "source-in"; c.fillStyle = "rgba(0,0,0,.5)"; c.fillRect(0, 0, l.width, l.height);
      this.schatten.set(nr, l);
    }
    return this.schatten.get(nr);
  }
  trifft(nr, x, y) { return messen.isPointInPath(this.pfade[nr], x, y); }
}

export class Puzzletisch {
  // melde: stand, verbunden, geloest, innenteil, ablageBei(x, y), ziel(nr), automatikEnde
  constructor(canvas, melde) {
    Object.assign(this, { canvas, c: canvas.getContext("2d"), melde, spiel: null, sicht: { x: 0, y: 0, f: 1 }, zeiger: new Map() });
    Object.assign(this, { untergrund: false, nurRand: false, herausnehmen: false, pruefen: "wunsch", gesperrt: false, tempo: 2, laeuft: false });
    this.erlaubt = g => !this.nurRand || g.teile.size > 1 || this.spiel.hatRand(g);
    this.ruhe = flaeche(1, 1); this.ruheOk = false; this.oben = 0; this.zug = null; this.leuchtet = new Set(); this.geprueft = new Map();
    this.setzeTisch("Filz grün");
    canvas.addEventListener("pointerdown", e => this._runter(e));
    canvas.addEventListener("pointermove", e => this._bewegt(e));
    for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, e => this._hoch(e));
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    canvas.addEventListener("wheel", e => { e.preventDefault(); if (this.spiel) this.zoome(1.0016 ** -(e.deltaY * (e.deltaMode ? 30 : 1)), ...this._ort(e)); }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(() => this.groesse()).observe(canvas); else addEventListener("resize", () => this.groesse());
  }
  // --------------------------------------------------------------- Aufbau, Sicht
  setzeTisch(name) {
    const k = flaeche(256, 256), c = k.getContext("2d"), r = Math.random;
    c.fillStyle = TISCHE[name] || TISCHE["Filz grün"]; c.fillRect(0, 0, 256, 256);
    if (name === "Holz") for (let i = 0; i < 230; i++) { c.fillStyle = `rgba(40,20,5,${.02 + r() * .08})`; c.fillRect(0, r() * 256 | 0, 256, 1 + (r() * 3 | 0)); }
    else for (let i = 0; i < 9000; i++) { c.fillStyle = r() < .5 ? `rgba(255,255,255,${.015 + r() * .04})` : `rgba(0,0,0,${.02 + r() * .05})`; c.fillRect(r() * 256 | 0, r() * 256 | 0, 1 + (r() * 2 | 0), 1); }
    this.kachel = this.c.createPattern(k, "repeat"); this.neu();
  }
  lade(spiel, bild) {
    this.stopp();
    Object.assign(this, { spiel, bild, bilder: new Teilebilder(spiel.schnitt, bild), zug: null, oben: 0 });
    this.leuchtet.clear(); this.geprueft.clear();
    for (const g of spiel.gruppen.values()) this._ebene(g);
    this.groesse(); this.einpassen(spiel.fertig);
  }
  groesse() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const b = Math.round(r.width * this.dpr), h = Math.round(r.height * this.dpr);
    if (this.canvas.width === b && this.canvas.height === h) return;
    const vor = [this.b, this.h];
    this.canvas.width = this.ruhe.width = b; this.canvas.height = this.ruhe.height = h;
    this.b = r.width; this.h = r.height;
    if (vor[0]) { this.sicht.x += (this.b - vor[0]) / 2; this.sicht.y += (this.h - vor[1]) / 2; }
    this.neu();
  }
  neu() { this.ruheOk = false; this.male(); }
  male() { if (!this._bestellt) { this._bestellt = true; requestAnimationFrame(() => { this._bestellt = false; if (this.spiel && this.b) this._zeichne(); }); } }
  _ebene(g) { g.z = -g.teile.size * 1e6 + ++this.oben; }
  sichtbar(g) { return !g.ablage && this.erlaubt(g); }
  reihe() { return [...this.spiel.gruppen.values()].filter(g => this.sichtbar(g)).sort((a, b) => a.z - b.z); }
  welt(x, y) { const s = this.sicht; return [(x - s.x) / s.f, (y - s.y) / s.f]; }
  zoome(q, x = this.b / 2, y = this.h / 2) {
    const s = this.sicht, [x0, y0, x1, y1] = this.spiel.tisch();
    const f = Math.min(Math.max(s.f * q, 0.6 * Math.min(this.b / (x1 - x0), this.h / (y1 - y0))), Math.max(3, 260 / this.spiel.schnitt.zelle));
    const [wx, wy] = this.welt(x, y);
    s.f = f; s.x = x - wx * f; s.y = y - wy * f;
    this.schiebe(0, 0);
  }
  schiebe(dx, dy) {                         // etwas vom Tisch bleibt immer im Bild
    const s = this.sicht, [x0, y0, x1, y1] = this.spiel.tisch(), rx = this.b * .2, ry = this.h * .2;
    s.x = Math.min(Math.max(s.x + dx, rx - x1 * s.f), this.b - rx - x0 * s.f);
    s.y = Math.min(Math.max(s.y + dy, ry - y1 * s.f), this.h - ry - y0 * s.f);
    this.neu();
  }
  einpassen(nurBild = false) {
    if (!this.b) return;
    let [x0, y0, x1, y1] = this.spiel.rahmen(); const d = this.spiel.schnitt.zelle * .35;
    if (!nurBild) for (const g of this.spiel.gruppen.values()) if (this.sichtbar(g)) { const k = this.spiel.kasten(g); x0 = Math.min(x0, k[0]); y0 = Math.min(y0, k[1]); x1 = Math.max(x1, k[2]); y1 = Math.max(y1, k[3]); }
    this._zeige(x0 - d, y0 - d, x1 + d, y1 + d);
  }
  _zeige(x0, y0, x1, y1) {
    const f = Math.min(this.b / (x1 - x0), this.h / (y1 - y0), 3);
    this.sicht = { f, x: this.b / 2 - (x0 + x1) / 2 * f, y: this.h / 2 - (y0 + y1) / 2 * f };
    this.neu();
  }
  // ------------------------------------------------------------------- Zeichnen
  _lage(c, g) {
    const v = g.zeig || g, w = g.drehung * Math.PI / 2 + (g.zeig ? g.zeig.w : 0), s = this.sicht, q = s.f * this.dpr;
    c.setTransform(q * Math.cos(w), q * Math.sin(w), -q * Math.sin(w), q * Math.cos(w), (v.x * s.f + s.x) * this.dpr, (v.y * s.f + s.y) * this.dpr);
  }
  _gruppe(c, g, gehoben) {
    this._lage(c, g);
    const b = this.bilder, z = b.schnitt.zelle, [dx, dy] = drehe(z * (gehoben ? .075 : .025), z * (gehoben ? .075 : .025), -g.drehung), m = c.getTransform();
    const teile = [...g.teile].filter(t => {        // nur, was im Fenster liegt
      const k = b.kaesten[t], x = (k[0] + k[2]) / 2, y = (k[1] + k[3]) / 2, r = (k[2] - k[0] + k[3] - k[1]) * .6 * this.sicht.f * this.dpr;
      const px = m.a * x + m.c * y + m.e, py = m.b * x + m.d * y + m.f;
      return px > -r && py > -r && px < c.canvas.width + r && py < c.canvas.height + r;
    });
    for (const t of teile) { const k = b.kaesten[t]; c.drawImage(b.schattenbild(t), k[0] + dx, k[1] + dy, k[2] - k[0], k[3] - k[1]); }
    for (const t of teile) { const k = b.kaesten[t]; c.drawImage(b.teil(t, g.drehung), k[0], k[1]); }
  }
  _zeichne() {
    const hand = this.zug ? this.zug.g : this.hand, s = this.sicht;
    if (!this.ruheOk) {
      const c = this.ruhe.getContext("2d");
      c.setTransform(this.dpr, 0, 0, this.dpr, s.x % 256 * this.dpr, s.y % 256 * this.dpr);
      c.fillStyle = this.kachel; c.fillRect(-256, -256, this.b + 512, this.h + 512);
      c.setTransform(s.f * this.dpr, 0, 0, s.f * this.dpr, s.x * this.dpr, s.y * this.dpr);
      const { breite: b, hoehe: h } = this.spiel.schnitt;
      c.fillStyle = "rgba(0,0,0,.14)"; c.fillRect(0, 0, b, h);
      if (this.untergrund) { c.globalAlpha = .28; c.drawImage(this.bild, 0, 0); c.globalAlpha = 1; }
      c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1.5 / s.f; c.strokeRect(0, 0, b, h);
      for (const g of this.reihe()) if (g !== hand) this._gruppe(c, g, false);
      this.ruheOk = true; this.ruheHand = hand;
    }
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.ruhe, 0, 0);
    if (hand) this._gruppe(c, hand, true);
    const rahmen = (teile, wie) => { for (const t of teile) { const g = this.spiel.gruppe(t); if (g && this.sichtbar(g)) { this._lage(c, g); wie(t); } } };
    c.lineJoin = "round";
    rahmen(this.leuchtet, t => { c.fillStyle = "rgba(255,235,120,.25)"; c.fill(this.bilder.pfade[t]); c.strokeStyle = "#ffe14d"; c.lineWidth = 3 / s.f; c.stroke(this.bilder.pfade[t]); });
    rahmen(this.geprueft.keys(), t => { for (const [f, b] of [["rgba(0,0,0,.6)", 7], [this.geprueft.get(t) ? GUT : SCHLECHT, 4.5]]) { c.strokeStyle = f; c.lineWidth = b / s.f; c.stroke(this.bilder.pfade[t]); } });
  }
  // --------------------------------------------------------------------- Zeiger
  _ort(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  finde(x, y, umkreis = 0) {
    const gr = this.reihe().reverse(), s = this.spiel.schnitt, proben = [[0, 0]];
    if (umkreis) for (const r of [umkreis / 2, umkreis]) for (let w = 0; w < 8; w++) proben.push([r * Math.cos(w * Math.PI / 4), r * Math.sin(w * Math.PI / 4)]);
    for (const [px, py] of proben) {
      const [wx, wy] = this.welt(x + px, y + py);
      for (const g of gr) {
        const [lx, ly] = drehe(wx - g.x, wy - g.y, -g.drehung), sp = Math.floor(lx / s.tb), ze = Math.floor(ly / s.th);
        for (let z = Math.max(0, ze - 1); z <= Math.min(s.zeilen - 1, ze + 1); z++) for (let q = Math.max(0, sp - 1); q <= Math.min(s.spalten - 1, sp + 1); q++) {
          const t = z * s.spalten + q;
          if (g.teile.has(t) && this.bilder.trifft(t, lx, ly)) return [g, t];
        }
      }
    }
    return [null, null];
  }
  _runter(e) {
    if (!this.spiel) return;
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* künstliche Ereignisse */ }
    const [x, y] = this._ort(e);
    if (e.pointerType === "mouse" && e.button === 2) { this._drehwunsch(x, y); return; }
    if (e.pointerType === "mouse" && e.altKey) { this.pruefe(x, y); return; }
    this.zeiger.set(e.pointerId, [x, y]);
    clearTimeout(this._lang);
    if (this.zeiger.size === 2) { this._ablegen(null); this.schub = null; this.zwei = null; this.zweiAktiv = true; return; }
    if (this.zeiger.size > 2 || this.zweiAktiv) return;
    this.start = [x, y]; this.finger = e.pointerType !== "mouse"; this.geprueftJetzt = false;
    this._lang = setTimeout(() => { this.geprueftJetzt = true; this.pruefe(x, y); }, 550);
    const [g, teil] = this.gesperrt ? [null, null] : this.finde(x, y, this.finger ? 14 : 0);
    if (!g) { this.schub = [x, y]; return; }
    const heraus = (this.herausnehmen || e.ctrlKey || e.metaKey) && g.teile.size > 1;
    this.zug = { g, letzter: this.welt(x, y), bewegt: false, heraus: heraus ? teil : null };
    if (heraus) this.leuchtet = new Set([teil]);
    this.neu();
  }
  _bewegt(e) {
    if (!this.zeiger.has(e.pointerId)) return;
    const [x, y] = this._ort(e); this.zeiger.set(e.pointerId, [x, y]);
    if (this.zweiAktiv) {
      if (this.zeiger.size < 2) return;
      const [a, b] = [...this.zeiger.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
      if (this.zwei) { this.schiebe(m[0] - this.zwei[0], m[1] - this.zwei[1]); this.zoome(d / this.zwei[2], ...m); }
      this.zwei = [...m, d];
      return;
    }
    const weit = Math.hypot(x - this.start[0], y - this.start[1]) >= 7;
    if (weit) clearTimeout(this._lang);
    if (this.schub) { this.schiebe(x - this.schub[0], y - this.schub[1]); this.schub = [x, y]; return; }
    const z = this.zug;
    if (!z || (!z.bewegt && !weit)) return;
    z.bewegt = true;
    if (z.heraus !== null) {
      const t = z.heraus; z.heraus = null; this.leuchtet.clear();
      for (const g of this.spiel.loese(t)) this._ebene(g);
      z.g = this.spiel.gruppe(t);
      if (this.nurRand && !this.spiel.istRand(t)) this.melde.innenteil();
      this.neu();
    }
    const w = this.welt(x, y); z.g.x += w[0] - z.letzter[0]; z.g.y += w[1] - z.letzter[1]; z.letzter = w;
    this.melde.ziel(this.melde.ablageBei(e.clientX, e.clientY));
    this.male();
  }
  _hoch(e) {
    clearTimeout(this._lang);
    if (!this.zeiger.delete(e.pointerId)) return;
    if (this.zweiAktiv) { this.zwei = null; if (!this.zeiger.size) this.zweiAktiv = false; return; }
    this.schub = null;
    this._ablegen(e.type === "pointerup" ? e : null);
  }
  _ablegen(e) {
    const z = this.zug;
    if (!z) return;
    this.zug = null; this.melde.ziel(0);
    if (z.heraus !== null) { this.leuchtet.clear(); this.neu(); return; }
    this._ebene(z.g); this.neu();
    if (!z.bewegt) { if (e && this.finger && !this.geprueftJetzt && this.spiel.drehen) this.dreheG(z.g); return; }
    const nr = e ? this.melde.ablageBei(e.clientX, e.clientY) : 0;
    if (nr) { z.g.ablage = nr; this.melde.stand(true); return; }
    const teil = z.g.nr;
    this.spiel.halteAmTisch(z.g); this.rasteEin(z.g);
    if (this.pruefen === "ablegen" && !this.spiel.fertig) { const g = this.spiel.gruppe(teil); if (g.teile.size > 1 || this.imRahmen(g)) this.markiere([teil]); }
  }
  dreheG(g) { this.spiel.dreheGruppe(g); this.neu(); if (!this.zug) this.rasteEin(g); }
  _drehwunsch(x, y) {
    if (!this.spiel.drehen || this.gesperrt) return;
    if (this.zug) { if (this.zug.heraus === null) { this.spiel.dreheGruppe(this.zug.g, this.zug.letzter); this.zug.bewegt = true; this.male(); } }
    else { const [g] = this.finde(x, y); if (g) this.dreheG(g); }
  }
  rasteEin(g) {
    const zelle = this.spiel.schnitt.zelle, tol = Math.min(Math.max(.17 * zelle, 9 / this.sicht.f), .3 * zelle), meine = new Set(g.teile);
    const [neu, weg] = this.spiel.verbinde(g, tol, this.untergrund, this.erlaubt);
    this.neu();
    if (weg.length) { this._ebene(neu); this._leuchte(meine, 260); }
    this.melde.stand(true);
    if (weg.length && this.spiel.fertig) { neu.x = neu.y = neu.drehung = 0; this.leuchtet.clear(); this.einpassen(true); this.melde.geloest(); }
  }
  _leuchte(teile, ms) { clearTimeout(this._licht); this.leuchtet = new Set(teile); this._licht = setTimeout(() => { this.leuchtet.clear(); this.male(); }, ms); this.male(); }
  // -------------------------------------------------------- Prüfrahmen, Hilfen
  istRichtig(g) { return g.teile.size > 1 || (g.drehung === 0 && Math.hypot(g.x, g.y) <= .3 * this.spiel.schnitt.zelle); }
  imRahmen(g) { const [x, y] = this.spiel.zentrum(g), s = this.spiel.schnitt; return x > -.4 * s.tb && x < s.breite + .4 * s.tb && y > -.4 * s.th && y < s.hoehe + .4 * s.th; }
  markiere(teile) {
    clearTimeout(this._pruef); this.geprueft = new Map(teile.map(t => [t, this.istRichtig(this.spiel.gruppe(t))]));
    this._pruef = setTimeout(() => { this.geprueft.clear(); this.male(); }, 2500); this.male();
  }
  pruefe(x, y) {
    if (this.pruefen === "aus" || this.gesperrt) return;
    const [g, t] = this.finde(x, y, 10);
    this.markiere(g ? [t] : this.reihe().filter(h => h.teile.size === 1 && this.imRahmen(h)).map(h => h.nr));
  }
  raeumeAuf() { this.spiel.format = Math.min(2, Math.max(.55, this.b / this.h)); this.spiel.raeumeAuf(this.erlaubt); this.einpassen(); this.melde.stand(true); }
  ausAblage(nr) {
    const h = this.spiel.ausAblage(nr, this.welt(this.b / 2, this.h / 2));
    h.forEach(g => this._ebene(g)); this.neu();
    this._leuchte(h.flatMap(g => [...g.teile]), 1200); this.melde.stand(true);
  }
  tipp() {
    const p = this.spiel.tipp(this.erlaubt);
    if (!p) return false;
    const k = p.map(t => this.spiel.gruppe(t)).map((g, i) => { const [x, y] = this.spiel.schnitt.mitte(p[i]), [a, b] = drehe(x, y, g.drehung); return [a + g.x, b + g.y]; });
    const d = this.spiel.schnitt.zelle * 1.2, x0 = Math.min(k[0][0], k[1][0]) - d, x1 = Math.max(k[0][0], k[1][0]) + d, y0 = Math.min(k[0][1], k[1][1]) - d, y1 = Math.max(k[0][1], k[1][1]) + d;
    const [a, b] = this.welt(0, 0), [u, v] = this.welt(this.b, this.h);
    if (x0 < a || y0 < b || x1 > u || y1 > v) { if (x1 - x0 > u - a || y1 - y0 > v - b) this._zeige(x0, y0, x1, y1); else { this.sicht.x = this.b / 2 - (x0 + x1) / 2 * this.sicht.f; this.sicht.y = this.h / 2 - (y0 + y1) / 2 * this.sicht.f; this.neu(); } }
    this._leuchte(p, 3000);
    return true;
  }
  // ------------------------------------------------------------------- Automatik
  automatik() {
    if (this.laeuft || this.spiel.fertig) return;
    for (let i = 1; i <= ABLAGEN; i++) if ([...this.spiel.gruppen.values()].some(g => g.ablage === i)) this.ausAblage(i);
    this.zug = null; this.gesperrt = this.laeuft = true;
    this.plan = new Baumeister(this.spiel, ...bildwerte(this.bild, this.spiel.schnitt)).schritte();
    this.griff = this.hand = null; this._zuletzt = performance.now();
    const takt = jetzt => { if (!this.laeuft) return; this.rechne(Math.min(.1, (jetzt - this._zuletzt) / 1000) * this.tempo, performance.now() + 14); this._zuletzt = jetzt; requestAnimationFrame(takt); };
    requestAnimationFrame(takt);
  }
  stopp() {
    if (!this.laeuft) return;
    this.laeuft = this.gesperrt = false; this.plan.return();
    if (this.hand) { const g = this.hand; delete g.zeig; this.spiel.halteAmTisch(g); this._lege(g); }
    this.neu(); this.melde.automatikEnde();
  }
  rechne(sek, bis = Infinity) {
    while (this.laeuft && sek > 0 && performance.now() < bis) {
      if (!this.griff) {
        const n = this.plan.next();
        if (n.done) { this.hand = null; this.stopp(); return; }
        this.griff = n.value; this._beginne();
        if (!this.griff) continue;
      }
      const d = Math.min(sek, this.dauer - this.t); this.t += d; sek -= d;
      const [art, g, a] = this.griff, t = this.dauer ? this.t / this.dauer : 1, s = t * t * t * (10 - 15 * t + 6 * t * t);
      if (art === "zieh") { const b = 4 * s * (1 - s); g.x = this.von[0] + this.weg[0] * s + this.quer[0] * b; g.y = this.von[1] + this.weg[1] * s + this.quer[1] * b; }
      if (art === "dreh") { const w = a * Math.PI / 2 * s, x = g.x - this.mitte[0], y = g.y - this.mitte[1]; g.zeig = { w, x: this.mitte[0] + x * Math.cos(w) - y * Math.sin(w), y: this.mitte[1] + x * Math.sin(w) + y * Math.cos(w) }; }
      if (this.t >= this.dauer - 1e-9) { if (art === "dreh") { delete g.zeig; for (let i = 0; i < (a + 4) % 4; i++) this.spiel.dreheGruppe(g); } this.griff = null; }
    }
    this.male();
  }
  _beginne() {
    const [art, g, a, b, bogen] = this.griff; this.t = 0;
    if (art === "pause") this.dauer = g;
    else if (art === "nimm") { this.hand = g; this.dauer = .1; this.ruheOk = false; }
    else if (art === "dreh") { this.dauer = .2 + .08 * Math.abs(a); this.mitte = this.spiel.zentrum(g); }
    else if (art === "zieh") { const [x, y] = this.spiel.zentrum(g), dx = a[0] - x, dy = a[1] - y; this.von = [g.x, g.y]; this.weg = [dx, dy]; this.quer = [-dy * bogen, dx * bogen]; this.dauer = b; }
    else { this._lege(g); this.griff = null; }
  }
  _lege(g) { this.hand = null; this._ebene(g); this.rasteEin(g); }
}

function bildwerte(bild, s, k = 6) {
  const l = flaeche(s.spalten * k, s.zeilen * k), c = l.getContext("2d", { willReadFrequently: true }), farben = [], detail = [];
  c.imageSmoothingQuality = "high"; c.drawImage(bild, 0, 0, l.width, l.height);
  const d = c.getImageData(0, 0, l.width, l.height).data;
  for (let t = 0; t < s.spalten * s.zeilen; t++) {
    const px = [];
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const i = ((Math.floor(t / s.spalten) * k + y) * l.width + t % s.spalten * k + x) * 4; px.push([d[i], d[i + 1], d[i + 2]]); }
    const m = [0, 1, 2].map(i => px.reduce((a, p) => a + p[i], 0) / px.length);
    farben.push(m); detail.push(5 + Math.sqrt(px.reduce((a, p) => a + (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2, 0) / px.length));
  }
  return [farben, detail];
}
