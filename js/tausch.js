// Das Brett des Bildertauschs: Zeichnen, Ziehen, Tipp, Lösung, Prüfrahmen.
const RICHTUNGEN = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // oben, rechts, unten, links

export class Tauschbrett {
  // melde: zug, geloest, loesenEnde
  constructor(canvas, melde) {
    Object.assign(this, { canvas, c: canvas.getContext("2d"), melde, spiel: null, pruefen: "wunsch", versatz: new Map(), glanz: new Map(), geprueft: new Set(), zug: null, hinweis: null, traege: 75, loest: false });
    canvas.addEventListener("pointerdown", e => this._runter(e));
    canvas.addEventListener("pointermove", e => this._bewegt(e));
    canvas.addEventListener("pointerup", e => this._hoch(e, true));
    canvas.addEventListener("pointercancel", e => this._hoch(e, false));
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    if (window.ResizeObserver) new ResizeObserver(() => this.groesse()).observe(canvas); else addEventListener("resize", () => this.groesse());
  }
  lade(spiel, bild) {
    this.halteAn(); clearTimeout(this._lang);
    Object.assign(this, { spiel, bild, zug: null, hinweis: null });
    this.versatz.clear(); this.glanz.clear(); this.geprueft.clear();
    this.groesse(true);
  }
  groesse(immer) {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height || !this.spiel) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    const b = Math.round(r.width * this.dpr), h = Math.round(r.height * this.dpr);
    if (!immer && this.canvas.width === b && this.canvas.height === h) return;
    this.canvas.width = b; this.canvas.height = h;
    const rand = Math.min(14, r.width * .025), f = Math.min((r.width - 2 * rand) / this.bild.width, (r.height - 2 * rand) / this.bild.height);
    this.bb = this.bild.width * f; this.bh = this.bild.height * f; this.x0 = (r.width - this.bb) / 2; this.y0 = (r.height - this.bh) / 2;
    this.tb = this.bb / this.spiel.spalten; this.th = this.bh / this.spiel.zeilen;
    this.pix = document.createElement("canvas"); this.pix.width = Math.round(this.bb * this.dpr); this.pix.height = Math.round(this.bh * this.dpr);
    const p = this.pix.getContext("2d"); p.imageSmoothingQuality = "high"; p.drawImage(this.bild, 0, 0, this.pix.width, this.pix.height);
    this.versatz.clear(); this.male();
  }
  male() { if (!this._bestellt) { this._bestellt = true; requestAnimationFrame(t => { this._bestellt = false; if (this.spiel && this.pix) this._zeichne(t); }); } }
  ort(i) { return [this.x0 + (i % this.spiel.spalten) * this.tb, this.y0 + Math.floor(i / this.spiel.spalten) * this.th]; }
  platzBei(x, y) {
    const s = Math.floor((x - this.x0) / this.tb), z = Math.floor((y - this.y0) / this.th);
    return s >= 0 && s < this.spiel.spalten && z >= 0 && z < this.spiel.zeilen ? z * this.spiel.spalten + s : null;
  }
  _form(i, x, y) {                           // Rundung und Fuge nur, wo nichts anschließt
    const zu = RICHTUNGEN.map(r => this.spiel.verbunden(i, ...r)), a = zu.map(v => (v ? -.4 : 1.5)), r = Math.min(this.tb, this.th) * .09;
    const eck = (p, q) => (zu[p] || zu[q] ? 0 : r), x0 = x + a[3], y0 = y + a[0], x1 = x + this.tb - a[1], y1 = y + this.th - a[2];
    const [lo, ro, ru, lu] = [eck(3, 0), eck(0, 1), eck(1, 2), eck(2, 3)], p = new Path2D();
    p.moveTo(x0 + lo, y0); p.lineTo(x1 - ro, y0); p.quadraticCurveTo(x1, y0, x1, y0 + ro); p.lineTo(x1, y1 - ru); p.quadraticCurveTo(x1, y1, x1 - ru, y1);
    p.lineTo(x0 + lu, y1); p.quadraticCurveTo(x0, y1, x0, y1 - lu); p.lineTo(x0, y0 + lo); p.quadraticCurveTo(x0, y0, x0 + lo, y0);
    return p;
  }
  _teil(i, dx, dy) {
    // Bewusst Ausschneiden und drawImage: verschobene Füllmuster malt Safari auf iPad und iPhone nur teilweise.
    const c = this.c, t = this.spiel.feld[i], [x, y] = this.ort(i), form = this._form(i, x + dx, y + dy);
    const s = t % this.spiel.spalten, z = Math.floor(t / this.spiel.spalten), rand = 1, fx = this.pix.width / this.bb, fy = this.pix.height / this.bh;
    const u0 = Math.max(0, s * this.tb - rand), v0 = Math.max(0, z * this.th - rand), u1 = Math.min(this.bb, (s + 1) * this.tb + rand), v1 = Math.min(this.bh, (z + 1) * this.th + rand);
    c.save(); c.clip(form);
    c.drawImage(this.pix, u0 * fx, v0 * fy, (u1 - u0) * fx, (v1 - v0) * fy, x + dx + u0 - s * this.tb, y + dy + v0 - z * this.th, u1 - u0, v1 - v0);
    c.restore();
    const g = this.glanz.get(t);
    if (g) { c.fillStyle = `rgba(255,255,255,${.6 * g})`; c.fill(form); }
  }
  _weg() { const z = this.zug; return this.spiel.begrenze(z.menge, Math.round((z.x - z.x0) / this.tb), Math.round((z.y - z.y0) / this.th)); }
  _zeichne(jetzt) {
    const c = this.c, dt = Math.min(50, jetzt - (this._zuletzt || jetzt)), s = this.spiel;
    this._zuletzt = jetzt;
    const f = Math.exp(-dt / this.traege), g = Math.exp(-dt / 160);
    for (const [t, [x, y]] of this.versatz) if (Math.abs(x) + Math.abs(y) < .6) this.versatz.delete(t); else this.versatz.set(t, [x * f, y * f]);
    for (const [t, v] of this.glanz) if (v < .02) this.glanz.delete(t); else this.glanz.set(t, v * g);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = "#1b1d24"; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.fillStyle = "#2a2d37"; c.fillRect(this.x0 - 5, this.y0 - 5, this.bb + 10, this.bh + 10);
    const hand = this.zug ? this.zug.menge : new Set(), unten = s.feld.map((_, i) => i).filter(i => !hand.has(i));
    unten.sort((a, b) => this.versatz.has(s.feld[a]) - this.versatz.has(s.feld[b]));
    for (const i of unten) this._teil(i, ...(this.versatz.get(s.feld[i]) || [0, 0]));
    this._pruefung(hand);
    if (this.zug) {
      const dx = this.zug.x - this.zug.x0, dy = this.zug.y - this.zug.y0, [wx, wy] = this._weg();
      if (wx || wy) this._umrande(new Set([...hand].map(i => i + wy * s.spalten + wx)), "rgba(255,255,255,.85)", [9, 8]);
      c.fillStyle = "rgba(0,0,0,.45)"; for (const i of hand) { const [x, y] = this.ort(i); c.fill(this._form(i, x + dx + 6, y + dy + 8)); }
      for (const i of hand) this._teil(i, dx, dy);
    }
    if (this.hinweis) {
      const [m, dx, dy] = this.hinweis, ziel = new Set([...m].map(i => i + dy * s.spalten + dx));
      this._umrande(ziel, "#7fd4ff", [9, 8]); this._umrande(m, "#ffe14d", []);
      const mitte = l => [...l].map(i => this.ort(i)).reduce((a, p) => [a[0] + p[0] / l.size, a[1] + p[1] / l.size], [this.tb / 2, this.th / 2]);
      this._pfeil(mitte(m), mitte(ziel));
    }
    if (this.versatz.size || this.glanz.size) this.male(); else this._zuletzt = 0;
  }
  _umrande(m, farbe, strich) {
    const c = this.c, sp = this.spiel.spalten; c.lineCap = "round";
    for (const [f, b, d] of [["rgba(0,0,0,.5)", 6, []], [farbe, 3.5, strich]]) {
      c.strokeStyle = f; c.lineWidth = b; c.setLineDash(d); c.beginPath();
      for (const i of m) {
        const [x, y] = this.ort(i), e = [[x, y], [x + this.tb, y], [x + this.tb, y + this.th], [x, y + this.th]];
        RICHTUNGEN.forEach(([dx, dy], k) => { const q = i % sp + dx; if (q < 0 || q >= sp || !m.has(i + dy * sp + dx)) { c.moveTo(...e[k]); c.lineTo(...e[(k + 1) % 4]); } });
      }
      c.stroke();
    }
    c.setLineDash([]);
  }
  _pruefung(hand) {
    const s = this.spiel, immer = this.pruefen === "immer" && !s.fertig, sp = s.spalten, c = this.c;
    if (!immer && !this.geprueft.size) return;
    const b = Math.max(2.5, Math.min(this.tb, this.th) * .035), e = b / 2 + 2; c.lineCap = "round";
    for (const g of s.gruppen()) {
      const l = [...g];
      if ((hand.has(l[0]) && Math.hypot(this.zug.x - this.zug.x0, this.zug.y - this.zug.y0) > 6) || (!immer && !l.some(i => this.geprueft.has(s.feld[i])))) continue;
      const nach = (i, dx, dy) => { const q = i % sp + dx; return q >= 0 && q < sp && g.has(i + dy * sp + dx); };
      c.beginPath();
      for (const i of l) {
        const [ox, oy] = this.ort(i), [vx, vy] = this.versatz.get(s.feld[i]) || [0, 0], mx = ox + vx + this.tb / 2, my = oy + vy + this.th / 2;
        for (const [dx, dy] of RICHTUNGEN) if (!nach(i, dx, dy)) {
          const qx = -dy, qy = dx, halb = (qx ? this.tb : this.th) / 2, ax = mx + dx * (this.tb / 2 - e), ay = my + dy * (this.th / 2 - e);
          const [p, q] = [-1, 1].map(v => { const n = nach(i, v * qx, v * qy), r = n ? halb + (nach(i, v * qx + dx, v * qy + dy) ? e : 0) : halb - e; return [ax + v * qx * r, ay + v * qy * r]; });
          c.moveTo(...p); c.lineTo(...q);
        }
      }
      for (const [f, d] of [["rgba(0,0,0,.5)", b + 2.5], [l.every(i => s.feld[i] === i) ? "#35d07f" : "#ff4b4b", b]]) { c.strokeStyle = f; c.lineWidth = d; c.stroke(); }
    }
  }
  _pfeil(a, b) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = this.c;
    if (l < 1) return;
    const ex = (b[0] - a[0]) / l, ey = (b[1] - a[1]) / l, g = Math.min(this.tb, this.th) * .16;
    c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.moveTo(b[0] - g * (ex + ey), b[1] - g * (ey - ex)); c.lineTo(...b); c.lineTo(b[0] - g * (ex - ey), b[1] - g * (ey + ex));
    for (const [f, d] of [["rgba(0,0,0,.6)", 9], ["#ffe14d", 5]]) { c.strokeStyle = f; c.lineWidth = d; c.stroke(); }
  }
  // --------------------------------------------------------------------- Zeiger
  _ort(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  _runter(e) {
    if (!this.spiel || (e.pointerType === "mouse" && e.button) || this.finger !== undefined) return;
    e.preventDefault();
    const [x, y] = this._ort(e);
    if (e.altKey) { this.pruefe(x, y); return; }
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* künstliche Ereignisse */ }
    this.finger = e.pointerId; this.start = [x, y];
    clearTimeout(this._lang); this._lang = setTimeout(() => this.pruefe(x, y), 550);
    if (this.loest) { this.halteAn(); return; }
    this.ohneHinweis();
    const p = this.platzBei(x, y);
    if (p !== null && !this.spiel.fertig) { this.zug = { menge: this.spiel.gruppe(p), x0: x, y0: y, x, y }; this.male(); }
  }
  _bewegt(e) {
    if (e.pointerId !== this.finger) return;
    const [x, y] = this._ort(e);
    if (Math.hypot(x - this.start[0], y - this.start[1]) > 7) clearTimeout(this._lang);
    if (this.zug) { this.zug.x = x; this.zug.y = y; this.male(); }
  }
  _hoch(e, gilt) {
    if (e.pointerId !== this.finger) return;
    this.finger = undefined; clearTimeout(this._lang);
    const z = this.zug;
    if (!z) return;
    const weg = gilt ? this._weg() : [0, 0]; this.zug = null;
    this.ausfuehren(z.menge, ...weg, z.x - z.x0, z.y - z.y0);
  }
  ausfuehren(menge, dx, dy, sx = 0, sy = 0) {
    const s = this.spiel, vor = new Map(), groesse = new Map();
    s.feld.forEach((t, i) => { const [x, y] = this.ort(i), [vx, vy] = this.versatz.get(t) || [0, 0], h = menge.has(i); vor.set(t, [x + vx + (h ? sx : 0), y + vy + (h ? sy : 0)]); });
    for (const g of s.gruppen()) for (const i of g) groesse.set(s.feld[i], g.size);
    const getan = s.ziehe(menge, dx, dy);
    s.feld.forEach((t, i) => { const [x, y] = this.ort(i), [u, v] = vor.get(t); if (Math.abs(u - x) + Math.abs(v - y) > .6) this.versatz.set(t, [u - x, v - y]); });
    for (const g of s.gruppen()) { const l = [...g].map(i => s.feld[i]); if (g.size > Math.max(...l.map(t => groesse.get(t)))) l.forEach(t => this.glanz.set(t, 1)); }
    this.male();
    if (getan) { this.geprueft.clear(); this.melde.zug(); if (s.fertig) { this.halteAn(); this.melde.geloest(); } }
  }
  // ----------------------------------------------------- Prüfen, Tipp und Lösung
  pruefe(x, y) {
    if (this.pruefen === "aus" || !this.spiel) return;
    const p = this.platzBei(x, y); this.geprueft = new Set(p === null ? this.spiel.feld : [this.spiel.feld[p]]);
    clearTimeout(this._pruef); this._pruef = setTimeout(() => { this.geprueft.clear(); this.male(); }, 2500); this.male();
  }
  zeigeTipp() {
    this.halteAn(); this.hinweis = this.spiel.tipp();
    if (this.hinweis) { this.spiel.hilfe = true; clearTimeout(this._hin); this._hin = setTimeout(() => this.ohneHinweis(), 5000); }
    this.male();
  }
  ohneHinweis() { this.hinweis = null; this.male(); }
  loeseVor(ms = 700) {
    if (this.spiel.fertig) return;
    this.zug = null; this.ohneHinweis(); this.spiel.hilfe = this.loest = true; this.traege = 130;
    const schritt = () => { const t = this.loest && this.spiel.tipp(); if (t) this.ausfuehren(...t); };
    this._takt = setInterval(schritt, ms); schritt();
  }
  halteAn() { this.traege = 75; if (this.loest) { this.loest = false; clearInterval(this._takt); this.melde.loesenEnde(); } }
}
