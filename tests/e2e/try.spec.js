// "Try this": says what you can do, and shows it, without hiding the experiment.
import { test, expect } from './support/lab.js';

const opener = (page) => page.getByRole('button', { name: 'Try this' });
const card = (page) => page.getByRole('region', { name: 'Things to try' });

for (const slug of ['break-the-ice', 'overgrown', 'light-harp']) {
  test(`${slug}: the card opens, every "Show me" does something, and Esc closes it`, async ({ page, lab }) => {
    await lab.open(`/experiments/${slug}/`, 'webgl');
    await expect(card(page)).toBeHidden();
    await opener(page).click();
    await expect(card(page)).toBeVisible();
    const names = await card(page).locator('li[data-show]').evaluateAll((all) => all.map((li) => li.dataset.show));
    expect(names.length).toBeGreaterThan(0);
    expect(await page.evaluate((all) => all.filter((n) => typeof __lab.show[n] !== 'function'), names)).toEqual([]);
    for (const b of await card(page).getByRole('button', { name: /^Show me/ }).all()) await b.click();
    await expect(card(page)).toBeVisible();
    await opener(page).focus();
    await page.keyboard.press('Escape');
    await expect(card(page)).toBeHidden();
    await page.keyboard.press('?');
    await expect(card(page)).toBeVisible();
    await page.getByRole('button', { name: 'Theory' }).click();
    await expect(card(page)).toBeHidden();
  });
}

test('"Breathe on it" from the card fogs the window', async ({ page, lab }) => {
  await lab.open('/experiments/break-the-ice/', 'webgl');
  await opener(page).click();
  await page.getByRole('button', { name: 'Show me: Breathe on it' }).click();
  await expect.poll(() => page.evaluate(() => __lab.fog()), { timeout: 30_000 }).toBeGreaterThan(0.05);
});

for (const width of [320, 390]) {
  test(`phone ${width}: the bar fits, and the card steps aside when it shows something`, async ({ page, lab }) => {
    await page.setViewportSize({ width, height: 640 });
    await lab.open('/experiments/break-the-ice/', 'webgl');
    expect(await page.evaluate(() => document.querySelector('.lab-bar').scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const box = await page.getByRole('button', { name: 'Theory' }).boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await opener(page).click();
    await page.getByRole('button', { name: 'Show me: Knock' }).click();
    await expect(card(page)).toBeHidden();
  });
}

test('easy to hit, and it speaks of clicks on a mouse and taps on a touch screen', async ({ page, lab, browser }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await lab.open('/experiments/break-the-ice/', 'webgl');
  await opener(page).click();
  await expect(card(page)).toContainText(/Click twice/, { useInnerText: true });
  await expect(card(page)).not.toContainText(/Tap twice/, { useInnerText: true });
  // The headline stays in full view beside the card.
  const words = await page.locator('#words h2').evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; });
  expect(words).toBeLessThanOrEqual((await card(page).boundingBox()).x);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const phone = await ctx.newPage();
  await phone.goto('/experiments/break-the-ice/?webgl');
  await phone.waitForSelector('html[data-lab-ready]', { state: 'attached' });
  await opener(phone).tap();
  await expect(card(phone)).toContainText(/Tap twice/, { useInnerText: true });
  // A finger landing 21 px from the middle still counts.
  const small = await phone.evaluate(() => [...document.querySelectorAll('.lab-try, .lab-try-card .x, .lab-try-card .show')].filter((b) => {
    const r = b.getBoundingClientRect();
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    return [[0, -21], [0, 21]].some(([i, j]) => !b.contains(document.elementFromPoint(x + i, y + j)));
  }).length);
  expect(small).toBe(0);
  await ctx.close();
});

test('the card and the frame-rate panel never cover each other, also when ?fps opened the panel', async ({ page, lab }) => {
  await lab.open('/experiments/light-harp/', 'webgl&fps');
  const panel = page.getByRole('region', { name: 'Frame rate details' });
  await expect(panel).toBeVisible();
  await opener(page).click();
  await expect(card(page)).toBeVisible();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Frame rate' }).click();
  await expect(panel).toBeVisible();
  await expect(card(page)).toBeHidden();
});

test('"Show me" leaves nothing behind, and a hand over the card does not reach the ice', async ({ page, lab }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await lab.open('/experiments/break-the-ice/', 'webgl');
  await page.waitForTimeout(2500);
  await opener(page).click();
  await page.getByRole('button', { name: 'Show me: Wipe the ice' }).click();
  await page.waitForTimeout(3500);
  const box = await card(page).boundingBox();
  const ice = (x, y) => page.evaluate(([x, y]) => __lab.ice(x / innerHeight, 1 - y / innerHeight), [x, y]);
  const between = [box.x - 90, box.y + box.height + 60];
  const under = [box.x + box.width / 2, box.y + 40];
  const before = [await ice(...between), await ice(...under)];
  expect(before[0]).toBeGreaterThan(0.4);
  await page.mouse.move(under[0], under[1]);
  await page.mouse.move(under[0] + 30, under[1] + 5, { steps: 6 });
  await page.waitForTimeout(700);
  expect(await ice(...between)).toBeGreaterThan(before[0] - 0.1);
  expect(await ice(...under)).toBeGreaterThan(before[1] - 0.1);
});
