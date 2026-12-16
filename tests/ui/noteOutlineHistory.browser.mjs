import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

try {
  for (const [mobile, index] of [[false, 2], [true, 2], [true, 9]]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 780 } : { width: 1366, height: 768 },
      isMobile: mobile, hasTouch: mobile,
    });
    page.setDefaultTimeout(5000);
    await page.goto(origin + '/notes/constraints-reactions/');
    await page.evaluate(() => document.fonts.ready);
    await settle(page);
    const summary = page.locator('[data-mobile-note-outline] summary');
    if (mobile) await summary.tap();
    const links = page.locator('[data-note-outline] a:visible');
    const source = links.nth(index);
    if (index === 9) await source.evaluate(link => link.scrollIntoView({ block: 'center' }));
    const hash = await source.evaluate(link => link.hash);
    const heading = page.locator('h2:focus, h3:focus');
    await source.focus();
    const start = await page.evaluate(() => scrollY);
    await page.keyboard.press('Enter');
    await heading.waitFor();
    await settle(page);
    assert.equal(new URL(page.url()).hash, hash);
    const reading = await page.evaluate(() => scrollY);
    assert.ok(reading > start);
    await page.goBack();
    await settle(page);
    assert.equal(new URL(page.url()).hash, '');
    assert.ok(await (mobile ? summary : source).evaluate(el => el === document.activeElement));
    if (index === 9) {
      assert.ok(await summary.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.top >= document.querySelector('[data-header]').getBoundingClientRect().bottom &&
          rect.bottom <= innerHeight;
      }), 'a clipped summary is revealed after a long mobile outline collapses');
    } else {
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - start) < 3);
    }
    if (!mobile) {
      await page.keyboard.press('Tab');
      assert.ok(await links.nth(3).evaluate(el => el === document.activeElement));
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - start) < 3);
    }
    await page.goForward();
    await settle(page);
    assert.equal(new URL(page.url()).hash, hash);
    assert.equal(await heading.getAttribute('id'), decodeURIComponent(hash.slice(1)));
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - reading) < 3);
    console.log('Outline keyboard, Back and Forward passed:', { mobile, start, reading });
    await page.close();
  }
} finally {
  await browser.close();
}
