import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// Cold recovery and genuine BFCache admission are distinct, observable journeys.
const coldHistory = process.env.WEBSITE_HISTORY_MODE === 'cold';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  // Playwright normally disables the cache whose restoration we need to test.
  ignoreDefaultArgs: coldHistory ? [] : ['--disable-back-forward-cache'],
});
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const settle = page => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});
const newsTop = page => page.locator('#recent-news').evaluate(node => node.getBoundingClientRect().top);
const resize = async (page, width, height) => {
  await page.setViewportSize({ width, height });
  await settle(page);
};

async function testScroll(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 710 } : { width: 1366, height: 714 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
  });
  await page.goto(origin);
  await settle(page);
  if (!mobile) {
    const trace = () => page.locator('.plotter-stage [data-trace]').first().getAttribute('stroke-dasharray');
    await page.evaluate(() => scrollTo(0, 310));
    await settle(page);
    const before = await trace();
    assert.ok(parseFloat(before) > 0 && parseFloat(before) < 1000);
    await resize(page, 1366, 712);
    assert.equal(await trace(), before, 'a tiny height change must not complete the drawing');
    await resize(page, 1366, 768);
  }
  await page.locator('.plotter-cue a').click();
  await settle(page);
  const start = await newsTop(page);
  assert.ok(start > 70 && start < 150, 'Skip drawing reaches Recent News');
  const sizes = mobile ? [[932, 430], [390, 710]]
    : [[1366, 688], [1366, 510], [1366, 768], [1024, 768], [1910, 1080], [1366, 768]];
  for (const [width, height] of sizes) {
    await resize(page, width, height);
    assert.ok(Math.abs(await newsTop(page) - start) < 3, 'reading position at ' + width + 'x' + height);
  }
  if (!mobile) {
    await page.evaluate(() => scrollBy(0, 260));
    await settle(page);
    await resize(page, 1024, 768);
    assert.ok(Math.abs(await newsTop(page) - start + 260) < 3, 'never snap back to a stale fragment');
    await resize(page, 1366, 510);
    await page.evaluate(() => scrollTo(0, 1));
    await settle(page);
    await resize(page, 1366, 768);
    assert.equal(await page.evaluate(() => scrollY), 1, 'expanding near the top must not skip the hero');
  }
  await page.close();
}

async function testTheme() {
  const context = await browser.newContext({ colorScheme: 'light' });
  await context.addInitScript(() => {
    addEventListener('pageshow', event => { window.restored = event.persisted; });
  });
  const home = await context.newPage();
  const verifyTheme = theme => home.waitForFunction(expected => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const dark = expected === 'dark';
    return document.documentElement.classList.contains('dark') === dark &&
      document.querySelector('[data-theme-toggle]').dataset.themeEffective === expected &&
      meta.content === (dark ? meta.dataset.themeColorDark : meta.dataset.themeColorLight);
  }, theme);
  await home.goto(origin);
  await verifyTheme('light');
  const cdp = await context.newCDPSession(home);
  await home.locator('.hc-header__desktop a[href="/projects/"]').click();
  await home.waitForURL('**/projects/');
  await home.locator('[data-theme-toggle]').click();
  const history = await cdp.send('Page.getNavigationHistory');
  await cdp.send('Page.navigateToHistoryEntry', { entryId: history.entries[history.currentIndex - 1].id });
  await home.waitForURL(origin + '/', { waitUntil: 'commit' });
  await home.waitForFunction(expected => window.restored === expected, !coldHistory);
  await verifyTheme('dark');
  const about = await context.newPage();
  await about.goto(origin + '/about/');
  await about.locator('[data-theme-toggle]').click();
  await home.bringToFront();
  await verifyTheme('light');
  await context.close();
}

// The native close event is queued after the dialog immediately returns focus.
async function testStudyCloseHandoff() {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    await page.locator('[data-study]').click();
    await page.locator('#plotter-study[open]').waitFor();
    // Force the legal event order deterministically; the journeys below also
    // exercise real Escape, Ctrl+K and Cmd+K without scripting the handoff.
    const state = await page.evaluate(async () => {
      const study = document.querySelector('#plotter-study');
      const closed = new Promise(resolve => study.addEventListener('close', resolve, { once: true }));
      study.close();
      document.querySelector('[data-search-trigger]').click();
      await closed;
      return { searchOpen: document.querySelector('[data-search-dialog]').open,
        inputFocused: document.activeElement === document.querySelector('[data-search-input]') };
    });
    assert.deepEqual(state, { searchOpen: true, inputFocused: true });
    console.log('Queued Study cleanup preserves newer search focus');
  } finally {
    await page.close();
  }
}

try {
  await testStudyCloseHandoff();
  await testScroll(false);
  await testScroll(true);
  await testTheme();
  for (const [path, trigger, modal] of [
    ['/', '[data-study]', '#plotter-study[open]'],
    ['/projects/robomaster-2026-engineering-robot/', '[data-view-image]', '.pswp'],
  ]) {
    const page = await browser.newPage();
    await page.goto(origin + path);
    const search = page.locator('[data-search-dialog][open]');
    for (const key of ['Control+k', 'Meta+k']) {
      await page.locator(trigger).click();
      await page.locator(modal).waitFor();
      await page.keyboard.press(key);
      assert.equal(await search.count(), 0);
      assert.ok(await page.locator(modal).isVisible());
      await page.keyboard.press('Escape');
      await page.locator(trigger + ':focus').waitFor();
      await page.keyboard.press(key);
      await search.waitFor();
      await page.keyboard.press('Escape');
      await page.locator(trigger + ':focus').waitFor();
    }
    await page.close();
  }
  console.log('Plotter resize, reading position, tab theme and modal regressions passed:',coldHistory?'cold history':'native BFCache');
} finally {
  await browser.close();
}
