import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const url = origin + '/notes/statics/';
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function inspect(viewport, touch) {
  const page = await browser.newPage({
    viewport, hasTouch: touch, reducedMotion: 'reduce', colorScheme: touch ? 'dark' : 'light',
  });
  await page.goto(url);
  const open = page.locator('[data-diagram-open="mermaid"]').first();
  if (touch) await open.tap();
  else await open.press('Enter');
  const controls = page.locator('.dr-controls button');
  const img = page.locator('.dr-container .pswp__img:not(.pswp__img--placeholder)');
  await img.waitFor();
  if (!touch) {
    await page.keyboard.press('Shift+Tab');
    assert.ok(await controls.nth(1).evaluate(el =>
      document.activeElement === el && getComputedStyle(el).outlineStyle !== 'none'));
  }
  const bounds = () => img.evaluate(el => {
    const frame = el.closest('.dr-container').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return [r.left - frame.left, r.top - frame.top, frame.right - r.right, frame.bottom - r.bottom];
  });
  for (const size of touch ? [portrait, landscape, portrait] : [viewport]) {
    await page.setViewportSize(size);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await controls.first().click();
    const fit = await bounds();
    const visible = await img.evaluate(el => {
      // A stable gutter can shrink the root box without changing clientWidth.
      const root = document.documentElement.getBoundingClientRect();
      const close = document.querySelector('.dr-controls button:last-child');
      return [el, el.closest('.dr-container'), close].every(node => {
        const r = node.getBoundingClientRect();
        return r.left >= root.left - 1 && r.top >= -1 && r.right <= root.right + 1 && r.bottom <= innerHeight + 1;
      });
    });
    assert.ok(visible, 'Fit image, mount and Close must clear the scrollbar gutter');
    assert.ok(fit.every(n => n >= -1) && Math.min(...fit) <= 1, 'Fit bounds ' + fit);
    await controls.nth(1).click();
    if (!touch) {
      const drift = await img.evaluate(async el => {
        const before = el.getBoundingClientRect();
        const clientX = before.left + before.width / 2;
        const clientY = before.top + before.height / 2;
        el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, clientX, clientY, deltaY: -250 }));
        await new Promise(resolve => requestAnimationFrame(resolve));
        const after = el.getBoundingClientRect();
        return [after.width / before.width, after.top + after.height / 2 - clientY];
      });
      assert.ok(drift[0] > 1 && Math.abs(drift[1]) <= 1, 'wheel pivot ' + drift);
      await controls.nth(1).click();
    }
    const top = (await bounds())[1];
    await page.keyboard.press('ArrowDown');
    assert.equal(top - (await bounds())[1], 80, 'one native pan per key');
    for (const [key, edge] of [['ArrowDown', 3], ['ArrowUp', 1], ['ArrowRight', 2], ['ArrowLeft', 0]]) {
      for (let n = 0; n < 22 && (await bounds())[edge] < -1; n++) await page.keyboard.press(key);
      assert.ok((await bounds())[edge] >= -1, key + ' edge is unreachable');
    }
  }
  await page.keyboard.press('Escape');
  await page.locator('.dr-dialog').waitFor({ state: 'detached' });
  assert.ok(await open.evaluate(el => document.activeElement === el));
  await page.close();
}

try {
  await inspect({width: 1280, height: 800}, false);
  await inspect(portrait, true);
  const page = await browser.newPage({ javaScriptEnabled: false, colorScheme: 'dark', viewport: portrait });
  await page.goto(url);
  const image = page.locator('[data-diagram-image]').first();
  await image.scrollIntoViewIfNeeded();
  await image.evaluate(el => el.decode());
  assert.equal(await image.evaluate(el => el.currentSrc), await page.locator('.dr-open').first().evaluate(el => el.href));
  for (const slug of ['000', 'circular-linked-list']) {
    await page.goto(origin + '/notes/' + slug + '/');
    assert.ok(await page.locator('details.dr-source[open] pre').first().isVisible());
  }
} finally {
  await browser.close();
}
