import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// Cold recovery and genuine BFCache admission are distinct, observable journeys.
const coldHistory = process.env.WEBSITE_HISTORY_MODE === 'cold';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH, headless: true,
  ignoreDefaultArgs: coldHistory ? [] : ['--disable-back-forward-cache'],
});
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const touch = (width,height) => ({ viewport:{width,height},isMobile:true,hasTouch:true,colorScheme:'dark' });
const capture = page => page.evaluate(() => {
  const rect = selector => document.querySelector(selector).getBoundingClientRect();
  const h = rect('.hc-header__brand');
  const s = rect('.hc-header__search');
  return { x:h.x,y:h.y,sx:s.x,sy:s.y };
});

async function headerTransition(width) {
  const page = await browser.newPage(touch(width, 620));
  await page.addInitScript(() => {
    window.handoff = null;
    addEventListener('pagereveal', event => event.viewTransition?.ready.then(() => {
      window.handoff = {
        old: getComputedStyle(document.documentElement, '::view-transition-old(root)').display,
        next: getComputedStyle(document.documentElement, '::view-transition-new(root)').display,
        main: getComputedStyle(document.documentElement, '::view-transition-new(site-main)').animationName,
      };
    }).catch(() => {}));
  });
  try {
    await page.goto(origin + '/about/');
    await page.locator('[data-header][data-enhanced]').waitFor();
    const before = await capture(page);
    await page.getByRole('link',{name:/Horace Chan.*Home/}).tap();
    await page.waitForURL(origin + '/');
    await page.waitForFunction(()=>window.handoff !== null);
    const handoff = await page.evaluate(()=>window.handoff);
    assert.equal(handoff.old, 'none', 'do not composite the previous Frost ring');
    assert.notEqual(handoff.next, 'none', 'show the current header');
    assert.equal(handoff.main, 'site-main-enter', 'retain the content transition');
    assert.deepEqual(await capture(page), before, 'brand and search positions must not jump');
  } finally {
    await page.close();
  }
}

async function shortScreen(width, height) {
  const page = await browser.newPage({ ...touch(width, height), reducedMotion:'reduce' });
  page.setDefaultTimeout(6500);
  await page.addInitScript(() => {
    window.usedBFCache = null;
    addEventListener('pageshow', event => { window.usedBFCache = event.persisted; });
  });
  try {
    await page.goto(origin);
    const brand = await page.locator('.hc-header__brand').boundingBox();
    const search = await page.locator('.hc-header__search').boundingBox();
    assert.ok(Math.abs(brand.y - search.y) < 2, 'keep four full touch targets in one common row');
    const menu = page.locator('.hc-header summary');
    if (width <= 700) {
      await menu.tap();
      const panel = page.locator('.hc-header__panel-scroll');
      const dims = await panel.evaluate(el=>[el.clientHeight, el.scrollHeight]);
      assert.ok(dims[0] >= 80, 'the open menu needs a usable scroll area: ' + dims);
      await page.keyboard.press('Escape');
    }
    await page.locator('[data-search-trigger]').tap();
    const field = page.locator('[data-search-input]');
    await field.fill('robot');
    const result = page.locator('.search-result').first();
    await result.waitFor();
    const resultBody = await page.locator('.site-search__body').evaluate(el => el.clientHeight);
    assert.ok(resultBody >= 64, 'search must not squeeze results to a single sliver: ' + resultBody);
    const target = new URL(await result.getAttribute('href'), page.url());
    assert.equal(target.origin, origin);
    assert.notEqual(target.pathname, '/', 'the result must open a different document');
    await Promise.all([page.waitForURL(target.href), result.tap()]);
    // Use the browser's Back command: the outgoing page's JS context is
    // expected to be destroyed before a history.back() evaluation can return.
    await page.goBack({ waitUntil: 'commit' });
    await page.waitForURL(origin + '/', { waitUntil: 'commit' });
    await page.waitForFunction(expected => window.usedBFCache === expected, !coldHistory);
    assert.equal(await page.locator('[data-search-dialog]').isVisible(), false);
    assert.notEqual(await page.evaluate(()=>document.body.style.overflow), 'hidden');

    const study = page.locator('.plotter-study');
    await page.locator('[data-study]').tap();
    const close = study.getByRole('button', { name:'Close study' });
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      study.getByRole('button', { name:/Save drawing/ }).tap(),
    ]);
    assert.match(file.suggestedFilename(), /\.svg$/);
    await page.waitForFunction(() => document.querySelector('.plotter-study__body').scrollTop > 0);
    const b = await close.boundingBox();
    assert.ok(b && b.y >= 0 && b.y + b.height <= height, 'close must stay visible after scrolling to export');
    const hit = await page.evaluate(p => document.elementFromPoint(p.x, p.y)?.closest('button')?.getAttribute('aria-label'),{ x:b.x+b.width/2,y:b.y+b.height/2 });
    assert.equal(hit,'Close study');
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
    await study.waitFor({state:'hidden'});
    assert.equal(await page.locator('[data-study]').evaluate(el => document.activeElement === el), true);
  } finally {
    await page.close();
  }
}

try {
  for (const width of [320, 390]) await headerTransition(width);
  for (const [width,height] of [[280,220],[301,220],[568,320],[782,235]]) await shortScreen(width,height);
  console.log('Two real transition captures and four short-screen menu/search/study journeys passed');
} finally {
  await browser.close();
}
