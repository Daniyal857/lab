// A small piano, worked out string by string: stiff strings whose overtones run a little sharp, two
// strings a hair apart for each note, a felt hammer, and a room. Each note is made once and kept.
const RATE = 22050; // felt takes away everything a higher rate could hold
const K = { seconds: 3, bright: 0.62, hammer: 0.05, room: 0.16, size: 0.72, hold: 0.74 }; // close to you, in a small room

// The room: four echoes that feed themselves, softened each time round, then smeared.
function room(dry, size, hold) {
  const wet = new Float32Array(dry.length);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const line = new Float32Array(Math.round((RATE * ms * size) / 1000));
    let low = 0;
    for (let i = 0, k = 0; i < dry.length; i++, k = (k + 1) % line.length) {
      const back = line[k];
      low += (back - low) * 0.42;
      line[k] = dry[i] + low * hold;
      wet[i] += back * 0.25;
    }
  }
  for (const ms of [5, 1.7]) {
    const line = new Float32Array(Math.round((RATE * ms * size) / 1000));
    for (let i = 0, k = 0; i < wet.length; i++, k = (k + 1) % line.length) {
      const back = line[k];
      const v = wet[i] + back * 0.7;
      line[k] = v;
      wet[i] = back - v * 0.7;
    }
  }
  return wet;
}

const made = new Map();
const name = (f) => f.toFixed(1);
export function note(f) {
  const key = name(f);
  if (made.has(key)) return made.get(key);
  const n = Math.round(RATE * K.seconds);
  const out = new Float32Array(n);
  const stiff = 0.00028 * (f / 262);
  for (let p = 1; p <= 9; p++) {
    const fp = f * p * Math.sqrt(1 + stiff * p * p);
    if (fp > RATE * 0.42) break;
    // Where the hammer strikes, about an eighth along, some overtones stay quiet.
    const loud = K.bright ** (p - 1) * (0.35 + 0.65 * Math.abs(Math.sin((Math.PI * p) / 7.4)));
    for (const cents of [-0.9, 0.8]) {
      const w = (2 * Math.PI * fp * 2 ** (cents / 1200)) / RATE;
      const c = 2 * Math.cos(w); // a sine from its two previous values
      let a = 0;
      let b = Math.sin(w);
      // A string fades fast at first, then slowly.
      const quick = Math.exp(-(2.6 + p * 1.5 + f / 400) / RATE);
      const slow = Math.exp(-(0.55 + p * 0.5 + f / 1000) / RATE);
      let q = loud * 0.34;
      let s = loud * 0.16;
      for (let i = 0; i < n; i++) {
        out[i] += a * (q + s);
        [a, b] = [b, c * b - a];
        q *= quick;
        s *= slow;
      }
    }
  }
  // Felt meets string: no click, a soft thud under the note.
  let thud = 0;
  let seed = Math.round(f * 7) + 1;
  for (let i = 0; i < n; i++) {
    out[i] *= 1 - Math.exp(-i / (RATE * 0.006));
    if (i < RATE * 0.12) {
      seed = (seed * 16807) % 2147483647;
      thud += (seed / 1073741824 - 1 - thud) * 0.07;
      out[i] += thud * K.hammer * 5 * Math.exp(-i / (RATE * 0.022)) * Math.min(1, i / (RATE * 0.003));
    }
  }
  const wet = room(out, K.size, K.hold);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const fade = Math.min(1, (n - i) / (RATE * 0.5));
    out[i] = (out[i] * (1 - K.room) + wet[i] * K.room * 1.6) * fade * fade;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] /= peak;
  made.set(key, out);
  return out;
}

// Four chords that turn slowly, in D: whatever you touch belongs to the one now sounding.
const CHORDS = [
  [146.83, 220, 277.18, 329.63, 440, 554.37, 659.26], // D, with its seventh and ninth
  [123.47, 220, 293.66, 369.99, 440, 587.33, 739.99], // B minor
  [98, 196, 246.94, 293.66, 369.99, 493.88, 587.33], // G
  [110, 220, 293.66, 329.63, 440, 493.88, 659.26], // A, waiting to go home
];
// Every pitch once: an octave above one chord can be a hair from a note of another, and they count as the same.
export const NOTES = [...CHORDS.flat(), ...CHORDS.flatMap((c) => c.slice(4).map((f) => f * 2))].filter((f, i, all) => all.findIndex((g) => name(g) === name(f)) === i);
const TURN = 4.5; // seconds a chord lasts
const chordAt = (t) => CHORDS[Math.floor(Math.max(0, t) / TURN) % CHORDS.length];
/** The note for a flower: u = 0 … 1 across the word, at time t. */
export const chordNote = (u, t) => {
  const c = chordAt(t);
  return c[1 + Math.min(5, Math.max(0, Math.floor(u * 6)))];
};

export const pianoVoices = {
  hello: (k) => [293.66, 369.99, 440].forEach((f, i) => k.sample({ at: 0.05 + i * 0.16, data: note(f), rate: RATE, gain: 0.1 })),
  bloom: (k, { f = 440 }) => k.sample({ data: note(f), rate: RATE, gain: 0.095, f: 3800, to: 1500 }),
  // One note far away, now and then two that fall.
  star: (k, { f = 880, second }) => {
    k.sample({ data: note(f), rate: RATE, gain: 0.05, f: 2600, to: 900 });
    if (second) k.sample({ at: 0.62, data: note(second), rate: RATE, gain: 0.04, f: 2400, to: 900 });
  },
  // The sun comes back: the chord, rolled gently from the bottom.
  sun: (k, { t = 0 }) => {
    const c = chordAt(t);
    [c[0], c[1], c[2], c[4]].forEach((f, i) => k.sample({ at: i * 0.11, data: note(f), rate: RATE, gain: 0.085 - i * 0.008 }));
  },
};
/** Have every note made in the background. Until one arrives, playing it makes it on the spot. */
export const tune = () => {
  const worker = new Worker(new URL('./piano-worker.js', import.meta.url), { type: 'module' });
  let left = NOTES.length;
  worker.onmessage = ({ data }) => {
    made.set(name(data.f), data.data);
    if (!--left) worker.terminate();
  };
  worker.postMessage('go');
};
