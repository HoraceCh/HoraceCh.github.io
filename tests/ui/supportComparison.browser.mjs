import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const route = origin + '/notes/free-body-diagrams/';
const ui = { viewport: { width: 320, height: 480 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' };
const pause = page => page.waitForTimeout(120);

try {
  const page = await browser.newPage(ui);
  const cdp = await page.context().newCDPSession(page);
  const drag = async (x0, y0, x1, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }],
      });
      await page.waitForTimeout(18);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pause(page);
  };
  await page.goto(route);
  const slider = page.getByRole('slider');
  await slider.waitFor();
  const value = async () => Number(await slider.getAttribute('aria-valuenow'));
  await page.locator('.hc-compare-controls [data-split="0"]').tap();
  assert.equal(await value(), 0);
  await slider.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const b = await slider.boundingBox();
  const cy = b.y + b.height / 2;
  await drag(b.x + Math.max(5, b.width * .04), cy, b.x + b.width * .80, cy);
  assert.ok(await value() >= 75, 'horizontal touch drag compares both figures');
  const prior = await value();
  const y = await page.evaluate(() => window.scrollY);
  const mid = b.x + b.width / 2;
  await drag(mid, cy + 12, mid, cy - 85);
  assert.ok(await page.evaluate(() => window.scrollY) > y + 35, 'vertical touch scrolls the article');
  assert.equal(await value(), prior, 'vertical touch never changes the chosen split');
  await slider.press('Home');
  assert.equal(await value(), 0);
  await slider.press('ArrowRight');
  assert.equal(await value(), 5);
  await slider.press('End');
  assert.equal(await value(), 100);
  await page.close();

  const staticPage = await browser.newPage({ ...ui, javaScriptEnabled: false });
  await staticPage.goto(route);
  for (const name of ['结构：', '自由体图：']) {
    assert.equal(await staticPage.getByRole('img', { name: new RegExp('^' + name) }).count(), 1);
    assert.ok(await staticPage.getByRole('img', { name: new RegExp('^' + name) }).isVisible());
  }
  await staticPage.close();
  console.log('Comparison drag, scroll, keyboard, presets and static fallback passed');
} finally {
  await browser.close();
}
