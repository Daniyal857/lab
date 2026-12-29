// The turn of the year. Leave the old year on the wall until night: its moss draws back, the numbers sink
// into the plaster, fireflies write the new one in the dark, and at sunrise it grows.
const now = new Date();
/** The year that is ending: this one from July on, else the last. */
export const OLD = String(now.getMonth() > 5 ? now.getFullYear() : now.getFullYear() - 1);
export const lastDay = now.getMonth() === 11 && now.getDate() === 31;

// Digits as single strokes, in a box 0.62 wide and 1 high.
const arc = (cx, cy, rx, ry, a, b, n = 28) => Array.from({ length: n + 1 }, (_, i) => {
  const t = ((a + ((b - a) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
});
const STROKES = {
  0: [arc(0.31, 0.5, 0.3, 0.5, 90, 450, 48)],
  1: [[[0.12, 0.8], [0.34, 1], [0.34, 0]]],
  2: [[...arc(0.31, 0.7, 0.29, 0.3, 165, -28), [0.02, 0], [0.62, 0]]],
  3: [[...arc(0.29, 0.74, 0.27, 0.26, 150, -90), ...arc(0.29, 0.25, 0.31, 0.25, 90, -150)]],
  4: [[[0.46, 0], [0.46, 1], [0, 0.32], [0.64, 0.32]]],
  5: [[[0.57, 1], [0.1, 1], [0.05, 0.55], ...arc(0.29, 0.32, 0.32, 0.32, 125, -150)]],
  6: [[...arc(0.55, 0.42, 0.53, 0.6, 105, 180, 14), ...arc(0.31, 0.3, 0.29, 0.3, 180, 540, 40)]],
  7: [[[0, 1], [0.62, 1], [0.2, 0]]],
  8: [arc(0.31, 0.76, 0.25, 0.24, -90, 270, 36), arc(0.31, 0.27, 0.31, 0.27, 90, 450, 40)],
  9: [[...arc(0.31, 0.7, 0.29, 0.3, 0, 360, 40), ...arc(0.07, 0.58, 0.53, 0.6, 0, -75, 14)]],
};
/** n points spread evenly along the strokes of a number, centred on 0, 1 high. */
export function strokes(text, n) {
  const step = 0.82;
  const wide = (text.length - 1) * step + 0.62;
  const lines = [...text].flatMap((c, k) => (STROKES[c] ?? []).map((l) => l.map(([x, y]) => [x + k * step - wide / 2, y - 0.5])));
  const parts = lines.flatMap((l) => l.slice(1).map((q, i) => ({ p: l[i], q, d: Math.hypot(q[0] - l[i][0], q[1] - l[i][1]) })));
  const all = parts.reduce((s, e) => s + e.d, 0);
  const out = [];
  let k = 0;
  let gone = 0;
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n) * all;
    while (k < parts.length - 1 && gone + parts[k].d < at) gone += parts[k++].d;
    const { p, q, d } = parts[k];
    const e = (at - gone) / (d || 1);
    out.push({ x: p[0] + (q[0] - p[0]) * e, y: p[1] + (q[1] - p[1]) * e });
  }
  return { points: out, wide };
}
// The scene, in seconds after nightfall.
export const TURN = { dry: [0.1, 2], wither: [1.7, 4.4], sink: [3.8, 5.8], gather: [4, 7.6], change: 7.9, dawn: 10.8, leave: [10.6, 12], grow: [11.7, 13.9], bloom: 13.4, end: 16.2 };
