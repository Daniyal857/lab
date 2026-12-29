// Every <canvas> must be either decorative (aria-hidden="true") or an image with a name
// (role="img" + aria-label/labelledby). Covers extra 2D canvases, not only the WebGL one.
import { test, expect } from './support/lab.js';
import { experiments } from './support/manifest.js';

async function canvasProblems(page) {
  return page.locator('canvas').evaluateAll((els) =>
    els
      .map((c, i) => {
        const hidden = c.closest('[aria-hidden="true"]') !== null;
        const named = c.getAttribute('role') === 'img' &&
          !!(c.getAttribute('aria-label')?.trim() || c.getAttribute('aria-labelledby'));
        return hidden || named ? null : `canvas #${i} (${c.className || 'no class'}${c.dataset.labCanvas !== undefined ? ', data-lab-canvas' : ''})`;
      })
      .filter(Boolean),
  );
}

test('gallery: every canvas is aria-hidden or a named image', async ({ page, lab }) => {
  await lab.open('/');
  expect(await canvasProblems(page)).toEqual([]);
});

for (const exp of experiments) {
  for (const [params, ready] of [['webgl&freeze&t=2', '1'], ['nogl', 'fallback']]) {
    test(`${exp.slug} ?${params}: every canvas is aria-hidden or a named image`, async ({ page, lab }) => {
      await lab.open(exp.path, params, { ready: [ready] });
      expect(await canvasProblems(page)).toEqual([]);
    });
  }
}

// The calm-version note: it can be closed, covers no control on a phone, and its link stays in the Theory drawer.
for (const slug of ['break-the-ice', 'light-harp', 'overgrown']) test(`${slug}: the reduced-motion note is never in the way`, async ({ page }) => {
  for (const [width, height] of [[390, 664], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`/experiments/${slug}/?webgl&freeze&t=1&motion=reduce`);
    await page.waitForFunction(() => document.documentElement.dataset.labReady === '1', null, { timeout: 60_000 });
    const covered = await page.evaluate(() => {
      const n = document.querySelector('.lab-note').getBoundingClientRect();
      return [...document.querySelectorAll('button, input, a[href]')].filter((e) => {
        if (e.closest('.lab-note, .lab-theory, .lab-try-card') || !e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) return false;
        const r = e.getBoundingClientRect();
        return r.width > 2 && r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top;
      }).map((e) => e.id || e.className || e.textContent);
    });
    expect(covered, `${slug} at ${width}`).toEqual([]);
    await page.getByRole('button', { name: 'Close this note' }).click();
    await expect(page.locator('.lab-note')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Theory' })).toBeFocused();
    await page.getByRole('button', { name: 'Theory' }).click();
    await expect(page.locator('.lab-calm').getByRole('link', { name: 'Play full version' })).toBeVisible();
  }
});
