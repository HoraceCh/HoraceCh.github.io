import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';

const measure = page => page.evaluate(async () => {
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const rect = selector => document.querySelector(selector).getBoundingClientRect();
  const { x, y, width, height } = rect('.hc-header__brand');
  return {
    home: [x, y, width, height],
    top: rect('main').top,
    titleHeight: rect('main h1').height,
    fallback: [...document.fonts].some(f => f.family.includes('Instrument Fallback') && f.status === 'loaded'),
  };
});

try {
  for (const width of [1920, 390, 320]) {
    let home;
    for (const route of ['/', '/about/', '/notes/', '/projects/']) {
      const page = await browser.newPage({
        viewport: { width, height: 900 }, isMobile: width < 700, hasTouch: width < 700,
      });
      const gate = Promise.withResolvers();
      await page.route('**/*', async intercepted => {
        if (['script', 'font'].includes(intercepted.request().resourceType())) await gate.promise;
        await intercepted.continue();
      });
      const label = width + 'px ' + route;
      try {
        await page.goto(origin + route, { waitUntil: 'commit' });
        await page.locator('main h1').waitFor({ state: 'visible', timeout: 5000 });
        const before = await measure(page);
        gate.resolve();
        await page.waitForLoadState('load');
        await page.evaluate(() => document.fonts.ready);
        const after = await measure(page);
        home ??= after.home;
        assert.deepEqual(after.home, home, 'consistent Home link across routes: ' + label);
        assert.deepEqual(before.home, after.home, 'stable Home link before scripts: ' + label);
        assert.equal(before.top, after.top, 'stable header reservation: ' + label);
        if (route === '/' && before.fallback) {
          assert.equal(before.titleHeight, after.titleHeight, 'name must not rewrap on font load: ' + label);
        }
      } finally {
        gate.resolve();
        await page.close();
      }
    }
    console.log('Home link and cold header reservation passed:', { width, home });
  }
} finally {
  await browser.close();
}
