// Every flower that opens plays a small round note; a hand through the leaves is only air.
import { pianoVoices } from './piano.js';

export const voices = {
  ...pianoVoices,
  // A breath at the dandelion, and the seeds going up with it.
  puff: (k) => {
    k.noise({ f: 520, to: 1100, q: 0.6, dur: 0.95, gain: 0.17, attack: 0.18 });
    k.noise({ at: 0.18, f: 1500, to: 2600, q: 0.5, dur: 1.3, gain: 0.045, attack: 0.4 });
  },
  // A stem lets go: soft, more felt than heard.
  pick: (k) => k.noise({ f: 420, to: 260, q: 0.6, dur: 0.14, gain: 0.12, attack: 0.02 }),
  // A cloud, far off.
  thunder: (k) => {
    k.noise({ f: 95, to: 60, q: 0.5, dur: 1.5, gain: 0.3, attack: 0.35, filter: 'lowpass' });
    k.noise({ f: 1800, to: 2600, q: 0.4, dur: 0.9, gain: 0.05, attack: 0.5 });
  },
};
export const guards = { bloom: 0.3, star: 1, thunder: 1, sun: 0.6 };
