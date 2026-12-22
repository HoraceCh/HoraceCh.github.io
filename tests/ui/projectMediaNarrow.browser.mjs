import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// Cold recovery and genuine BFCache admission are distinct, observable journeys.
const coldHistory = process.env.WEBSITE_HISTORY_MODE === 'cold';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true, ignoreDefaultArgs: coldHistory ? [] : ['--disable-back-forward-cache'] });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';

const engineering = '/projects/robomaster-2026-engineering-robot/';
const software = '/projects/ai-retrieval-tool/';
const settle = page => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});
const shape = page => page.evaluate(() => ({
  width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth,
}));
const touch = (width, height) => ({
  viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  colorScheme: width === 390 ? 'dark' : 'light',
});

async function panels(width, height) {
  const page = await browser.newPage(touch(width, height));
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  try {
    for (const route of [engineering, software]) {
      await page.goto(origin + route);
      await settle(page);
      assert.deepEqual(await shape(page), { width, content: width });
      if (route === engineering) {
        const wheel = page.getByRole('radio', { name: 'Wheel' });
        await wheel.tap();
        assert.equal(await wheel.isChecked(), true);
        await wheel.press('ArrowRight');
        assert.equal(await page.getByRole('radio', { name: 'Chassis' }).isChecked(), true);
        assert.notEqual(await page.locator('.project-figure img').evaluate(el => getComputedStyle(el).transform), 'none');
      }
      const trigger = page.locator('[data-view-image]');
      const full = page.getByRole('link', { name: 'Open full-size image in new tab' });
      await trigger.tap();
      const modal = page.locator('dialog.project-image-viewer[open]');
      await modal.waitFor();
      await page.waitForFunction(() => [...document.querySelectorAll('.pswp__img')].some(im => im.complete && im.naturalWidth));
      assert.equal(await modal.locator('.pswp').getAttribute('role'), null);
      const url = await full.getAttribute('href');
      const observed = await modal.locator('.pswp').evaluate(root => {
        const actual = [...root.querySelectorAll('.pswp__img')].find(img => img.naturalWidth);
        return new URL(actual.currentSrc).pathname;
      });
      assert.equal(observed, url, 'the zoom viewer must open the original, not the current crop');
      const close = modal.locator('.pswp__button--close');
      const zoom = modal.locator('.pswp__button--zoom');
      if (await zoom.isVisible()) await zoom.tap();
      const closeBox = await close.boundingBox();
      assert.ok(closeBox.x >= 0 && closeBox.y >= 0 && closeBox.x + closeBox.width <= width + 1 && closeBox.y + closeBox.height <= height + 1);
      assert.ok(closeBox.width >= 44 && closeBox.height >= 44);
      // Attempting to focus a real control behind the viewer must fail.
      assert.equal(await full.evaluate(link => {
        link.focus();
        return document.activeElement === link;
      }), false);
      for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        assert.equal(await page.evaluate(() => !document.querySelector('main').contains(document.activeElement)), true);
      }
      if (route === engineering) await close.tap();
      else await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'detached' });
      assert.equal(await trigger.evaluate(button => document.activeElement === button), true);
      assert.equal(await page.evaluate(() => !document.documentElement.classList.contains('project-viewing')), true);
    }
    assert.deepEqual(errors, []);
    console.log('Project crops, original media, close, Escape and focus passed:', width, height);
  } finally {
    await page.close();
  }
}

async function pinchAndRestore() {
  const context = await browser.newContext(touch(390,650));
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.restored = null;
      addEventListener('pageshow', event => { window.restored = event.persisted; });
    });
    await page.goto(origin + '/projects/');
    await page.locator('h3 a[href="' + software + '"]').tap();
    await page.locator('[data-view-image]').tap();
    const selector = '.pswp__img:not(.pswp__img--placeholder)';
    await page.waitForFunction(sel => [...document.querySelectorAll(sel)].some(img => img.complete && img.naturalWidth), selector);
    const before = await page.locator(selector).first().evaluate(img => img.getBoundingClientRect().width);
    const cdp = await context.newCDPSession(page);
    const pinch = (type, delta) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [
        { x: 195 - delta, y: 315, id: 1 }, { x: 195 + delta, y: 315, id: 2 },
      ],
    });
    await pinch('touchStart', 45);
    for (const delta of [55,65,78,96,112]) await pinch('touchMove', delta);
    await pinch('touchEnd', 0);
    await page.waitForFunction(([sel,w]) => document.querySelector(sel).getBoundingClientRect().width > 1.2 * w,
      [selector,before]);
    await page.evaluate(() => history.back());
    await page.waitForURL(origin + '/projects/', { waitUntil: 'commit' });
    await page.evaluate(() => history.forward());
    await page.waitForURL(origin + software, { waitUntil: 'commit' });
    await page.waitForFunction(expected => window.restored === expected, !coldHistory);
    assert.equal(await page.locator('.project-image-viewer[open]').count(), 0);
    assert.equal(await page.evaluate(() => !document.documentElement.classList.contains('project-viewing')), true);
    console.log('Two-touch pinch and gallery teardown passed:',coldHistory?'cold Back/Forward':'native BFCache');
  } finally {
    await context.close();
  }
}
try {
  await pinchAndRestore();
  for (const [w,h] of [[280,500],[320,568],[360,540],[390,620],[430,768],[780,360]]) await panels(w, h);
  const page = await browser.newPage(touch(320,560));
  await page.goto(origin + software);
  await page.addStyleTag({content:'html {font-size:200%!important}'});
  await settle(page);
  assert.deepEqual(await shape(page), {width:320,content:320}, 'layout must reflow at doubled text size');
  await page.close();

  const staticPage = await browser.newPage({...touch(320,560),javaScriptEnabled:false});
  await staticPage.goto(origin + engineering);
  assert.equal(await staticPage.getByRole('link', { name: 'Open full-size image in new tab' }).isVisible(), true);
  assert.equal(await staticPage.locator('[data-view-image]').isVisible(), false);
  await staticPage.getByRole('radio',{name:'Wheel'}).tap();
  assert.equal(await staticPage.getByRole('radio',{name:'Wheel'}).isChecked(), true);
  await staticPage.close();
} finally {
  await browser.close();
}
