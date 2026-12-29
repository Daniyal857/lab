// Overgrown's piano: notes that stay in the chord, made in the background, never harsh.
import { test, expect } from './support/lab.js';
import { note, chordNote, NOTES } from '../../experiments/overgrown/piano.js';

test('every note is clean, starts softly and ends in silence', () => {
  for (const f of NOTES) {
      const d = note(f);
      let peak = 0;
      let jump = 0;
      for (let i = 1; i < d.length; i++) {
        peak = Math.max(peak, Math.abs(d[i]));
        jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
      }
      expect(peak, `${f}`).toBeCloseTo(1, 3);
      expect(Math.abs(d[0])).toBeLessThan(0.01);
      expect(Math.abs(d.at(-1))).toBeLessThan(0.001);
      expect(jump, `${f}`).toBeLessThan(Math.max(0.6, (2 * Math.PI * f * 2.2) / 22050)); // a high note moves fast by nature; a click would be far above
  }
});

test('left is low, right is high, and every note belongs to the chord', () => {
  for (let t = 0; t < 20; t += 1.5) {
    const row = [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => chordNote(u, t));
    expect([...row].sort((a, b) => a - b)).toEqual(row);
    for (const f of row) expect(NOTES).toContain(f);
  }
});

test('blooming plays the piano, without errors', async ({ page, lab }) => {
  await lab.open('/experiments/overgrown/', 'webgl');
  await page.getByRole('button', { name: 'Bloom' }).click(); // also turns sound on
  await expect(page.getByRole('button', { name: 'Sound', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lab-sound')).toHaveClass(/playing/);
});
