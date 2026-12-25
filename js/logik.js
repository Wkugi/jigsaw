// Spiellogik beider Spiele, ohne Oberfläche. Entspricht geometrie.py, spiel.py und tauschspiel.py.

export class Zufall {                      // kleiner Generator mit Startwert
  constructor(startwert = (Math.random() * 2 ** 32) >>> 0) { this.s = startwert >>> 0; }
  zahl() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  bereich(a, b) { return a + (b - a) * this.zahl(); }
  ganz(a, b) { return a + Math.floor(this.zahl() * (b - a + 1)); }
  wahl(l) { return l[Math.floor(this.zahl() * l.length)]; }
  mische(l) {
    for (let i = l.length - 1; i > 0; i--) { const j = this.ganz(0, i); [l[i], l[j]] = [l[j], l[i]]; }
    return l;
  }
  probe(l, n) { return this.mische([...l]).slice(0, n); }
  gauss(m, s) { return m + s * Math.sqrt(-2 * Math.log(1 - this.zahl())) * Math.cos(2 * Math.PI * this.zahl()); }
}

const mod4 = n => ((n % 4) + 4) % 4;
const divmod = (n, d) => [Math.floor(n / d), n % d];
const klemme = (x, a, b) => Math.min(Math.max(x, a), b);

// ------------------------------------------------------------------ Schnittmuster
export function raster(anzahl, breite, hoehe) {
  let bestes = null;
  for (let sp = 2; sp <= anzahl; sp++) {
    const z0 = Math.floor(anzahl / sp);
    for (const ze of [Math.max(2, z0), Math.max(2, z0 + 1)]) {
      const v = (breite / sp) / (hoehe / ze);
      const wert = Math.max(v, 1 / v) - 1 + 2 * Math.abs(sp * ze - anzahl) / anzahl;
      if (!bestes || wert < bestes[0]) bestes = [wert, sp, ze];
    }
  }
  return [bestes[1], bestes[2]];
}

export class Schnitt {
  constructor(spalten, zeilen, breite, hoehe, startwert) {
    Object.assign(this, { spalten, zeilen, breite, hoehe });
    this.tb = breite / spalten; this.th = hoehe / zeilen;
    this.zelle = Math.min(this.tb, this.th);
    const z = new Zufall(startwert);
    this.waagrecht = []; this.senkrecht = [];
    for (let i = 0; i <= zeilen; i++) this.waagrecht.push(this._linie(z, i, true));
    for (let i = 0; i <= spalten; i++) this.senkrecht.push(this._linie(z, i, false));
  }
  _linie(z, nr, waagrecht) {
    const anzahl = waagrecht ? this.spalten : this.zeilen, letzte = waagrecht ? this.zeilen : this.spalten;
    const laenge = waagrecht ? this.tb : this.th, quer = nr * (waagrecht ? this.th : this.tb);
    const r = () => z.bereich(-0.035, 0.035), kanten = [];
    let e = r(), seite = 1;
    for (let k = 0; k < anzahl; k++) {
      let p;
      if (nr === 0 || nr === letzte) p = [[0, 0], [1, 0]];
      else {
        const neu = z.zahl() < 0.5 ? -1 : 1, a = neu === seite ? -e : e;
        seite = neu;
        const b = r(), c = r(), d = r(), t = z.bereich(0.085, 0.108);
        e = r();
        p = [[0, 0], [0.2, a], [0.5 + b + d, -t + c], [0.5 - t + b, t + c],
          [0.5 - 2 * t + b - d, 3 * t + c], [0.5 + 2 * t + b - d, 3 * t + c], [0.5 + t + b, t + c],
          [0.5 + b + d, -t + c], [0.8, e], [1, 0]].map(([x, y]) => [x, y * seite]);
      }
      kanten.push(p.map(([x, y]) => {
        const l = (k + x) * laenge, q = quer + y * this.zelle;
        return waagrecht ? [l, q] : [q, l];
      }));
    }
    return kanten;
  }
  umriss(nr) {
    const [z, s] = divmod(nr, this.spalten);
    return [this.waagrecht[z][s], this.senkrecht[s + 1][z],
      [...this.waagrecht[z + 1][s]].reverse(), [...this.senkrecht[s][z]].reverse()];
  }
  mitte(nr) { const [z, s] = divmod(nr, this.spalten); return [(s + 0.5) * this.tb, (z + 0.5) * this.th]; }
}

// ------------------------------------------------------------------------ Puzzle
export const ABLAGEN = 4;

export function drehe(x, y, viertel) {
  for (let i = mod4(viertel); i > 0; i--) [x, y] = [-y, x];
  return [x, y];
}

export class Spiel {
  constructor(spalten, zeilen, breite, hoehe, startwert, drehen = false) {
    this.schnitt = new Schnitt(spalten, zeilen, breite, hoehe, startwert);
    Object.assign(this, { startwert, drehen, sekunden: 0, automatik: false, anzahl: spalten * zeilen, format: 1.7 });
    this.gruppen = new Map(); this.gruppeVon = [];
    for (let i = 0; i < this.anzahl; i++) { this._neu([i], 0, 0, 0, 0); }
    this.schritt = 1.5 * Math.max(this.schnitt.tb, this.schnitt.th);
    this.z = new Zufall();
  }
  _neu(teile, x, y, drehung, ablage) {
    const g = { nr: teile.reduce((a, b) => Math.min(a, b)), teile: new Set(teile), x, y, drehung, ablage };
    this.gruppen.set(g.nr, g);
    for (const t of teile) this.gruppeVon[t] = g.nr;
    return g;
  }
  gruppe(teil) { return this.gruppen.get(this.gruppeVon[teil]); }
  get fertig() { return this.gruppen.size === 1; }
  get verbunden() { return (this.anzahl - this.gruppen.size) / (this.anzahl - 1); }
  nachbarn(t) {
    const sp = this.schnitt.spalten, [z, s] = divmod(t, sp), l = [];
    if (s) l.push(t - 1);
    if (s < sp - 1) l.push(t + 1);
    if (z) l.push(t - sp);
    if (z < this.schnitt.zeilen - 1) l.push(t + sp);
    return l;
  }
  istRand(t) {
    const [z, s] = divmod(t, this.schnitt.spalten);
    return z === 0 || s === 0 || z === this.schnitt.zeilen - 1 || s === this.schnitt.spalten - 1;
  }
  hatRand(g) { for (const t of g.teile) if (this.istRand(t)) return true; return false; }
  ausdehnung(g) {
    let s0 = 1e9, s1 = -1, z0 = 1e9, z1 = -1;
    for (const t of g.teile) {
      const [z, s] = divmod(t, this.schnitt.spalten);
      s0 = Math.min(s0, s); s1 = Math.max(s1, s); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    return [s0 * this.schnitt.tb, z0 * this.schnitt.th, (s1 + 1) * this.schnitt.tb, (z1 + 1) * this.schnitt.th];
  }
  kasten(g) {
    const [x0, y0, x1, y1] = this.ausdehnung(g), [ax, ay] = drehe(x0, y0, g.drehung), [bx, by] = drehe(x1, y1, g.drehung);
    return [Math.min(ax, bx) + g.x, Math.min(ay, by) + g.y, Math.max(ax, bx) + g.x, Math.max(ay, by) + g.y];
  }
  zentrum(g) { const [a, b, c, d] = this.kasten(g); return [(a + c) / 2, (b + d) / 2]; }
  tisch() {
    const b = this.schnitt.breite, h = this.schnitt.hoehe, s = this.schritt;
    const th = Math.max(Math.sqrt(((b + s) * (h + s) + this.anzahl * s * s) * 1.3 / this.format), h + 3 * s);
    const tb = Math.max(th * this.format, b + 3 * s);
    return [b / 2 - tb / 2, h / 2 - th / 2, b / 2 + tb / 2, h / 2 + th / 2];
  }
  rahmen() { return [0, 0, this.schnitt.breite, this.schnitt.hoehe]; }
  setzeZentrum(g, x, y) { const [zx, zy] = this.zentrum(g); g.x += x - zx; g.y += y - zy; }
  halteAmTisch(g) {
    const [x0, y0, x1, y1] = this.tisch(), [zx, zy] = this.zentrum(g);
    this.setzeZentrum(g, klemme(zx, x0, x1), klemme(zy, y0, y1));
  }
  dreheGruppe(g, um) {
    const [px, py] = um || this.zentrum(g), [dx, dy] = drehe(g.x - px, g.y - py, 1);
    g.x = px + dx; g.y = py + dy; g.drehung = mod4(g.drehung + 1);
  }
  verbinde(g, toleranz, amRahmen = false, erlaubt = () => true) {
    const weg = [];
    const passend = () => {
      for (const t of g.teile) for (const n of this.nachbarn(t)) {
        const h = this.gruppe(n);
        if (h !== g && !h.ablage && h.drehung === g.drehung && erlaubt(h) && Math.hypot(h.x - g.x, h.y - g.y) <= toleranz) return h;
      }
      return null;
    };
    for (let h; (h = passend());) {
      g.x = h.x; g.y = h.y;                 // die liegende Gruppe bestimmt die Lage
      const [gross, klein] = g.teile.size >= h.teile.size ? [g, h] : [h, g];
      for (const t of klein.teile) { gross.teile.add(t); this.gruppeVon[t] = gross.nr; }
      this.gruppen.delete(klein.nr);
      weg.push(klein.nr);
      g = gross;
    }
    if (amRahmen && g.drehung === 0 && Math.hypot(g.x, g.y) > 0 && Math.hypot(g.x, g.y) <= toleranz) {
      g.x = g.y = 0;
      const [g2, mehr] = this.verbinde(g, toleranz / 20, false, erlaubt);
      g = g2; weg.push(...mehr);
    }
    return [g, weg];
  }
  loese(teil) {
    const alt = this.gruppe(teil);
    this.gruppen.delete(alt.nr);
    const offen = new Set(alt.teile); offen.delete(teil);
    const neue = [this._neu([teil], alt.x, alt.y, alt.drehung, alt.ablage)];
    while (offen.size) {
      const erstes = offen.values().next().value, stueck = [erstes], rand = [erstes];
      offen.delete(erstes);
      while (rand.length) for (const n of this.nachbarn(rand.pop())) if (offen.delete(n)) { stueck.push(n); rand.push(n); }
      neue.push(this._neu(stueck, alt.x, alt.y, alt.drehung, alt.ablage));
    }
    return neue;
  }
  tipp(erlaubt = () => true) {
    let bestes = null;
    for (let t = 0; t < this.anzahl; t++) {
      const g = this.gruppe(t);
      if (g.ablage || !erlaubt(g)) continue;
      for (const n of this.nachbarn(t)) {
        const h = this.gruppe(n);
        if (n < t || h === g || h.ablage || !erlaubt(h)) continue;
        const wert = Math.max(g.teile.size, h.teile.size) + this.z.zahl();
        if (!bestes || wert > bestes[0]) bestes = [wert, t, n];
      }
    }
    return bestes && bestes.slice(1);
  }
  freiePlaetze(anzahl, mx, my, belegt) {
    const s = this.schritt, voll = new Set(), f = this.format;
    for (const [x0, y0, x1, y1] of belegt)
      for (let i = Math.floor((x0 - mx) / s + 0.5); i <= Math.floor((x1 - mx) / s + 0.5); i++)
        for (let j = Math.floor((y0 - my) / s + 0.5); j <= Math.floor((y1 - my) / s + 0.5); j++) voll.add(i + "," + j);
    const k = Math.ceil(Math.sqrt((anzahl + voll.size) * Math.max(1, 1 / f))) + 1, ki = Math.ceil(k * f), l = [];
    for (let i = -ki; i <= ki; i++) for (let j = -k; j <= k; j++)
      if (!voll.has(i + "," + j)) l.push([Math.max(Math.abs(i) / f, Math.abs(j)), i, j]);
    l.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    return l.slice(0, anzahl).map(([, i, j]) => [mx + i * s, my + j * s]);
  }
  verteile(gruppen, mitte, belegt) {
    const [mx, my] = mitte || [this.schnitt.breite / 2, this.schnitt.hoehe / 2];
    const l = this.z.mische([...gruppen]), p = this.freiePlaetze(l.length, mx, my, belegt), luft = this.schritt * 0.06;
    l.forEach((g, i) => {
      this.setzeZentrum(g, p[i][0] + this.z.bereich(-luft, luft), p[i][1] + this.z.bereich(-luft, luft));
      this.halteAmTisch(g);
    });
  }
  mische() {
    if (this.drehen) for (const g of this.gruppen.values()) g.drehung = this.z.ganz(0, 3);
    this.verteile(this.gruppen.values(), null, [this.rahmen()]);
  }
  raeumeAuf(erlaubt = () => true) {
    const auf = [...this.gruppen.values()].filter(g => !g.ablage && erlaubt(g));
    this.verteile(auf.filter(g => g.teile.size === 1), null,
      [...auf.filter(g => g.teile.size > 1).map(g => this.kasten(g)), this.rahmen()]);
  }
  ausAblage(nr, mitte) {
    const alle = [...this.gruppen.values()], heraus = alle.filter(g => g.ablage === nr);
    const belegt = alle.filter(g => !g.ablage).map(g => this.kasten(g));
    for (const g of heraus) {
      g.ablage = 0;
      if (g.teile.size > 1) { this.setzeZentrum(g, ...mitte); this.halteAmTisch(g); belegt.push(this.kasten(g)); }
    }
    this.verteile(heraus.filter(g => g.teile.size === 1), mitte, belegt);
    return heraus;
  }
  alsObjekt() {
    const s = this.schnitt, r = x => Math.round(x * 100) / 100;
    return { version: 1, spalten: s.spalten, zeilen: s.zeilen, breite: s.breite, hoehe: s.hoehe, startwert: this.startwert,
      drehen: this.drehen, sekunden: this.sekunden, automatik: this.automatik, format: this.format,
      gruppen: [...this.gruppen.values()].map(g => ({ teile: [...g.teile].sort((a, b) => a - b), x: r(g.x), y: r(g.y), drehung: g.drehung, ablage: g.ablage })) };
  }
  static ausObjekt(d) {
    if (d.version !== 1) throw new Error("unbekannte Version");
    const s = new Spiel(d.spalten, d.zeilen, d.breite, d.hoehe, d.startwert, d.drehen);
    Object.assign(s, { sekunden: d.sekunden || 0, automatik: !!d.automatik, format: d.format || 1.7 });
    const alle = d.gruppen.flatMap(g => g.teile).sort((a, b) => a - b);
    if (alle.length !== s.anzahl || alle.some((t, i) => t !== i)) throw new Error("Spielstand unvollständig");
    s.gruppen.clear();
    for (const g of d.gruppen) s._neu(g.teile, g.x, g.y, mod4(g.drehung), g.ablage);
    return s;
  }
}

// ------------------------------------------------------------------- Bildertausch
export class Tauschspiel {
  constructor(spalten, zeilen, z = new Zufall()) {
    Object.assign(this, { spalten, zeilen, anzahl: spalten * zeilen, z });
    this.mische();
  }
  mische() {
    let bestes = null;
    for (let i = 0; i < 300; i++) {
      this.feld = this.z.mische([...Array(this.anzahl).keys()]);
      const wert = this.anzahl - this.gruppen().length + this.feld.filter((t, p) => t === p).length;
      if (!bestes || wert < bestes[0]) bestes = [wert, this.feld];
      if (!wert) break;
    }
    this.feld = bestes[1]; this.zuege = 0; this.hilfe = false;
  }
  get fertig() { return this.feld.every((t, p) => t === p); }
  verbunden(platz, dx, dy) {
    const sp = this.spalten, [z, s] = divmod(platz, sp), s2 = s + dx, z2 = z + dy;
    if (s2 < 0 || s2 >= sp || z2 < 0 || z2 >= this.zeilen) return false;
    const [az, as] = divmod(this.feld[platz], sp), [bz, bs] = divmod(this.feld[z2 * sp + s2], sp);
    return bz - az === dy && bs - as === dx;
  }
  gruppe(platz) {
    const m = new Set([platz]), offen = [platz];
    while (offen.length) {
      const p = offen.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = p + dy * this.spalten + dx;
        if (this.verbunden(p, dx, dy) && !m.has(q)) { m.add(q); offen.push(q); }
      }
    }
    return m;
  }
  gruppen() {
    const da = new Set(), l = [];
    for (let i = 0; i < this.anzahl; i++) if (!da.has(i)) { const g = this.gruppe(i); g.forEach(p => da.add(p)); l.push(g); }
    return l;
  }
  begrenze(menge, dx, dy) {
    const zs = [...menge].map(p => divmod(p, this.spalten)), s = zs.map(a => a[1]), z = zs.map(a => a[0]);
    return [klemme(dx, -Math.min(...s), this.spalten - 1 - Math.max(...s)), klemme(dy, -Math.min(...z), this.zeilen - 1 - Math.max(...z))];
  }
  ziehe(menge, dx, dy) {
    const [bx, by] = this.begrenze(menge, dx, dy);
    if (bx !== dx || by !== dy) throw new Error("Zug führt vom Brett");
    if (!dx && !dy) return false;
    const d = dy * this.spalten + dx, ziel = new Set([...menge].map(p => p + d)), neu = [...this.feld];
    for (const p of menge) neu[p + d] = this.feld[p];
    for (const p of ziel) if (!menge.has(p)) {
      let q = p - d;
      while (ziel.has(q)) q -= d;
      neu[q] = this.feld[p];
    }
    this.feld = neu; this.zuege++;
    return true;
  }
  tipp() {                                 // [Gruppe, dx, dy] an den endgültigen Platz
    let bestes = null;
    for (const g of this.gruppen()) {
      const p = Math.min(...g), [z, s] = divmod(p, this.spalten), [zz, zs] = divmod(this.feld[p], this.spalten);
      const wert = g.size * 1000 - Math.abs(zz - z) - Math.abs(zs - s);
      if ((z !== zz || s !== zs) && (!bestes || wert > bestes[0])) bestes = [wert, g, zs - s, zz - z];
    }
    return bestes && bestes.slice(1);
  }
}
