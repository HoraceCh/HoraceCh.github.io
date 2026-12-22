import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const settle = async page => {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};

try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(origin + '/notes/constraints-reactions/');
  await settle(page);
  const anchors = page.locator('.note-sidepane [data-note-outline] a');
  // An earlier short section may show the end of the article within the viewport.
  // Clicking that section should still make it current, not the last one.
  for (const index of [-2, -1]) {
    const anchor = anchors.nth(index);
    await anchor.press('Enter');
    await settle(page);
    assert.equal(await anchor.getAttribute('aria-current'), 'location');
    assert.equal(await page.evaluate(() => document.activeElement.id), decodeURIComponent(new URL(page.url()).hash.slice(1)));
  }

  // Same heading, different owner: cold narrow last section across the rail breakpoint.
  await page.setViewportSize({ width: 820, height: 768 });
  await page.goto(origin + '/notes/c-pointers/');
  await settle(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  await page.setViewportSize({ width: 1290, height: 768 });
  await settle(page);
  assert.equal(await anchors.last().getAttribute('aria-current'), 'location');
  assert.ok(await anchors.last().evaluate(link => {
    const rect = link.getBoundingClientRect();
    const rail = link.closest('.note-sidepane-inner').getBoundingClientRect();
    const header = document.querySelector('[data-header]').getBoundingClientRect();
    return rect.top >= Math.max(header.bottom, rail.top) - 1 && rect.bottom <= Math.min(innerHeight, rail.bottom) + 1;
  }));
  assert.ok(await page.evaluate(() => Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 2));
  console.log('Explicit near-end heading and width-switch rail visibility passed');

  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto(origin + '/notes/c-pointers/');
  await settle(page);
  const module = page.locator('.note-order--compact');
  await module.locator('summary').press('Enter');
  await settle(page);
  assert.ok(await module.locator('[aria-current="page"]').evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.top >= document.querySelector('[data-header]').getBoundingClientRect().bottom && box.bottom <= innerHeight;
  }), 'opening from the edge of a short viewport reveals the current chapter');
  assert.equal(await module.locator('.note-order-list li').count(), 3, 'mobile exposes immediate reading context; View module links to the complete list');
  const source = module.locator('a[href="/notes/c-control-flow/"]');
  await source.press('Enter');
  await page.waitForURL('**/notes/c-control-flow/');
  await page.goBack();
  await settle(page);
  assert.equal(await module.evaluate(el => el.open), true);
  assert.ok(await source.evaluate(el => {
    const box = el.getBoundingClientRect();
    return el === document.activeElement && box.top >= document.querySelector('[data-header]').getBoundingClientRect().bottom && box.bottom <= innerHeight;
  }), 'Back returns to the visible activated module row');
  console.log('Short mobile reading context and native Back return passed');
  await page.setViewportSize({ width: 280, height: 480 });
  await page.goto(origin + '/notes/python-stdlib/');
  await settle(page);
  const fit = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  assert.ok(fit.document <= fit.viewport + 1, 'a long plain-list token must not widen a 280px article: ' + JSON.stringify(fit));
  console.log('280px prose and long-list wrapping passed');
} finally {
  await browser.close();
}
