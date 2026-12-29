// Overgrown: planting, blooming, typing a word, sharing it, keyboard, touch, calm version.
import { test, expect } from './support/lab.js';
import { OLD, strokes } from '../../experiments/overgrown/year.js';

const URL = '/experiments/overgrown/';
const HELD = 'webgl&freeze&t=5';
const garden = (page) => page.evaluate(() => __lab.garden());

test('it grows green by itself; flowers open only where a hand has been', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  const before = await garden(page);
  expect(before.life).toBeGreaterThan(0.4);
  expect(before.open).toBe(0);
  expect(before.flowers).toBeGreaterThan(80);
  await page.mouse.move(280, 330);
  for (let i = 1; i <= 14; i++) {
    await page.mouse.move(280 + i * 14, 330 + (i % 2) * 40);
    await page.evaluate(() => __lab.frame(3));
  }
  await page.evaluate(() => __lab.frame(20));
  const after = await garden(page);
  expect(after.open).toBeGreaterThan(3);
  expect(after.open).toBeLessThan(after.flowers * 0.7);
});

test('typing plants a new word, puts it in the address and in the heading', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.getByRole('textbox', { name: 'Your word' }).fill('Afiniti');
  await expect.poll(async () => (await garden(page)).word).toBe('Afiniti');
  await expect(page.locator('#grown')).toHaveText('Afiniti');
  expect(new globalThis.URL(page.url()).searchParams.get('word')).toBe('Afiniti');
  expect((await garden(page)).open).toBe(0);
  await page.getByRole('button', { name: 'Bloom' }).click();
  await page.evaluate(() => __lab.frame(330)); // a short shower, then the wave
  const g = await garden(page);
  expect(g.open).toBeGreaterThan(g.flowers * 0.95);
  // Pressing it again: rain folds the flowers, then they open once more.
  await page.getByRole('button', { name: 'Bloom' }).click();
  await page.evaluate(() => __lab.frame(60));
  expect((await garden(page)).open).toBeLessThan(g.flowers * 0.2);
  await page.evaluate(() => __lab.frame(300));
  expect((await garden(page)).open).toBeGreaterThan(g.flowers * 0.95);
});

test('a shared address opens with its word; markup and long words are tamed', async ({ page, lab }) => {
  await lab.open(URL, `${HELD}&word=${encodeURIComponent('<b>Hello</b> wonderful')}`);
  const { word, extent } = await garden(page);
  expect(word).not.toMatch(/[<>/]/);
  expect([...word].length).toBeLessThanOrEqual(24);
  expect(await page.locator('#grown b').count()).toBe(0);
  expect(extent.left).toBeGreaterThan(-1280 / 720 / 2);
  expect(extent.right).toBeLessThan(1280 / 720 / 2);
});

test('the word fits the screen at every size', async ({ page, lab }) => {
  for (const [width, height] of [[1440, 900], [390, 664], [844, 390]]) {
    for (const word of ['I', 'Grow', 'MMMMMMMMMMMM', 'Happy New Year']) {
      await page.setViewportSize({ width, height });
      await lab.open(URL, `${HELD}&word=${word}`);
      const { extent } = await garden(page);
      expect(extent.left, `${word} ${width}`).toBeGreaterThan(-width / height / 2);
      expect(extent.right, `${word} ${width}`).toBeLessThan(width / height / 2);
    }
  }
});

test('keyboard: arrows move and plant', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.locator('#plot').focus();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => __lab.frame(20));
  }
  const { marker, open } = await garden(page);
  expect(await page.evaluate(([x, y]) => __lab.lifeAt(x, y), [marker.x, marker.y]) > 0.6 || open > 0).toBe(true);
});

test('touch: a sideways swipe plants; up and down is left to the page', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${URL}?webgl&freeze&t=5`);
  await page.waitForSelector('html[data-lab-ready="1"]', { state: 'attached' });
  await expect(page.locator('#plot')).toHaveCSS('touch-action', 'pan-y');
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 40, 265);
  for (let x = 60; x <= 350; x += 15) {
    await touch('touchMove', x, 265);
    await page.evaluate(() => __lab.frame(3));
  }
  await touch('touchEnd');
  await page.evaluate(() => __lab.frame(20));
  expect((await garden(page)).open).toBeGreaterThan(5);
  await ctx.close();
});

test('reduced motion: grown and still from the start; planting still works', async ({ page, lab }) => {
  const canvas = page.locator('canvas[data-lab-canvas]');
  await lab.open(URL, 'webgl&freeze&t=1&motion=reduce');
  const a = await canvas.screenshot();
  await page.evaluate(() => __lab.seek(6));
  expect((await canvas.screenshot()).equals(a)).toBe(true);
  await page.getByRole('button', { name: 'Bloom' }).click();
  await page.evaluate(() => __lab.frame(2));
  expect((await garden(page)).open).toBeGreaterThan(50);
});

test('Enter right after typing plants the new word and blooms it', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.getByRole('textbox', { name: 'Your word' }).click();
  await page.keyboard.type('Rose');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400); // longer than the typing pause
  await page.evaluate(() => __lab.frame(330));
  const g = await garden(page);
  expect(g.word).toBe('Rose');
  expect(g.open).toBeGreaterThan(g.flowers * 0.9);
});

test('holding still over the word brings rain; moving on brings the sun and opens the flowers', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.mouse.move(500, 330);
  await page.mouse.move(520, 340);
  await page.evaluate(() => __lab.frame(130));
  let g = await garden(page);
  expect(g.raining).toBe(true);
  expect(g.open).toBeLessThan(g.flowers * 0.2);
  await page.mouse.move(700, 120);
  await page.evaluate(() => __lab.frame(2));
  expect((await garden(page)).raining).toBe(false);
  await page.evaluate(() => __lab.frame(240));
  g = await garden(page);
  expect(g.open).toBeGreaterThan(g.flowers * 0.95);
  expect(g.rain).toBeLessThan(0.05);
});

test('a mouse left resting on the word gets one shower, not endless rain', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.mouse.move(500, 330);
  await page.mouse.move(520, 340);
  let showers = 0;
  let before = false;
  for (let i = 0; i < 40; i++) {
    await page.evaluate(() => __lab.frame(30)); // 20 s in all
    const { raining } = await garden(page);
    if (raining && !before) showers++;
    before = raining;
  }
  expect(showers).toBe(1);
  expect(before).toBe(false);
});

test('the words on the wall stay readable, in sun and in rain, at every size', async ({ page, lab }) => {
  test.setTimeout(120_000);
  const contrast = async (sel) => {
    const el = page.locator(sel);
    const clip = await el.boundingBox();
    const ink = await el.evaluate((e) => getComputedStyle(e).color.match(/[\d.]+/g).map(Number));
    await page.addStyleTag({ content: `${sel} { color: transparent !important; caret-color: transparent !important }` });
    const png = (await page.screenshot({ clip })).toString('base64');
    return page.evaluate(
      async ([data, ink]) => {
        const im = new Image();
        im.src = `data:image/png;base64,${data}`;
        await im.decode();
        const g = new OffscreenCanvas(im.width, im.height).getContext('2d');
        g.drawImage(im, 0, 0);
        const px = g.getImageData(0, 0, im.width, im.height).data;
        const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const all = [];
        for (let i = 0; i < px.length; i += 12) all.push(L(px[i], px[i + 1], px[i + 2]));
        all.sort((a, b) => a - b);
        const words = L(...ink) + 0.05;
        const at = (q) => all[Math.floor(all.length * q)] + 0.05;
        return words > 0.5 ? words / at(0.98) : at(0.02) / words; // light words by night, dark ones by day
      },
      [png, ink],
    );
  };
  for (const [width, height] of [[1440, 900], [390, 664]]) {
    for (const [wet, sun] of [[false, 0.3], [true, 0.3], [false, 0], [false, 0.64], [true, 0.64], [false, 0.7], [true, 0.71], [false, 0.73], [true, 0.76], [false, 1], [true, 1]]) {
      await page.setViewportSize({ width, height });
      await lab.open(URL, HELD);
      if (sun !== 0.3) await page.evaluate((d) => (__lab.sun(d), __lab.frame(260)), sun);
      if (wet) await page.evaluate(() => (__lab.rain(), __lab.frame(70)));
      for (const sel of ['#lead', '.foot p']) expect(await contrast(sel), `${sel} ${width} ${wet ? 'rain' : 'dry'} at ${sun}`).toBeGreaterThan(4.5);
    }
  }
});

test('turning the phone while typing lays the garden out again', async ({ page, lab }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await lab.open(URL, HELD);
  await page.getByRole('textbox', { name: 'Your word' }).focus();
  await page.setViewportSize({ width: 664, height: 390 });
  await expect.poll(async () => (await garden(page)).extent.right).toBeGreaterThan(0.45);
});

test('the top bar stays readable over the bright wall', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  for (const sel of ['.lab-back', '.lab-credit']) {
    const ratio = await page.locator(sel).evaluate((el) => {
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const nums = (c) => c.match(/[\d.]+/g).map(Number);
      const [r, g, b, a] = nums(getComputedStyle(el.closest('.lab-group')).backgroundColor);
      const over = [r, g, b].map((v) => v * a + 255 * (1 - a)); // worst case: pure white behind the bar
      return (L(nums(getComputedStyle(el).color)) + 0.05) / (L(over) + 0.05);
    });
    expect(ratio, sel).toBeGreaterThan(4.5);
  }
});

test('rain wets the wall, which then dries again', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  expect((await garden(page)).soak).toBe(0);
  await page.evaluate(() => __lab.rain());
  await page.evaluate(() => __lab.frame(80));
  expect((await garden(page)).soak).toBeGreaterThan(0.2);
  await page.evaluate(() => __lab.frame(400));
  expect((await garden(page)).soak).toBe(0);
});

test('the sun: a slider with four moments; dragging the sky moves it too; it returns on a replay', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  const sun = page.getByRole('slider', { name: 'Time of day' });
  await expect(sun).toHaveAttribute('aria-valuetext', 'Afternoon');
  await sun.focus();
  await page.keyboard.press('ArrowRight');
  await expect(sun).toHaveAttribute('aria-valuetext', 'Sunset');
  await page.keyboard.press(']');
  await expect(sun).toHaveAttribute('aria-valuetext', 'Night');
  await page.evaluate(() => __lab.frame(260));
  expect((await garden(page)).day).toBeCloseTo(1, 1);
  // Drag the empty sky back to the left: it settles at the nearest moment.
  const { width } = page.viewportSize();
  await page.mouse.move(width * 0.75, 110);
  await page.mouse.down();
  await page.mouse.move(width * 0.4, 112, { steps: 5 });
  await page.mouse.up();
  await expect(sun).toHaveAttribute('aria-valuetext', 'Afternoon');
  await page.evaluate(() => __lab.sun(1));
  await page.evaluate(() => __lab.frame(60));
  await page.evaluate(() => __lab.seek(5));
  expect((await garden(page)).day).toBe(0.3);
});

test('the words are dark or light at every hour, never in between', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.evaluate(() => __lab.sun(1));
  for (let i = 0; i < 40; i++) {
    await page.evaluate(() => __lab.frame(5));
    const [r] = await page.locator('#lead').evaluate((e) => getComputedStyle(e).color.match(/\d+/g).map(Number));
    expect(r < 50 || r > 235, `red ${r}`).toBe(true);
  }
});

test('fireflies come out at night and pulse slowly, never flashing', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await page.evaluate(() => (__lab.sun(1), __lab.frame(260)));
  const light = [];
  for (let i = 0; i < 24; i++) {
    light.push(await page.evaluate(() => __lab.fireflies()));
    await page.evaluate(() => __lab.frame(5));
  }
  expect(Math.max(...light.flat())).toBeGreaterThan(0.6);
  // One insect: at most one rise a second (12 samples).
  const one = light.map((l) => l[0]);
  let turns = 0;
  for (let i = 2; i < one.length; i++) if ((one[i] - one[i - 1]) * (one[i - 1] - one[i - 2]) < 0) turns++;
  expect(turns).toBeLessThanOrEqual(4);
});

const inBloom = async (page) => {
  await page.evaluate(() => __lab.bloom());
  await page.evaluate(() => __lab.frame(330));
  await page.evaluate(() => __lab.frame(200));
};
const meadow = (page) => page.evaluate(() => __lab.meadow());
const toScreen = (page, q) => page.evaluate(([x, y]) => __lab.toScreen(x, y), [q.x, q.y]);

test('a dandelion grows after the bloom; a quick hand blows it, and seeds become flowers', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  expect((await meadow(page)).clock).toBeNull();
  await inBloom(page);
  const before = await meadow(page);
  expect(before.clock.grow).toBeGreaterThan(0.9);
  const [x, y] = await toScreen(page, before.clock);
  // Slowly past it: nothing. Fast: it lets go.
  for (let i = 0; i <= 10; i++) {
    await page.mouse.move(x + 20 - i * 4, y);
    await page.evaluate(() => __lab.frame(2));
  }
  expect((await meadow(page)).clock.blown).toBe(0);
  for (let i = 0; i <= 8; i++) {
    await page.mouse.move(x + 90 - i * 24, y);
    await page.evaluate(() => __lab.frame(1));
  }
  expect((await meadow(page)).clock.blown).toBeGreaterThan(0);
  await page.mouse.move(5, 700);
  await page.evaluate(() => __lab.frame(520));
  const after = await meadow(page);
  expect(after.flowers.length).toBeGreaterThan(before.flowers.length + 10);
  expect(after.clock).toBeNull();
});

test('a flower can be picked and put down anywhere, but never on the words', async ({ page, lab }) => {
  await lab.open(URL, HELD);
  await inBloom(page);
  const { flowers } = await meadow(page);
  const i = flowers.findIndex((f) => f.open);
  const [x, y] = await toScreen(page, { x: flowers[i].x, y: flowers[i].y + 0.012 });
  const words = await page.locator('.foot p').boundingBox();
  await page.mouse.move(x, y);
  await page.evaluate(() => __lab.frame(1));
  await page.mouse.down();
  await page.mouse.move(x + 25, y);
  await page.evaluate(() => __lab.frame(2));
  expect((await meadow(page)).held).not.toBeNull();
  await page.mouse.move(words.x + words.width / 2, words.y - 10, { steps: 3 });
  await page.evaluate(() => __lab.frame(60));
  await page.mouse.move(words.x + words.width / 2, words.y + 5);
  await page.mouse.up();
  const end = await meadow(page);
  expect(end.held).toBeNull();
  expect(end.flowers.length).toBe(flowers.length);
  const moved = end.flowers.findIndex((f, k) => Math.hypot(f.x - flowers[k].x, f.y - flowers[k].y) > 0.1);
  const [, down] = await toScreen(page, end.flowers[moved]);
  const tools = await page.locator('.tools').boundingBox();
  expect(down).toBeLessThan(tools.y + 2);
});

test('long words break into lines when that makes the letters bigger, clear of the words above and below', async ({ page, lab }) => {
  for (const [width, height, lines] of [[1440, 900, 2], [390, 664, 3]]) {
    await page.setViewportSize({ width, height });
    await lab.open(URL, `${HELD}&word=${encodeURIComponent('Happy New Year')}`);
    const { word, extent } = await garden(page);
    expect(word).toBe('Happy New Year');
    // One line would be under 0.11 (desktop) and 0.06 (phone) of the screen's height.
    expect(extent.size).toBeGreaterThan(lines === 2 ? 0.2 : 0.12);
    const top = (await toScreen(page, { x: 0, y: extent.y + extent.tall * 0.365 }))[1];
    const low = (await toScreen(page, { x: 0, y: extent.y - extent.tall * 0.365 }))[1];
    const lead = await page.locator('#lead').boundingBox();
    const tools = await page.locator('.tools').boundingBox();
    expect(top).toBeGreaterThan(lead.y + lead.height);
    expect(low).toBeLessThan(tools.y);
    // The whole text shows in its box.
    expect(await page.locator('#word').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  }
});

test('the old year turns into the new one at night: moss draws back, fireflies write it, it grows at sunrise', async ({ page, lab }) => {
  const next = String(+OLD + 1);
  await lab.open(URL, `${HELD}&word=${OLD}`);
  await inBloom(page);
  // In bloom, left alone: the sun goes down by itself.
  let turn = null;
  for (let i = 0; i < 60 && !turn; i++) {
    await page.evaluate(() => __lab.frame(20));
    turn = await page.evaluate(() => __lab.turn());
  }
  expect(turn).not.toBeNull();
  await page.evaluate(() => __lab.frame(395));
  const dark = await garden(page);
  expect(dark.word).toBe(OLD);
  expect(dark.life).toBe(0);
  expect((await page.evaluate(() => __lab.turn())).rise).toBe(0);
  await page.evaluate(() => __lab.frame(720));
  const day = await garden(page);
  expect(day.word).toBe(next);
  expect(day.day).toBe(0);
  expect(day.open).toBeGreaterThan(day.flowers * 0.9);
  await expect(page.locator('#word')).toHaveValue(next);
  await expect(page.locator('#grown')).toHaveText(next);
});

test('typing another word during the turn of the year simply plants that word', async ({ page, lab }) => {
  await lab.open(URL, `${HELD}&word=${OLD}`);
  await page.evaluate(() => (__lab.sun(1), __lab.frame(420)));
  expect(await page.evaluate(() => __lab.turn())).not.toBeNull();
  await page.locator('#word').fill('Moss');
  await expect.poll(async () => (await garden(page)).word).toBe('Moss');
  await page.evaluate(() => __lab.frame(200));
  expect(await page.evaluate(() => __lab.turn())).toBeNull();
  expect((await garden(page)).life).toBeGreaterThan(0.3);
});

test('every digit can be written in points of light', () => {
  const { points } = strokes('0123456789', 400);
  expect(points).toHaveLength(400);
  for (const q of points) expect(Number.isFinite(q.x) && Math.abs(q.y) <= 0.56).toBe(true);
});

test('a phone on its side: every word stays clear of the bar and of its own controls', async ({ page, lab }) => {
  for (const [width, height] of [[568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    for (const word of ['2026', 'Hold on tight', 'Héllo wörld']) {
      await lab.open(URL, `${HELD}&word=${encodeURIComponent(word)}`);
      const { top, bottom, bar, tools, day } = await page.evaluate(() => {
        const { extent } = __lab.garden();
        const half = (extent.tall * 0.73) / 2;
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        return { top: __lab.toScreen(0, extent.y + half)[1], bottom: __lab.toScreen(0, extent.y - half)[1], bar: box('.lab-group').bottom, tools: box('.tools'), day: box('.day') };
      });
      expect(top, `${word} under the bar`).toBeGreaterThan(bar);
      expect(bottom, `${word} over the controls`).toBeLessThan(Math.min(tools.top, day.top) + 6);
      expect(day.right, 'the sun beside the word').toBeLessThan(tools.left);
    }
  }
});

test('one very long word is cut into rows on a narrow screen, with its true width known', async ({ page, lab }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const word of ['MMMMMMMMMMMMMMMMMMMMMMMM', 'abcdefghijklmnopqrstuvwx']) {
    await lab.open(URL, `${HELD}&word=${word}`);
    const { extent } = await garden(page);
    expect(extent.size * 568).toBeGreaterThan(30);
    expect(extent.right - extent.left).toBeGreaterThan(0.3);
    expect(extent.left).toBeLessThan(0);
  }
});

test('reduced motion: Bloom brings the new year at once, by day', async ({ page, lab }) => {
  await lab.open(URL, 'webgl&freeze&t=1&motion=reduce&word=2026');
  await page.getByRole('button', { name: 'Bloom' }).click();
  await page.evaluate(() => __lab.frame(200));
  const g = await garden(page);
  expect(g.word).toBe('2027');
  expect(g.day).toBeLessThan(0.5);
  expect(g.open).toBeGreaterThan(g.flowers * 0.95);
});
