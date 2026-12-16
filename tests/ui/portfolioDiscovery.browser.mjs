import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const settle = page => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});
const fit = async (page, javaScriptEnabled) => {
  if (javaScriptEnabled) await settle(page);
  else await page.waitForLoadState();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, page.url() + ' overflow: ' + overflow);
};

async function exercise(width, javaScriptEnabled) {
  const mobile = width < 700;
  const page = await browser.newPage({
    viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile,
    colorScheme: mobile ? 'dark' : 'light', javaScriptEnabled, reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  page.setDefaultTimeout(5500);
  const activate = async link => {
    const href = new URL(await link.getAttribute('href'), page.url()).href;
    if (mobile) await link.tap();
    else await link.press('Enter');
    await page.waitForURL(href);
    await fit(page, javaScriptEnabled);
  };
  try {
    await page.goto(origin + '/notes/');
    await fit(page, javaScriptEnabled);
    await activate(page.locator('.index-jumps a[href="#start-reading"]'));
    const titleTop = await page.locator('#start-reading h2').evaluate(el => el.getBoundingClientRect().top);
    assert.ok(titleTop >= 0 && titleTop < 300, 'anchor must land on screen: ' + titleTop);
    await activate(page.locator('#start-reading a').first());
    await page.goBack();
    await page.waitForURL(origin + '/notes/#start-reading');
    await activate(page.locator('.index-jumps a[href="/notes/archive/"]'));
    const input = page.locator('#archive-terms');
    const rows = page.locator('.archive-note-row:visible');
    const total = await rows.count();
    assert.ok(total > 1);
    if (javaScriptEnabled) {
      await input.fill('Ｃ　指针');
      assert.ok(await rows.locator('a[href="/notes/c-pointers/"]').count());
      assert.ok((await rows.count()) < total);
      await input.fill('约束与约束反力');
      assert.equal(await rows.count(), 1);
      assert.equal(await rows.locator('h4 a').getAttribute('href'), '/notes/constraints-reactions/');
      // Full-text search is separate, and must preserve the local title/tag filter.
      await input.press('Control+k');
      await page.locator('[data-search-dialog][open]').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('[data-search-dialog]').waitFor({ state: 'hidden' });
      assert.equal(await input.inputValue(), '约束与约束反力');
      assert.equal(await rows.count(), 1);
      await input.fill('no-such-public-note-zzzz');
      assert.equal(await rows.count(), 0);
      assert.match(await page.locator('.archive-tools [role=status]').textContent(), /No matching notes/);
      await page.locator('.archive-tools button').click();
      assert.equal(await rows.count(), total);
      assert.equal(await input.evaluate(el => document.activeElement === el), true);
    } else {
      assert.equal(await input.isVisible(), false);
      assert.equal(total, await page.locator('.archive-note-row').count());
    }
    await activate(page.locator('.archive-categories a').last());
    await page.goto(origin + '/projects/');
    await activate(page.locator('.index-jumps a').first());
    const first = page.locator('.project-card h3 a').first();
    const firstRoute = await first.getAttribute('href');
    await activate(first);
    await activate(page.locator('.project-neighbors a[rel=next]'));
    await activate(page.locator('.project-neighbors a[rel=prev]'));
    assert.equal(new URL(page.url()).pathname, firstRoute);
    assert.deepEqual(errors, []);
    console.log('Discovery and round trips passed:', { width, javaScriptEnabled, total });
  } finally {
    await page.close();
  }
}

try {
  await exercise(1440, true);
  await exercise(390, true);
  await exercise(320, false);
} finally {
  await browser.close();
}
