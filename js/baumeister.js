// Plant das automatische Bauen wie ein Mensch; Übertragung von baumeister.py.
// Handgriffe: ["pause", s] ["nimm", g] ["dreh", g, viertel] ["zieh", g, [x, y], s, bogen] ["leg", g]
import { Zufall } from "./logik.js";

const min = (l, f) => l.reduce((a, b) => (f(b) < f(a) ? b : a));

export class Baumeister {
  constructor(spiel, farben, detail, z = new Zufall()) {
    Object.assign(this, { s: spiel, farben, detail, z, sch: spiel.schnitt, zelle: spiel.schnitt.zelle, baue: [] });
    this.gesetzt = new Set(); this.vergeben = new Set();
  }
  amPlatz(g) { return g.drehung === 0 && Math.hypot(g.x, g.y) < 0.1 * this.zelle && this.gesetzt.has(g.nr); }
  ziel(g, lage) { const [a, b, c, d] = this.s.ausdehnung(g); return [(a + c) / 2 + lage[0], (b + d) / 2 + lage[1]]; }
  abstand(a, b) { const p = this.farben[a], q = this.farben[b]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
  denk(m) { return ["pause", Math.min(m * 4, m * Math.exp(this.z.gauss(-0.15, 0.55)))]; }
  zug(g, ziel, bogen = this.z.gauss(0, 0.09)) {
    const [x, y] = this.s.zentrum(g), weg = Math.hypot(ziel[0] - x, ziel[1] - y) / this.zelle;
    const dauer = (0.16 + 0.2 * Math.log2(1 + weg)) * this.z.bereich(0.85, 1.25) * (1 + Math.min(0.8, g.teile.size / 60));
    return ["zieh", g, ziel, dauer, bogen];
  }
  nahe(p, von, bis) {
    const w = this.z.bereich(0, 2 * Math.PI), r = this.z.bereich(von, bis) * this.zelle;
    return [p[0] + r * Math.cos(w), p[1] + r * Math.sin(w)];
  }
  *setze(g, lage, denkzeit) {
    const z = this.z, teil = g.teile.values().next().value;
    yield this.denk(denkzeit);
    yield ["nimm", g];
    const ziel = this.ziel(g, lage);
    let viertel = [0, -1, 2, 1][g.drehung];
    if (viertel) {
      if (z.zahl() < 0.45) {
        const a = this.s.zentrum(g), b = this.nahe(ziel, 0.7, 1.4), t = z.bereich(0.5, 1);
        yield this.zug(g, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        yield this.denk(0.12);
      }
      if (viertel === 2) { yield ["dreh", g, 1]; yield this.denk(0.12); viertel = 1; }
      yield ["dreh", g, viertel];
    }
    if (z.zahl() < 0.75) {
      yield this.zug(g, this.nahe(ziel, 0.22, 0.5));
      yield this.denk(0.13);
      yield this.zug(g, this.nahe(ziel, 0, 0.05), 0);
    } else yield this.zug(g, this.nahe(ziel, 0, 0.05));
    yield ["leg", g];
    return this.s.gruppe(teil);
  }
  *fehlgriff(teil, lage) {
    const z = this.z, rand = this.s.istRand(teil);
    const lose = [...this.s.gruppen.values()].filter(g => g.teile.size === 1 && g.nr !== teil && !this.vergeben.has(g.nr) && this.s.istRand(g.nr) === rand);
    if (lose.length < 4) return;
    const g = min(z.probe(lose, 14), h => this.abstand(h.nr, teil)), zurueck = this.nahe(this.s.zentrum(g), 0, 0.12);
    const [mx, my] = this.sch.mitte(teil), stelle = [mx + lage[0], my + lage[1]];
    yield this.denk(0.7);
    yield ["nimm", g];
    yield this.zug(g, this.nahe(stelle, 0.2, 0.45));
    yield this.denk(0.3);
    if (this.s.drehen && z.zahl() < 0.6) { yield ["dreh", g, 1]; yield this.denk(0.25); }
    yield this.zug(g, this.nahe(stelle, 0.08, 0.2), 0);
    yield this.denk(0.45);
    yield this.zug(g, zurueck);
    yield ["leg", g];
  }
  offen() {
    const verplant = new Set(this.baue.flatMap(b => [...b.teile])), l = new Set();
    for (let t = 0; t < this.s.anzahl; t++) if (!verplant.has(t) && !this.amPlatz(this.s.gruppe(t))) l.add(t);
    return l;
  }
  bereichAb(start, erlaubt, groesse, farbig) {
    const teile = new Set([start]), rand = new Set(this.s.nachbarn(start).filter(n => erlaubt.has(n)));
    while (rand.size && teile.size < groesse) {
      const t = min([...rand].map(t => {
        const nb = this.s.nachbarn(t).filter(n => teile.has(n));
        const farbe = farbig ? Math.min(...nb.map(n => this.abstand(t, n))) : 0;
        return [farbe / 60 - 0.55 * nb.length + this.z.zahl() * 0.5, t];
      }), a => a[0])[1];
      rand.delete(t); teile.add(t);
      for (const n of this.s.nachbarn(t)) if (erlaubt.has(n) && !teile.has(n)) rand.add(n);
    }
    return teile;
  }
  bauplatz(teile) {
    const { spalten, zeilen, tb, th } = this.sch, fest = new Set();
    for (const g of this.s.gruppen.values()) if (this.amPlatz(g)) g.teile.forEach(t => fest.add(t));
    const belegt = [[fest, 0, 0], ...this.baue.map(b => [b.teile, ...b.lage])];
    const zellen = [...teile].map(t => [Math.floor(t / spalten), t % spalten]);
    const frei = (x, y) => belegt.every(([menge, ox, oy]) => {
      if (Math.hypot(x - ox, y - oy) < 0.7 * this.zelle) return false;
      const ex = (x - ox) / tb, ey = (y - oy) / th;
      return zellen.every(([z, c]) => {
        for (const c2 of [Math.floor(c + ex + 0.12), Math.ceil(c + ex - 0.12)]) for (const z2 of [Math.floor(z + ey + 0.12), Math.ceil(z + ey - 0.12)])
          if (c2 >= 0 && c2 < spalten && menge.has(z2 * spalten + c2)) return false;
        return true;
      });
    });
    for (let v = 0; v < 60; v++) {
      const r = this.z.bereich(0.9, 1.6 + v / 15) * this.zelle, w = this.z.bereich(0, 2 * Math.PI), x = r * Math.cos(w), y = r * Math.sin(w);
      if (zellen.every(([z, c]) => c + x / tb >= -0.25 && c + x / tb <= spalten - 0.75 && z + y / th >= -0.25 && z + y / th <= zeilen - 0.75) && frei(x, y)) return [x, y];
    }
    return null;
  }
  neuerBau() {
    const offen = this.offen(), z = this.z, n = this.s.anzahl;
    if (!offen.size) return null;
    const rand = new Set([...offen].filter(t => this.s.istRand(t)));
    let teile, lage;
    if (rand.size) {
      const { spalten: sp, zeilen: ze } = this.sch, ecken = [0, sp - 1, n - sp, n - 1].filter(t => rand.has(t));
      teile = this.bereichAb(z.wahl(ecken.length ? ecken : [...rand]), rand, z.ganz(3, Math.max(4, Math.floor((2 * (sp + ze) - 4) / 7))), false);
      lage = this.gesetzt.size && z.zahl() < 0.7 ? this.bauplatz(teile) : null;
    } else {
      const start = min(z.probe(offen, 40).map(t => [-this.detail[t] * z.bereich(0.7, 1.3), t]), a => a[0])[1];
      teile = this.bereichAb(start, offen, Math.max(3, Math.round(Math.min(22, Math.max(4, n / 14)) * z.bereich(0.5, 1.35))), true);
      lage = teile.size > 2 && offen.size > 0.12 * n ? this.bauplatz(teile) : null;
      if (!lage) {
        const anlegbar = [...offen].filter(t => this.s.nachbarn(t).some(m => this.amPlatz(this.s.gruppe(m))));
        if (anlegbar.length) teile = this.bereichAb(min(z.probe(anlegbar, 12), t => -this.detail[t]), offen, z.ganz(3, 8), true);
      }
    }
    return { teile, lage: lage || [0, 0], baugruppe: !!lage, letztes: null };
  }
  naechstes(bau, fehlend) {
    let bestes = null;
    for (const t of fehlend) {
      const nb = this.s.nachbarn(t);
      const k = nb.filter(n => bau.baugruppe ? bau.teile.has(n) && !fehlend.has(n) : this.amPlatz(this.s.gruppe(n))).length;
      const wert = (k > 0) * 5 + k * 0.7 + nb.includes(bau.letztes) * 0.8 + this.z.zahl() * 1.3;
      if (!bestes || wert > bestes[0]) bestes = [wert, t, k > 0];
    }
    return bestes.slice(1);
  }
  *schritte() {
    const s = this.s, z = this.z;
    for (const g of s.gruppen.values()) if (g.teile.size > 1 && g.drehung === 0 && Math.hypot(g.x, g.y) < 0.1 * this.zelle) this.gesetzt.add(g.nr);
    const andere = [...s.gruppen.values()].filter(g => g.teile.size > 1 && !this.gesetzt.has(g.nr)).sort((a, b) => b.teile.size - a.teile.size);
    for (const { nr } of andere) if (s.gruppen.has(nr)) this.gesetzt.add((yield* this.setze(s.gruppen.get(nr), [0, 0], 0.8)).nr);
    const hoechstens = s.anzahl < 40 ? 1 : s.anzahl < 250 ? 2 : 3;
    let aktuell = null;
    while (!s.fertig) {
      if (!aktuell || (this.baue.length > 1 && z.zahl() < 0.06)) aktuell = this.baue.length ? z.wahl(this.baue) : null;
      if (!aktuell || (this.baue.length < hoechstens && z.zahl() < 0.05)) {
        const neu = this.neuerBau();
        if (neu) { this.baue.push(neu); neu.teile.forEach(t => this.vergeben.add(t)); aktuell = neu; yield this.denk(1.1); }
      }
      if (!aktuell) {                        // Reste genau zusammenschieben
        for (const g of [...s.gruppen.values()].sort((a, b) => a.teile.size - b.teile.size).slice(0, -1)) if (s.gruppen.has(g.nr)) yield* this.setze(g, [0, 0], 0.3);
        this.gesetzt = new Set(s.gruppen.keys());
        continue;
      }
      const bau = aktuell, kern = bau.baugruppe && bau.letztes !== null ? s.gruppe(bau.letztes) : null;
      const fehlend = new Set([...bau.teile].filter(t => bau.baugruppe ? !kern || !kern.teile.has(t) : !this.amPlatz(s.gruppe(t))));
      if (!fehlend.size) {
        this.baue.splice(this.baue.indexOf(bau), 1);
        if (bau.baugruppe) { yield this.denk(0.9); this.gesetzt.add((yield* this.setze(s.gruppe(bau.letztes), [0, 0], 0.5)).nr); }
        aktuell = null;
        continue;
      }
      const [teil, anschluss] = this.naechstes(bau, fehlend);
      let rest = 0;
      for (const g of s.gruppen.values()) rest += g.teile.size === 1;
      const eifer = 0.45 + 0.55 * Math.min(1, rest / Math.max(12, 0.3 * s.anzahl));
      if (anschluss && z.zahl() < 0.09 * eifer) yield* this.fehlgriff(teil, bau.lage);
      if (z.zahl() < 0.035) yield ["pause", z.bereich(1.2, 2.6)];
      const g = yield* this.setze(s.gruppe(teil), bau.lage, 0.75 * eifer);
      bau.letztes = teil;
      if (!bau.baugruppe) this.gesetzt.add(g.nr);
    }
  }
}
