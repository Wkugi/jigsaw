// Aufruf: node --test web/tests/logik.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { Schnitt, Spiel, Tauschspiel, Zufall, raster } from "../js/logik.js";
import { Baumeister } from "../js/baumeister.js";

const innen = ([x, y], poly) => {
  let d = false;
  poly.forEach(([x1, y1], i) => { const [x2, y2] = poly[(i + 1) % poly.length]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) d = !d; });
  return d;
};
const polygon = (s, nr) => s.umriss(nr).flatMap(k => {
  if (k.length === 2) return [k[0]];
  const l = [];
  for (const i of [0, 3, 6]) for (let j = 0; j < 14; j++) { const t = j / 14, u = 1 - t; l.push([0, 1].map(c => u ** 3 * k[i][c] + 3 * u * u * t * k[i + 1][c] + 3 * u * t * t * k[i + 2][c] + t ** 3 * k[i + 3][c])); }
  return l;
});

test("Teile decken das Bild genau einmal", () => {
  for (let w = 0; w < 5; w++) {
    const s = new Schnitt(6, 5, 600, 450, w), p = [...Array(30).keys()].map(i => polygon(s, i)), z = new Zufall(w);
    for (let i = 0; i < 2000; i++) { const q = [z.bereich(0, 600), z.bereich(0, 450)]; assert.equal(p.filter(a => innen(q, a)).length, 1); }
  }
});

test("Mischen lässt den Rahmen frei und nichts überlappen", () => {
  for (const format of [1.7, 0.6]) for (const n of [12, 48, 100, 300, 500]) for (const [b, h] of [[1600, 1067], [1067, 1600]]) {
    const s = new Spiel(...raster(n, b, h), b, h, 1, true); s.format = format; s.mische();
    const [x0, y0, x1, y1] = s.tisch(), m = [...s.gruppen.values()].map(g => s.zentrum(g));
    for (const [x, y] of m) { assert(x >= x0 && x <= x1 && y >= y0 && y <= y1); assert(!(x > 0 && x < b && y > 0 && y < h)); }
    m.forEach(([x, y], i) => m.slice(0, i).forEach(([u, v]) => assert(Math.max(Math.abs(x - u), Math.abs(y - v)) > s.schritt * 0.8, `${n} ${format}`)));
  }
});

test("Tipps lösen das Puzzle, Speichern erhält den Stand", () => {
  let s = new Spiel(8, 6, 800, 600, 3, true); s.mische();
  for (let i = 0; !s.fertig; i++) {
    const [a, b] = s.tipp(), g = s.gruppe(a), h = s.gruppe(b);
    while (g.drehung !== h.drehung) s.dreheGruppe(g);
    g.x = h.x + 5; g.y = h.y - 5;
    const n = s.gruppen.size; s.verbinde(g, 15); assert(s.gruppen.size < n);
    if (i % 7 === 0) s = Spiel.ausObjekt(JSON.parse(JSON.stringify(s.alsObjekt())));
  }
  const neue = s.loese(9); assert.equal(neue.length, 2); assert.equal(s.gruppen.size, 2);
  s.verbinde(s.gruppe(9), 10); assert(s.fertig);
  const d = s.alsObjekt(); d.gruppen[0].teile.pop(); assert.throws(() => Spiel.ausObjekt(d));
});

test("Baumeister baut alles fertig, auch aus Zwischenständen", () => {
  for (const [n, drehen] of [[12, true], [24, false], [100, true], [300, false], [500, true]]) for (let w = 0; w < 3; w++) {
    const s = new Spiel(...raster(n, 1600, 1067), 1600, 1067, w, drehen); s.mische();
    let zuege = 0, dauer = 0;
    for (let runde = 0; !s.fertig; runde++) {
      const b = new Baumeister(s, [...Array(s.anzahl).keys()].map(t => [t % 7 * 30, t % 40 * 6, 90]), [...Array(s.anzahl).keys()].map(t => 1 + t % 5), new Zufall(w));
      let hand = null, hier = 0;
      for (const [art, g, a, t] of b.schritte()) {
        if (art === "pause") dauer += g;
        else if (art === "nimm") { assert.equal(hand, null); hand = g; assert.equal(s.gruppen.get(g.nr), g); }
        else if (art === "dreh") for (let i = 0; i < (a + 4) % 4; i++) s.dreheGruppe(g);
        else if (art === "zieh") { s.setzeZentrum(g, ...a); dauer += t; }
        else { assert.equal(g, hand); s.verbinde(g, 0.17 * s.schnitt.zelle); hand = null; zuege++; hier++; if (runde < 2 && hier > 30) break; }
        assert(zuege < 5 * n + 60);
      }
      if (runde < 2 && !s.fertig) { const g = [...s.gruppen.values()].sort((a, b) => b.teile.size - a.teile.size)[0]; g.x += 200; if (drehen) s.dreheGruppe(g); }
    }
    if (!w) console.log(n, "Teile", (dauer / n).toFixed(2), "s je Teil");
  }
});

test("Bildertausch: Züge verlieren nichts, Tipps lösen immer", () => {
  for (const [sp, ze] of [[2, 2], [3, 4], [4, 5], [5, 6], [8, 10]]) for (let w = 0; w < 20; w++) {
    const z = new Zufall(w), t = new Tauschspiel(sp, ze, z);
    assert(!t.fertig);
    for (let i = 0; i < 30; i++) {
      const g = t.gruppe(z.ganz(0, t.anzahl - 1)), [dx, dy] = t.begrenze(g, z.ganz(-sp, sp), z.ganz(-ze, ze)), vor = t.feld;
      t.ziehe(g, dx, dy);
      assert.deepEqual([...t.feld].sort((a, b) => a - b), [...Array(t.anzahl).keys()]);
      for (const p of g) assert.equal(t.feld[p + dy * sp + dx], vor[p]);
    }
    t.mische();
    for (let h; (h = t.tipp());) t.ziehe(...h);
    assert(t.fertig && t.zuege < t.anzahl);
  }
});
