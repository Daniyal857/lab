// Two things to do once the garden is in bloom: blow a dandelion, whose seeds become flowers where they
// land, and pick a flower to put it somewhere else. Only positions are worked out here; garden.js draws.
import { rise } from './letters.js';

export const SEEDS = 46;
const HEAD = 0.034; // radius of the seed head, in screen heights
const STEM = 0.085;

/** api: garden, life, flowers(), carved(), extent(), random, play(name, opts), keepOut(q) */
export function createMeadow({ garden, life, flowers, carved, extent, random, play, keepOut }) {
  const M = { clock: null, held: null };
  let growing = []; // flowers coming up: { i, t }
  let nextClock = 0;
  let wish = null; // a blow asked for before the dandelion was ready: { dx, dy }

  // --- Dandelion ---
  const raise = (t) => {
    // On top of a letter, right of the middle, where the letter is solid.
    const e = extent();
    let best = null;
    for (let u = 0.56; u < 0.98 && !best; u += 0.02) {
      const x = e.left + (e.right - e.left) * u;
      for (let y = e.y + e.tall; y > e.y - e.tall; y -= 0.006) {
        if (carved().at(x, y) <= 0.012) continue;
        best = { x, y };
        break;
      }
    }
    if (!best) return;
    M.clock = {
      ...best,
      t,
      grow: 0,
      blown: 0,
      seeds: Array.from({ length: SEEDS }, (_, i) => {
        const r = Math.sqrt((i + 0.5) / SEEDS);
        return { a: i * 2.39996, r: 0.34 + 0.66 * r, free: null, x: 0, y: 0, turn: 0, show: 0 };
      }),
    };
  };
  const scale = () => Math.min(1, Math.max(0.5, extent().size * 3.1));
  const headOf = (c, t) => {
    const sway = Math.sin(t * 1.3) * 0.006 + Math.sin(t * 2.9) * 0.002;
    return { x: c.x + 0.012 + sway * c.grow, y: c.y + STEM * scale() * c.grow };
  };
  /** Wind from a hand: (dx, dy) is its direction. Seeds let go one after another. */
  M.blow = (dx, dy, t) => {
    const c = M.clock;
    if (c?.blown) return false;
    if (!c || c.grow < 0.5) {
      if (dx) wish = { dx, dy };
      return false;
    }
    wish = null;
    c.blown = t;
    const len = Math.hypot(dx, dy) || 1;
    const [wx, wy] = [dx / len, dy / len];
    const from = headOf(c, t);
    // They fly with the wind, and most come down on the letters that lie that way.
    const downwind = flowers().filter((f) => (f.x - from.x) * wx + (f.y - from.y) * wy > 0.02);
    const pool = downwind.length > 6 ? downwind : flowers();
    for (const s of c.seeds) {
      const home = pool[Math.floor(random() * pool.length)];
      const onWord = home && random() < 0.68;
      const far = 0.25 + random() * 0.5;
      const to = onWord ? { x: home.x + (random() - 0.5) * 0.03, y: home.y + (random() - 0.5) * 0.03 } : { x: from.x + wx * far + (random() - 0.5) * 0.3, y: from.y + wy * far * 0.6 - random() * 0.25 };
      s.free = { at: t + random() ** 2 * 0.4, last: 3 + random() * 2.2, to, onWord, gust: { x: from.x + wx * (0.24 + random() * 0.24), y: from.y + wy * 0.2 + 0.03 + random() * 0.13 }, sway: random() * 6.3 };
    }
    play('puff', { x: from.x });
    return true;
  };
  const drift = (c, dt, t) => {
    c.grow += (1 - c.grow) * (1 - Math.exp(-2.6 * dt));
    if (c.grow > 0.995) c.grow = 1;
    const head = headOf(c, t);
    let flying = 0;
    for (const s of c.seeds) {
      const rest = { x: head.x + Math.cos(s.a) * s.r * HEAD * scale() * c.grow, y: head.y + Math.sin(s.a) * s.r * HEAD * scale() * c.grow };
      const f = s.free;
      if (!f || t < f.at) {
        Object.assign(s, rest, { turn: s.a, show: c.grow });
        if (f) Object.assign(f, { x: rest.x, y: rest.y });
        flying++;
        continue;
      }
      const e = (t - f.at) / f.last;
      if (e >= 1) {
        // Down. On a letter it becomes a flower; on bare wall it fades.
        if (!f.done && f.onWord) plant(f.to);
        f.done = true;
        s.show = Math.max(0, s.show - dt * (f.onWord ? 4 : 0.45));
        if (s.show > 0) flying++;
        continue;
      }
      flying++;
      // First the gust throws it, then it hangs and sinks: a curve bent toward where the gust went.
      const k = 1 - (1 - e) ** 2.3;
      const calm = 4 * e * (1 - e);
      const along = (p) => (1 - k) ** 2 * f[p] + 2 * k * (1 - k) * (f.gust[p] * 1.5 - f[p] * 0.25 - f.to[p] * 0.25) + k * k * f.to[p];
      s.x = along('x') + Math.sin(e * 7 + f.sway) * 0.018 * calm;
      s.y = along('y') + Math.sin(e * 11 + f.sway * 2) * 0.01 * calm;
      s.turn = Math.PI / 2 + Math.sin(e * 9 + f.sway) * 0.5; // the parasol hangs above its seed
      s.show = 1;
    }
    if (!flying) {
      M.clock = null;
      nextClock = t + 11;
    }
  };

  // --- Flowers that were not there before ---
  const plant = (q) => {
    if (carved().at(q.x, q.y) <= 0) return;
    const i = garden.addFlower(q.x, q.y, rise(carved().at(q.x, q.y)), random);
    const known = flowers().find((f) => f.i === i);
    const f = known ?? { i };
    Object.assign(f, { x: q.x, y: q.y, at: -1, open: false });
    if (!known) flowers().push(f);
    life.plant(q, q, 0.05, 0.5, 1);
    growing = growing.filter((g) => g.i !== i);
    growing.push({ i, t: 0 });
  };

  // --- Pick ---
  M.near = (q, reach = 0.026) => {
    let best = null;
    let d = reach;
    for (const f of flowers()) {
      const e = Math.hypot(f.x - q.x, f.y + 0.012 - q.y);
      if (f.open && e < d) [best, d] = [f, e];
    }
    return best;
  };
  M.pick = (f, q) => {
    M.held = { f, x: f.x, y: f.y, vx: 0, vy: 0, still: 0, to: { ...q } };
    play('pick', { x: f.x });
  };
  M.move = (q) => {
    const h = M.held;
    if (!h) return;
    if (Math.hypot(q.x - h.to.x, q.y - h.to.y) > 0.002) h.still = 0;
    h.to = { ...q };
  };
  M.drop = () => {
    const h = M.held;
    if (!h) return;
    const q = keepOut({ x: h.to.x, y: h.to.y });
    Object.assign(h.f, q, { at: -1 });
    garden.setFlower(h.f.i, q.x, q.y, rise(carved().at(q.x, q.y)), -1);
    life.plant(q, q, 0.06, 0.6, 1); // a little moss comes with it
    M.held = null;
    play('bloom', { x: q.x });
  };

  M.step = (dt, t, blooming) => {
    if (!M.clock && blooming && t > nextClock) raise(t);
    if (M.clock) drift(M.clock, dt, t);
    if (wish && M.clock?.grow >= 0.5) M.blow(wish.dx, wish.dy, t);
    for (const g of growing) {
      g.t += dt / 1.1;
      const e = Math.min(1, g.t);
      const f = flowers().find((o) => o.i === g.i);
      if (f) garden.setFlower(g.i, f.x, f.y, null, e >= 1 ? -1 : life.at(f.x, f.y) - 0.2 * (e * e * (3 - 2 * e)) - 0.001);
    }
    growing = growing.filter((g) => g.t < 1);
    const h = M.held;
    if (h) {
      // It follows on a soft spring, a little behind the hand.
      for (const [p, v] of [['x', 'vx'], ['y', 'vy']]) {
        h[v] += ((h.to[p] - h[p]) * 144 - h[v] * 16.8) * dt;
        h[p] += h[v] * dt;
      }
      h.still += dt;
      Object.assign(h.f, { x: h.x, y: h.y });
      garden.setFlower(h.f.i, h.x, h.y, 0.13, -1);
    }
  };
  /** The head and stem, for drawing. */
  M.stalk = (t) => M.clock && { ...M.clock, head: headOf(M.clock, t), size: HEAD * scale(), scale: scale() };
  M.reset = (t = 0) => {
    M.clock = M.held = wish = null;
    growing = [];
    nextClock = t;
  };
  return M;
}
