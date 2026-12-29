// The garden's air: a quiet bed of sound for each time of day. Everything is worked out here, nothing is a
// recording. Three layers in one room: air (noise that is never white), leaves that only rustle in a gust,
// and a chord whose voices rise and sink one by one, so it never becomes a hum. Every slow change is a
// walk toward a new random place, not a cycle, so it never audibly repeats.
const AT = [0, 0.3, 0.64, 0.76, 1]; // morning, afternoon, sunset, dusk, night
const DAY = [
  { low: 420, high: 5200, air: 0.95, leaves: 1, pad: 0.8, dark: 1900, chord: [293.66, 440, 554.37, 659.26, 739.99], notes: [[880], [1108.74], [1318.52]], gap: [9, 16] },
  { low: 260, high: 3400, air: 1, leaves: 0.8, pad: 0.85, dark: 1300, chord: [196, 293.66, 392, 493.88, 587.33], notes: [[493.88], [587.33], [739.99]], gap: [13, 21] },
  { low: 220, high: 2500, air: 0.95, leaves: 0.6, pad: 1.15, dark: 1100, chord: [220, 277.18, 329.63, 440, 554.37], notes: [[659.26, 554.37], [440, 369.99]], gap: [10, 15] },
  { low: 190, high: 1700, air: 0.9, leaves: 0.3, pad: 1.05, dark: 850, chord: [246.94, 293.66, 369.99, 440, 587.33], notes: [[246.94], [369.99]], gap: [16, 24] },
  { low: 170, high: 1250, air: 0.85, leaves: 0.12, pad: 0.75, dark: 700, chord: [220, 293.66, 369.99, 440, 659.26], notes: [[739.99], [880]], gap: [17, 30] },
];
const between = (a, b) => a + Math.random() * (b - a);

export function createBed(ctx, out) {
  const rate = ctx.sampleRate;
  // Two sides that never agree: that is what makes it wide.
  const stereo = (seconds, make) => {
    const b = ctx.createBuffer(2, Math.round(rate * seconds), rate);
    for (let c = 0; c < 2; c++) make(b.getChannelData(c), c);
    return b;
  };
  // Pink noise, joined end to start without a seam.
  const pink = stereo(9.7, (d) => {
    let [a, b, c] = [0, 0, 0];
    const join = Math.round(rate * 0.4);
    const raw = new Float32Array(d.length + join);
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.99765 * a + w * 0.099046;
      b = 0.963 * b + w * 0.2965164;
      c = 0.57 * c + w * 1.0526913;
      raw[i] = (a + b + c + w * 0.1848) * 0.11;
    }
    for (let i = 0; i < d.length; i++) {
      const e = i < join ? i / join : 1;
      d[i] = raw[i] * Math.sqrt(e) + (e < 1 ? raw[d.length + i] * Math.sqrt(1 - e) : 0);
    }
  });
  // Leaves: noise in small swells that each rise and fall, so it neither hisses nor crackles.
  const rustle = stereo(7.3, (d) => {
    let v = 0;
    let e = 0;
    let f = 0;
    for (let i = 0; i < d.length; i++) {
      if (Math.random() < 9 / rate) v = Math.max(v, Math.random() ** 1.5);
      v *= 1 - 5 / rate;
      e += (v - e) * (28 / rate);
      f += (e - f) * (28 / rate);
      const edge = Math.min(1, i / 2000, (d.length - i) / 2000);
      d[i] = (Math.random() * 2 - 1) * f * edge;
    }
  });
  const node = (make, ...to) => to.reduce((n, t) => (n.connect(t), n), make);
  const gain = (v, to) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };
  const filter = (type, f, q, to) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(to);
    return b;
  };
  const loop = (buffer, to) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    node(s, to);
    s.start(0, Math.random() * buffer.duration);
    return s;
  };

  const all = gain(0, out);
  // One room for everything: decaying noise that gets darker as it fades.
  const room = ctx.createConvolver();
  room.buffer = stereo(2.6, (d) => {
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      low += (Math.random() * 2 - 1 - low) * (0.55 * (1 - t) ** 2 + 0.05);
      d[i] = low * Math.min(1, i / (rate * 0.008)) * (1 - t) ** 3.2;
    }
  });
  const wet = gain(0.9, all);
  room.connect(filter('highpass', 180, 0.5, wet));
  const send = gain(1, room);

  const airGain = gain(0, all);
  const airHigh = filter('lowpass', 3000, 0.3, airGain);
  const airLow = filter('highpass', 260, 0.3, airHigh);
  loop(pink, airLow);
  airGain.connect(gain(0.18, send));
  const leafGain = gain(0, all);
  loop(rustle, filter('bandpass', 2700, 0.6, leafGain));
  leafGain.connect(gain(0.3, send));

  const warm = ctx.createWaveShaper();
  warm.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.3) / 1.3);
  const padGain = gain(1, all);
  const padDark = filter('lowpass', 1200, 0.2, padGain);
  warm.connect(padDark);
  padGain.connect(gain(0.55, send));
  const banks = []; // one chord per time of day, only while it can be heard
  const openBank = (k) => {
    const g = gain(0, warm);
    const voices = DAY[k].chord.map((f, i) => {
      const v = gain(0, g);
      const pan = ctx.createStereoPanner?.();
      if (pan) {
        pan.pan.value = (i / 4 - 0.5) * 0.7;
        pan.connect(v);
      }
      const osc = [-1, 1].map((s) => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        o.detune.value = s * between(1.2, 2.6); // two a hair apart: slow, soft beating
        const h = gain(0.5, pan ?? v);
        o.connect(h);
        o.start();
        return o;
      });
      return { v, osc, next: 0 };
    });
    return { g, voices, quiet: 0 };
  };

  let gust = 0.5;
  let nextGust = 0;
  let nextNote = 0;
  let born = null;
  const M = { send };
  /** Every frame. day 0 … 1; hand: its speed 0 … 1; rain 0 … 1. Returns a note to play now and then: { f, second }. */
  M.set = ({ day, hand = 0, rain = 0 }) => {
    const t = ctx.currentTime;
    born ??= t;
    const to = (p, v, tau) => p.setTargetAtTime(v, t, tau);
    to(all.gain, 1, 1.6); // it arrives slowly
    let k = 0;
    while (k < AT.length - 2 && day > AT[k + 1]) k++;
    const e = Math.min(1, Math.max(0, (day - AT[k]) / (AT[k + 1] - AT[k])));
    const mix = (p) => DAY[k][p] * (1 - e) + DAY[k + 1][p] * e;
    if (t > nextGust) {
      nextGust = t + between(4, 9);
      gust = between(0.25, 1);
    }
    const wind = Math.min(1.3, gust + hand * 0.6);
    to(airGain.gain, 0.2 * mix('air') * (0.7 + 0.45 * wind) * (1 - rain * 0.35), hand > 0.1 ? 0.4 : 2.6);
    to(airHigh.frequency, mix('high') * (0.8 + 0.35 * wind), hand > 0.1 ? 0.4 : 3);
    to(airLow.frequency, mix('low'), 2);
    to(leafGain.gain, 0.5 * mix('leaves') * wind * wind * (1 - rain * 0.8), hand > 0.1 ? 0.5 : 2.4);
    to(padDark.frequency, mix('dark'), 3);
    to(padGain.gain, 1 - rain * 0.5, 1.2);
    for (let i = 0; i < AT.length; i++) {
      const want = i === k ? Math.cos((e * Math.PI) / 2) : i === k + 1 ? Math.sin((e * Math.PI) / 2) : 0;
      if (want > 0.02 && !banks[i]) banks[i] = openBank(i);
      const b = banks[i];
      if (!b) continue;
      to(b.g.gain, want * DAY[i].pad, 1.4);
      for (const v of b.voices) {
        if (t < v.next) continue;
        // Each voice comes and goes on its own: two or three of the five sound at a time.
        const up = Math.random() < 0.55;
        v.next = t + between(6, 13);
        to(v.v.gain, up ? between(0.022, 0.05) : 0.002, between(2.2, 4));
      }
      b.quiet = want > 0.02 ? t : b.quiet;
      if (t - b.quiet > 9) {
        b.voices.forEach((v) => v.osc.forEach((o) => o.stop()));
        b.g.disconnect();
        banks[i] = null;
      }
    }
    const now = DAY[e < 0.5 ? k : k + 1];
    if (!nextNote) nextNote = t + between(3, 6);
    if (t < nextNote || rain > 0.3) return null;
    nextNote = t + between(...now.gap);
    const [f, second] = now.notes[Math.floor(Math.random() * now.notes.length)];
    return { f, second };
  };
  return M;
}
