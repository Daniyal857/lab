// The frame-rate graph is for us: on previews, never on the public site unless asked for.
import { test, expect } from './support/lab.js';

const PATH = '/experiments/light-harp/';
const chip = (page) => page.getByRole('button', { name: 'Frame rate' });

test('on a preview, a chip beside Theory opens the graph', async ({ page, lab }) => {
  await lab.open(PATH, 'webgl');
  await expect(chip(page)).toHaveText(/^\d+ fps$/);
  await chip(page).click();
  const panel = page.getByRole('region', { name: 'Frame rate details' });
  await expect(panel).toContainText(/\d+ fps, slowest moments \d+ fps/);
  await expect(panel).toContainText('WebGL 2');
  await chip(page).click();
  await expect(panel).toBeHidden();
});

test('visitors of the public site or any other address never see it, unless they ask', async ({ page, baseURL }) => {
  await page.route(/^https:\/\/(someone\.github\.io|lab\.example\.com)\//, async (route) => {
    const u = new globalThis.URL(route.request().url());
    const r = await fetch(new globalThis.URL(u.pathname, baseURL));
    await route.fulfill({ status: r.status, contentType: r.headers.get('content-type') ?? undefined, body: Buffer.from(await r.arrayBuffer()) });
  });
  for (const [host, query, count] of [['someone.github.io', '?webgl', 0], ['lab.example.com', '?webgl', 0], ['someone.github.io', '?webgl&fps', 1]]) {
    await page.goto(`https://${host}${PATH}${query}`);
    await page.waitForSelector('html[data-lab-ready]', { state: 'attached', timeout: 40000 });
    await expect(chip(page)).toHaveCount(count);
  }
});

for (const [slug, moments] of [['light-harp', ['Still', 'Moving']], ['break-the-ice', ['Breathing', 'Writing in fog']], ['overgrown', ['Rain', 'Bloom']]]) {
  test(`${slug}: the speed test plays by itself and gives a result for each moment`, async ({ page, lab, context }) => {
    test.setTimeout(120_000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await lab.open(`/experiments/${slug}/`, 'webgl');
    await chip(page).click();
    await page.getByRole('button', { name: 'Speed test' }).click();
    await expect(page.locator('.lab-meter-text')).toContainText(/1 of \d: Still/);
    const again = page.getByRole('button', { name: 'Test again' });
    await expect(again).toBeEnabled({ timeout: 90_000 });
    for (const m of moments) await expect(page.getByRole('row', { name: new RegExp(`^${m} \\d+ \\d+$`) })).toBeVisible();
    await page.getByRole('button', { name: 'Copy these numbers' }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('speed test');
    expect(text).toMatch(new RegExp(`${moments[0]}: \\d+ fps, slowest moments \\d+ fps, longest frame \\d+ ms`));
  });
}
