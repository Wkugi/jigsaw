// Zufällige bunte Muster auf einer Zeichenfläche; Übertragung von muster.py.
import { Zufall } from "./logik.js";

const PALETTEN = ["ff595e ffca3a 8ac926 1982c4 6a4c93", "f72585 7209b7 3a0ca3 4361ee 4cc9f0", "264653 2a9d8f e9c46a f4a261 e76f51",
  "ff6d00 ffb600 240046 7b2cbf e0aaff", "003049 d62828 f77f00 fcbf49 eae2b7", "06d6a0 118ab2 073b4c ffd166 ef476f", "0b132b 5bc0be ff9f1c e71d36 fdfffc"]
  .map(p => p.split(" ").map(h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))));
const TAU = 2 * Math.PI, k255 = x => Math.max(0, Math.min(255, Math.round(x)));
const css = (f, a = 1) => `rgba(${f.map(k255)},${a})`;
const hell = (f, q) => (q >= 1 ? f.map(x => x * q + (q - 1) * 40) : f.map(x => x * q));
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const farbe = (z, p, s = 18) => z.wahl(p).map(x => x + z.ganz(-s, s));
const kreis = (c, x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); };
const vieleck = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

const ARTEN = {
  Farbwirbel(c, z, p, b, h) {
    const w = Math.floor(b / 9), v = Math.floor(h / 9), kl = document.createElement("canvas"); kl.width = w; kl.height = v;
    const k = kl.getContext("2d"), d = k.createImageData(w, v), u = [...Array(6)].map(() => z.bereich(0, 7)), s1 = z.bereich(2.2, 3.6), s2 = z.bereich(1.4, 2.6);
    for (let y = 0; y < v; y++) for (let x = 0; x < w; x++) {
      const a = x / w * 3, e = y / w * 2.4;
      const q = Math.sin(a * 1.7 + u[0] + s1 * Math.sin(e * 1.1 + u[1])) + Math.cos(e * 1.4 + u[2] + s2 * Math.sin(a * 1.3 + u[3]));
      const g = Math.sin(a + q * 1.6 + u[4]) + Math.cos(e * 1.2 - q * 1.3 + u[5]), n = ((g + q + 4) / 8 * 9) % 5, i = Math.floor(n), t = n - i;
      d.data.set([...mix(p[i % 5], p[(i + 1) % 5], t * t * (3 - 2 * t)).map(k255), 255], (y * w + x) * 4);
    }
    k.putImageData(d, 0, 0); c.imageSmoothingQuality = "high"; c.drawImage(kl, 0, 0, b, h);
  },
  Kristall(c, z, p, b, h) {
    const sp = 9, ze = Math.round(9 * h / b), q = [], m = p.map(f => [z.bereich(0, b), z.bereich(0, h), f]);
    for (let y = 0; y <= ze; y++) q.push([...Array(sp + 1).keys()].map(x => [b * (x + (x > 0 && x < sp ? z.bereich(-.36, .36) : 0)) / sp, h * (y + (y > 0 && y < ze ? z.bereich(-.36, .36) : 0)) / ze]));
    for (let y = 0; y < ze; y++) for (let x = 0; x < sp; x++) {
      const a = q[y][x], d = q[y][x + 1], e = q[y + 1][x + 1], f = q[y + 1][x];
      for (const t of z.zahl() < .5 ? [[a, d, e], [a, e, f]] : [[a, d, f], [d, e, f]]) {
        const ox = (t[0][0] + t[1][0] + t[2][0]) / 3, oy = (t[0][1] + t[1][1] + t[2][1]) / 3;
        const g = m.map(([u, v]) => (1 + ((ox - u) ** 2 + (oy - v) ** 2) / (b * .2) ** 2) ** -3), s = g.reduce((i, j) => i + j);
        const fa = css(hell([0, 1, 2].map(i => m.reduce((n, [, , r], j) => n + r[i] * g[j], 0) / s), z.bereich(.72, 1.4)));
        vieleck(c, t); c.fillStyle = c.strokeStyle = fa; c.lineWidth = 1.5; c.fill(); c.stroke();
      }
    }
  },
  Ringe(c, z, p, b, h) {
    c.fillStyle = css(hell(farbe(z, p), .55)); c.fillRect(0, 0, b, h);
    for (let i = 0; i < 26; i++) {
      const x = z.bereich(0, b), y = z.bereich(0, h), r = z.bereich(.12, .42) * b, n = z.ganz(3, 7);
      for (let j = 0; j < n; j++) { c.fillStyle = css(farbe(z, p), z.bereich(.68, 1)); kreis(c, x, y, r * (1 - j / n)); c.fill(); }
    }
  },
  Bauhaus(c, z, p, b, h) {
    const k = b / 6;
    for (let y = 0; y < Math.ceil(h / k); y++) for (let x = 0; x < 6; x++) {
      const [f, g, e] = z.probe(p, 3);
      c.save(); c.translate(x * k + k / 2, y * k + k / 2); c.rotate(Math.PI / 2 * z.ganz(0, 3));
      c.beginPath(); c.rect(-k / 2 - .5, -k / 2 - .5, k + 1, k + 1); c.clip();
      const l = c.createLinearGradient(-k / 2, -k / 2, k / 2, k / 2); l.addColorStop(0, css(hell(f, z.bereich(1, 1.2)))); l.addColorStop(1, css(hell(f, z.bereich(.8, 1))));
      c.fillStyle = l; c.fillRect(-k / 2 - 1, -k / 2 - 1, k + 2, k + 2); c.fillStyle = css(g);
      const art = z.ganz(0, 5), dann = () => (c.fillStyle = css(e));
      if (art === 0) { kreis(c, -k / 2, -k / 2, k); c.fill(); dann(); kreis(c, -k / 2, -k / 2, k * .55); c.fill(); }
      else if (art === 1) for (let i = 0; i < 3; i++) c.fillRect(-k / 2, -k / 2 + k * (i * 2 + .5) / 6, k, k / 7);
      else if (art === 2) { kreis(c, 0, 0, k * .36); c.fill(); dann(); c.beginPath(); c.arc(0, 0, k * .36, Math.PI, 0); c.fill(); }
      else if (art === 3) { vieleck(c, [[-k / 2, -k / 2], [k / 2, -k / 2], [-k / 2, k / 2]]); c.fill(); dann(); kreis(c, k * .2, k * .2, k * .15); c.fill(); }
      else if (art === 4) { kreis(c, 0, -k / 2, k / 2); c.fill(); dann(); kreis(c, 0, k / 2, k / 2); c.fill(); }
      else for (let i = 0; i < 9; i++) { kreis(c, k * (i % 3 - 1) * .3, k * (Math.floor(i / 3) - 1) * .3, k * .09); c.fill(); }
      c.restore();
    }
  },
  Kritzel(c, z, p, b, h) {
    c.fillStyle = z.zahl() < .5 ? "#fbf6ea" : "#14131f"; c.fillRect(0, 0, b, h); c.lineCap = c.lineJoin = "round";
    for (let i = 0; i < 34; i++) {
      const l = new Path2D(); let x = z.bereich(-.1, 1.1) * b, y = z.bereich(-.1, 1.1) * h, w = z.bereich(0, 7); l.moveTo(x, y);
      for (let j = z.ganz(3, 7); j > 0; j--) {
        const r = z.bereich(.15, .45) * b, w2 = w + z.bereich(-2.6, 2.6), u = x + r * Math.cos(w), v = y + r * Math.sin(w), ex = u + r * Math.cos(w2), ey = v + r * Math.sin(w2);
        l.bezierCurveTo(u, v, (u + ex) / 2 + z.bereich(-r, r) * .6, (v + ey) / 2 + z.bereich(-r, r) * .6, ex, ey); x = ex; y = ey; w = w2;
      }
      const s = z.bereich(.012, .05) * b, f = farbe(z, p);
      for (const [q, d] of [[hell(f, .6), s + b * .007], [f, s], [hell(f, 1.4), s * .22]]) { c.strokeStyle = css(q); c.lineWidth = d; c.setLineDash(d < s && i % 3 === 0 ? [.1, d * 2.2] : []); c.stroke(l); }
      c.setLineDash([]);
    }
  },
  Wellen(c, z, p, b, h) {
    c.fillStyle = css(z.wahl(p)); c.fillRect(0, 0, b, h); c.lineCap = "round";
    for (let i = 0; i < 13; i++) {
      const y0 = h * (i - .4) / 13, a = [0, 1].map(() => [z.bereich(.02, .05) * h, z.bereich(.7, 2.6), z.bereich(0, 7)]);
      const X = [...Array(81).keys()].map(j => b * j / 80), y = x => y0 + a.reduce((s, [q, k, u]) => s + q * Math.sin(x / b * TAU * k + u), 0), f = farbe(z, p);
      vieleck(c, [...X.map(x => [x, y(x)]), [b, h], [0, h]]);
      const g = c.createLinearGradient(0, 0, b, 0); g.addColorStop(0, css(f)); g.addColorStop(1, css(farbe(z, p))); c.fillStyle = g; c.fill();
      c.strokeStyle = css(hell(f, .6)); c.lineWidth = b * .005; c.stroke();
      const art = z.ganz(0, 2); c.strokeStyle = css(hell(farbe(z, p), 1.25));
      if (art < 2) for (let j = 1; j < 4; j++) { c.beginPath(); X.forEach((x, n) => c[n ? "lineTo" : "moveTo"](x, y(x) + j * h * .017)); c.lineWidth = b * (art ? .017 : .006); c.setLineDash(art ? [.1, b * .037] : []); c.stroke(); }
      c.setLineDash([]);
    }
  },
  Strahlen(c, z, p, b, h) {
    const r = [[0, 0, b, h]];
    for (let i = 0; i < 9; i++) {
      r.sort((u, v) => v[2] * v[3] - u[2] * u[3]); const [x, y, w, v] = r.shift(), t = z.bereich(.35, .65);
      r.push(...(w > v ? [[x, y, w * t, v], [x + w * t, y, w * (1 - t), v]] : [[x, y, w, v * t], [x, y + v * t, w, v * (1 - t)]]));
    }
    for (const [x, y, w, v] of r) {
      c.save(); c.beginPath(); c.rect(x, y, w, v); c.clip();
      const mx = x + w * z.bereich(.1, .9), my = y + v * z.bereich(.1, .9), n = 2 * z.ganz(7, 13), w0 = z.bereich(0, 7), l = b + h, f = z.probe(p, 3);
      for (let i = 0; i < n; i++) { const u = w0 + TAU * i / n, q = w0 + TAU * (i + 1.02) / n; vieleck(c, [[mx, my], [mx + l * Math.cos(u), my + l * Math.sin(u)], [mx + l * Math.cos(q), my + l * Math.sin(q)]]); c.fillStyle = css(hell(f[i % 2], z.bereich(.88, 1.15))); c.fill(); }
      for (let k = 4; k > 0; k--) { c.fillStyle = css(f[k % 2 ? 2 : 0]); kreis(c, mx, my, b * .022 * k); c.fill(); }
      c.restore(); c.strokeStyle = "#15151c"; c.lineWidth = b * .008; c.strokeRect(x, y, w, v);
    }
  },
  Blasen(c, z, p, b, h) {
    c.fillStyle = css(hell(farbe(z, p), .38)); c.fillRect(0, 0, b, h); const l = [];
    for (const [r0, n] of [[.17, 40], [.1, 160], [.06, 500], [.032, 1400], [.018, 2500]]) for (let i = 0; i < n; i++) {
      const x = z.bereich(0, b), y = z.bereich(0, h), r = r0 * b * z.bereich(.8, 1.2);
      if (!l.every(([u, v, s]) => Math.hypot(x - u, y - v) > r + s)) continue;
      l.push([x, y, r]); const f = farbe(z, p), g = c.createRadialGradient(x - r * .35, y - r * .4, 0, x, y, r);
      g.addColorStop(0, css(hell(f, 1.8))); g.addColorStop(.45, css(f)); g.addColorStop(1, css(hell(f, .47))); c.fillStyle = g; kreis(c, x, y, r); c.fill();
      if (r > .05 * b) { c.lineWidth = r * .14; const w = z.bereich(0, 7); for (let j = 0; j < 4; j++) { c.strokeStyle = css(z.wahl(p), .5); c.beginPath(); c.arc(x, y, r * .68, w + j * TAU / 4, w + (j + .9) * TAU / 4); c.stroke(); } }
    }
  },
};

export const MUSTER = Object.keys(ARTEN);

export function zeichneMuster(art, startwert, breite = 1280, hoehe = 1600) {
  const l = document.createElement("canvas"); l.width = breite; l.height = hoehe;
  const c = l.getContext("2d"), z = new Zufall(startwert);
  c.scale(breite / 1600, breite / 1600);
  ARTEN[art](c, z, z.wahl(PALETTEN), 1600, 1600 * hoehe / breite);
  return l;
}
