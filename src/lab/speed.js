// The speed test behind the frame-rate chip: plays an experiment's main moments by itself and
// measures each one. An experiment may set lab.tour = [{ name, seconds, start?, tick?(e, move), end? }];
// without one it gets a quiet moment and a moving hand. `move(x, y)` takes 0 … 1 across the window.
import { lab } from './hooks.js';
import { liftHand, moveHand } from './try.js';

const weave = (e, move) => move(0.5 + 0.38 * Math.sin(e * 9), 0.5 + 0.26 * Math.sin(e * 14 + 1));
const PLAIN = [
  { name: 'Still', seconds: 4 },
  { name: 'Moving', seconds: 6, tick: weave },
];
export { weave };

const graphics = () => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'unknown graphics';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return name.replace(/^ANGLE \((.*)\)$/, '$1');
};
const browser = () => navigator.userAgent.match(/(Edg|Firefox|Chrome)\/\d+|Version\/[\d.]+.*Safari/)?.[0].replace('/', ' ').replace('Edg ', 'Edge ') ?? 'browser';

/** Frame times (ms) → what they feel like. */
export function summary(times) {
  if (!times.length) return { fps: 0, low: 0, longest: 0 };
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const sorted = [...times].sort((a, b) => b - a);
  return { fps: Math.round(1000 / mean), low: Math.round(1000 / sorted[Math.floor(sorted.length * 0.05)]), longest: Math.round(sorted[0]) };
}

/** Runs the tour. onStep(name, nth, of) → while it runs. Resolves with { rows, text }, or null if the page was hidden. */
export async function speedTest(onStep) {
  const canvas = document.querySelector('canvas[data-lab-canvas]');
  const frame = () => new Promise(requestAnimationFrame);
  if (lab.paused) document.querySelector('.lab-pause')?.click();
  const tour = lab.tour ?? PLAIN;
  const rows = [];
  for (const [i, part] of tour.entries()) {
    onStep(part.name, i + 1, tour.length);
    part.start?.();
    const times = [];
    const from = performance.now();
    let last = await frame();
    for (;;) {
      const now = await frame();
      if (document.hidden) return liftHand(), part.end?.(), null;
      times.push(now - last);
      last = now;
      const e = (now - from) / 1000 / part.seconds;
      if (e >= 1) break;
      part.tick?.(e, moveHand);
    }
    liftHand();
    part.end?.();
    rows.push({ name: part.name, ...summary(times), ratio: canvas.width / innerWidth });
  }
  const head = `${document.title.split(' ·')[0]} speed test\n${browser()}, ${lab.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}, window ${innerWidth}×${innerHeight}, screen ×${devicePixelRatio}\n${graphics()}`;
  return { rows, text: `${head}\n${rows.map((r) => `${r.name}: ${r.fps} fps, slowest moments ${r.low} fps, longest frame ${r.longest} ms, sharpness ×${r.ratio.toFixed(2)}`).join('\n')}` };
}
