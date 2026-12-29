// The time of day. 0 is morning, 1 is deep night; the garden rests at one of four moments.
import { Color } from 'three/webgpu';

export const MOMENTS = [
  { at: 0 }, // morning
  { at: 0.3 }, // afternoon
  { at: 0.64 }, // sunset
  { at: 1 }, // night
];
export const START = 0.3;
const TURN = 0.8; // here the sun has gone and the moon has not yet come

// around: where the light comes from; up: how high it stands; power: how strong it is.
const KEYS = [
  { at: 0, around: 2.2, up: 0.58, power: 0.76, sun: '#FFE0B4', shade: '#90A4CE' },
  { at: 0.3, around: 2.55, up: 0.45, power: 1, sun: '#FFD29A', shade: '#8396BC' },
  { at: 0.64, around: 2.92, up: 0.2, power: 1.4, sun: '#FFA35F', shade: '#766FAC' },
  // Twilight: the sun is gone but the sky still glows, rose first and then violet, so it is never simply dark.
  { at: 0.73, around: 3.0, up: 0.17, power: 0.62, sun: '#FF7D55', shade: '#8D74B4' },
  { at: TURN, around: 3.05, up: 0.16, power: 0, sun: '#D85F5A', shade: '#7F74BC' },
  { at: TURN, around: 0.62, up: 0.2, power: 0, sun: '#A9B6E8', shade: '#7F74BC' },
  { at: 0.9, around: 0.8, up: 0.31, power: 0.13, sun: '#9FB8F0', shade: '#4C5C9E' },
  { at: 1, around: 0.95, up: 0.42, power: 0.25, sun: '#9CBBFA', shade: '#22336C' },
].map((k) => ({ ...k, sun: new Color(k.sun), shade: new Color(k.shade) }));

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const now = { sun: new Color(), shade: new Color() };
/** The light at time d. The same object every call. */
export function lightAt(d) {
  let i = 0;
  while (i < KEYS.length - 2 && d > KEYS[i + 1].at) i++;
  const [a, b] = [KEYS[i], KEYS[i + 1]];
  const e = b.at > a.at ? Math.min(1, Math.max(0, (d - a.at) / (b.at - a.at))) : 1;
  for (const k of ['around', 'up', 'power']) now[k] = a[k] + (b[k] - a[k]) * e;
  now.sun.lerpColors(a.sun, b.sun, e);
  now.shade.lerpColors(a.shade, b.shade, e);
  now.night = smooth(0.74, 1, d);
  now.morning = 1 - smooth(0.02, 0.26, d);
  now.dusk = smooth(0.42, 0.62, d) * (1 - smooth(0.7, 0.94, d));
  now.glare = 1 - smooth(0.54, 0.71, d);
  return now;
}
/** The words on the wall: dark by day, darker still at sunset, light by night. One step, never through grey. */
export const FLIP = 0.695;
export const inkAt = (d) => {
  if (d >= FLIP) return 'rgb(243 245 255)';
  const e = smooth(0.35, 0.55, d);
  return `rgb(${[43, 42, 22].map((v, i) => Math.round(v + ([14, 10, 9][i] - v) * e)).join(' ')})`;
};
/** What to call it. */
export const nameAt = (d) => (d < 0.15 ? 'Morning' : d < 0.47 ? 'Afternoon' : d < 0.69 ? 'Sunset' : d < 0.8 ? 'Dusk' : 'Night');
export const nearest = (d) => MOMENTS.reduce((a, b) => (Math.abs(b.at - d) < Math.abs(a.at - d) ? b : a));
