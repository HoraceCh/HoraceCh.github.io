import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: process.env.SEARCH_HEADLESS === '1' });
const assertSearchDescription = async (page, hasResults) => {
  const field = page.locator('#site-search-input');
  const ids = [
    hasResults ? 'site-search-result-guidance' : 'site-search-control-guidance',
    'site-search-dismiss-guidance',
  ];
  assert.equal(await field.getAttribute('aria-describedby'), ids.join(' '));
  assert.equal(await field.evaluate(e => e.labels[0].htmlFor), 'site-search-input');
  for (const id of ids) {
    const hint = page.locator('#' + id);
    assert.equal(await hint.count(), 1);
    assert.equal(await hint.evaluate(e => !!e.getClientRects().length), true);
  }
  const inactive = page.locator(hasResults ? '[data-control-guidance]' : '[data-result-guidance]');
  assert.equal(await inactive.evaluate(e => e.hidden), true);

  const session = await page.context().newCDPSession(page);
  try {
    const { root } = await session.send('DOM.getDocument');
    const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#site-search-input' });
    const { nodes: [input] } = await session.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    assert.equal(input.role.value, 'searchbox');
    assert.equal(input.name.value, 'Search the public site');
    const navigation = hasResults ? 'Up and Down arrows to move. Enter to open.' : 'Tab Navigate';
    const action = (await field.inputValue()) ? 'Clear search' : 'Close';
    assert.equal(input.description.value, `${navigation} Esc ${action}`);
  } finally {
    await session.detach();
  }
};
try {
  for (const [options, compact] of [
    [{ viewport: { width: 1100, height: 800 } }, false],
    [{ viewport: { width: 900, height: 350 } }, true],
    [{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, true],
  ]) {
    const p = await browser.newPage(options);
    try {
      await p.goto(process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/');
      const trigger = p.locator('[data-search-trigger]').first();
      await trigger.click();
      const field = p.locator('#site-search-input');
      const results = p.locator('.search-result');
      await assertSearchDescription(p, false);
      const footer = p.locator('.site-search__footer');
      assert.equal(await footer.evaluate(e => getComputedStyle(e).clipPath === 'inset(50%)'), true);

      await field.fill('robot');
      await results.first().waitFor();
      await assertSearchDescription(p, true);
      const ime = await p.context().newCDPSession(p);
      try {
        await ime.send('Input.imeSetComposition', { text:'ji', selectionStart:2, selectionEnd:2 });
        // The previous result list remains visible during composition.
        assert.ok(await results.count());
        await p.keyboard.press('ArrowDown');
        assert.equal(await field.evaluate(e => e === document.activeElement), true, 'candidate key must stay with the IME');
        await ime.send('Input.imeSetComposition', { text:'', selectionStart:0, selectionEnd:0 });
        await field.fill('robot');
        await results.first().waitFor();
      } finally { await ime.detach(); }
      await p.keyboard.press('ArrowDown');
      assert.equal(await results.first().evaluate(e => e === document.activeElement && e.matches(':focus-visible')), true);
      await p.keyboard.press('ArrowUp');
      assert.equal(await field.evaluate(e => e === document.activeElement), true);
      await field.fill('\u9f98\u9750\u9f49');
      await p.waitForFunction(() => document.querySelector('[data-search-message-title]').textContent === 'No results found.');
      await assertSearchDescription(p, false);
      await field.fill('');
      await assertSearchDescription(p, false);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('[data-search-dialog]').open);
    } finally {
      await p.close();
    }
  }
  console.log('Search AX descriptions and focus passed at desktop, short and touch viewports.');
  const page = await browser.newPage();
  const pointerPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const searchOrigin = process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/';
  await pointerPage.goto(new URL('/notes/', searchOrigin).href);
  const pointerTrigger = pointerPage.locator('[data-search-trigger]:visible').first();
  const pointerDialog = pointerPage.locator('[data-search-dialog]');
  await pointerTrigger.click();
  assert.equal(await pointerDialog.evaluate(e => e.open && !e.matches(':modal')), true);
  await pointerPage.mouse.click(12, 250);
  await pointerPage.waitForFunction(() => !document.querySelector('[data-search-dialog]').open);
  await pointerTrigger.click();
  await Promise.all([
    pointerPage.waitForURL('**/projects/'),
    pointerPage.locator('.hc-header__desktop a[href="/projects/"]').click(),
  ]);
  await pointerPage.close();
  console.log('Desktop outside-click dismissal and single-click navigation passed.');
  const steady = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await steady.goto(new URL('/about/', searchOrigin).href);
    await steady.locator('[data-search-trigger]').click();
    const field = steady.locator('[data-search-input]');
    const panel = steady.locator('[data-search-dialog]');
    const list = steady.locator('.search-result');
    await field.fill('robot');
    await list.first().waitFor();
    await steady.waitForFunction(() => {
      const list = document.querySelector('[data-search-results]');
      return list.children.length > 0 &&
        Number(document.querySelector('[data-search-count-value]').textContent) === list.children.length &&
        document.querySelector('.site-search__body').getAnimations().every(a => a.playState === 'finished');
    });
    const original = await panel.boundingBox();
    assert.equal(await steady.locator('[data-search-count-value]').evaluate(e => getComputedStyle(e).fontVariantNumeric), 'tabular-nums');
    assert.equal(await steady.locator('[data-result-guidance] .site-search__sr-only').evaluate(e => getComputedStyle(e).clipPath), 'inset(50%)');
    for (const query of ['robo', 'robots', '\u9f98\u9750\u9f49']) {
      await field.fill(query);
      assert.deepEqual(await panel.boundingBox(), original, 'typing must not collapse or expand the panel');
    }
    await steady.waitForFunction(() => document.querySelector('[data-search-announcement]').textContent === '0 results shown');
    assert.deepEqual(await panel.boundingBox(), original, 'empty results retain the same panel geometry');
    await steady.mouse.click(12, 250);
    await steady.locator('[data-search-trigger]').click();
    assert.equal(await field.inputValue(), '', 'outside dismissal must reset the query');
  } finally {
    await steady.close();
  }


  const trustedEscapes = [];
  await page.exposeFunction('recordEscape', trusted => trustedEscapes.push(trusted));
  await page.addInitScript(() => document.addEventListener('keydown', e => { if (e.key === 'Escape') window.recordEscape(e.isTrusted); }, true));
  await page.goto(process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/');
  for (const query of ['robot', '信息', '龘靐齉', '   ', '']) {
    await page.locator('[data-search-trigger]').first().click();
    await page.locator('[data-search-input]').fill(query);
    if (query) await page.waitForFunction(() => !document.querySelector('[data-search-announcement]').textContent.includes('Searching'));
    if (query === 'robot') await page.keyboard.press('ArrowDown');
    await page.keyboard.down('Escape');
    if (query) {
      assert.equal(await page.locator('[data-search-dialog]').evaluate(e => e.open), true);
      assert.equal(await page.locator('[data-search-input]').evaluate(e => e === document.activeElement && !e.value), true);
      assert.equal(await page.locator('[data-search-results] a').count(), 0);
      assert.equal(await page.locator('[data-search-announcement]').textContent(), '');
      assert.equal(await page.evaluate(() => document.body.style.overflow), '');
      await assertSearchDescription(page, false);
      await page.keyboard.down('Escape'); // Held key must not clear and then close.
      assert.equal(await page.locator('[data-search-dialog]').evaluate(e => e.open), true);
    }
    await page.keyboard.up('Escape');
    if (query) await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[data-search-dialog]').open, null, { timeout: 1500 });
    await page.waitForFunction(() => document.body.style.overflow !== 'hidden', null, { timeout: 1500 });
    assert.equal(await page.locator('[data-search-input]').inputValue(), '');
    assert.equal(await page.locator('[data-search-results] a').count(), 0);
    assert.equal(await page.evaluate(() => document.body.style.overflow), '');
    assert.equal(await page.locator('[data-search-trigger]').first().evaluate(e => e === document.activeElement), true);
  }
  assert.ok(trustedEscapes.length >= 4 && trustedEscapes.every(Boolean));
  await page.goto(process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/');
  let releaseClose;
  const closeGate = new Promise(resolve => { releaseClose = resolve; });
  await page.route('**/pagefind/**', async route => { await closeGate; await route.continue(); });
  await page.locator('[data-search-trigger]').first().click();
  const firstIndexRequest = page.waitForRequest('**/pagefind/**');
  await page.locator('[data-search-input]').fill('robot');
  await firstIndexRequest;
  await page.locator('[data-search-close]').click();
  await page.waitForFunction(() => !document.querySelector('[data-search-dialog]').open && document.body.style.overflow !== 'hidden');
  releaseClose();
  await page.locator('[data-search-trigger]').first().click();
  assert.equal(await page.locator('[data-search-input]').inputValue(), '');
  assert.equal(await page.locator('[data-search-results] a').count(), 0);
  await page.keyboard.press('Escape');
  await page.unroute('**/pagefind/**');
  await page.goto(process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/pagefind/**', async route => { await gate; await route.continue(); });
  await page.locator('[data-search-trigger]').first().click();
  await page.locator('[data-search-input]').fill('robot');
  assert.equal(await page.locator('[data-search-announcement]').textContent(), 'Searching…');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-search-dialog]').evaluate(e => e.open), true);
  assert.equal(await page.locator('[data-search-input]').inputValue(), '');
  release();
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('[data-search-results] a').count(), 0);
  assert.equal(await page.locator('[data-search-announcement]').textContent(), '');
  assert.equal(await page.locator('[data-search-input]').inputValue(), '');
  await page.locator('[data-search-input]').fill('robot');
  await page.waitForFunction(() => document.querySelector('[data-search-results] a'));
  // Supplemental guard checks only; these do not certify actual IME operation.
  await page.locator('[data-search-input]').dispatchEvent('compositionstart');
  await page.locator('[data-search-input]').dispatchEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true });
  await page.locator('[data-search-dialog]').dispatchEvent('cancel', { cancelable: true });
  assert.equal(await page.locator('[data-search-dialog]').evaluate(e => e.open), true);
  assert.equal(await page.locator('[data-search-input]').inputValue(), 'robot');
  await page.locator('[data-search-input]').dispatchEvent('compositionend');
  await page.locator('[data-search-dialog]').dispatchEvent('cancel', { cancelable: true });
  assert.equal(await page.locator('[data-search-dialog]').evaluate(e => e.open), true);
  assert.equal(await page.locator('[data-search-input]').inputValue(), '');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[data-search-dialog]').open);
  console.log('Two-step Escape, key repeat, pending search, native cancel fallback and supplemental composition guard passed.');

  const failurePage = async () => {
    const p = await browser.newPage();
    await p.addInitScript(() => {
      const held = [];
      let holding = false;
      let releasing = false;
      window.addEventListener('message', event => {
        if (!releasing && holding && event.data?.type === 'hc56:results') {
          event.stopImmediatePropagation();
          held.push(event);
        }
      }, true);
      window.hc256Transport = {
        hold: () => { holding = true; },
        count: () => held.length,
        release: newest => {
          const batch = held.splice(newest ? -2 : 0, 2);
          releasing = true;
          for (const event of batch) window.dispatchEvent(new MessageEvent('message', {
            data: event.data, origin: event.origin, source: event.source,
          }));
          releasing = false;
        },
      };
    });
    await p.route('**/pagefind/**', route => route.abort());
    await p.goto(process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/');
    await p.locator('[data-search-trigger]').first().click();
    await p.locator('[data-search-input]').fill('robot');
    await p.waitForFunction(() => document.querySelector('[data-search-announcement]').textContent.startsWith('Search is unavailable'));
    await p.unroute('**/pagefind/**');
    return p;
  };
  // Use the current index as the oracle: content changes should not change Retry semantics.
  const linkPaths = p => p.locator('.search-result').evaluateAll(links => links.map(link => link.getAttribute('href')));
  const expected = new Map();
  await page.locator('[data-search-trigger]').first().click();
  for (const query of ['robot', '信息']) {
    await page.locator('[data-search-input]').fill(query);
    if (query === 'robot') await page.locator('.search-result').first().waitFor();
    else await page.waitForFunction(previous => {
      const current = [...document.querySelectorAll('.search-result')].map(link => link.getAttribute('href'));
      return current.length && JSON.stringify(current) !== JSON.stringify(previous);
    }, expected.get('robot'));
    expected.set(query, await linkPaths(page));
  }
  assert.notDeepEqual(expected.get('robot'), expected.get('信息'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const waitResults = (p, query) => p.waitForFunction(paths => {
    const links = [...document.querySelectorAll('.search-result')];
    return links.length === paths.length && links.every((link, i) => link.getAttribute('href') === paths[i]);
  }, expected.get(query));
  for (const scenario of ['success', 'edited', 'cleared', 'repeated', 'pending-edit', 'pending-clear', 'close', 'escape']) {
    const p = await failurePage();
    await assertSearchDescription(p, false);
    const retry = p.locator('[data-search-retry]');
    const field = p.locator('[data-search-input]');
    if (scenario === 'edited' || scenario === 'cleared') {
      // Change without an input event to prove Retry reads the current trimmed value itself.
      await field.evaluate((e, value) => { e.value = value; }, scenario === 'edited' ? '  信息  ' : '');
    }
    if (['repeated', 'pending-edit', 'pending-clear', 'close', 'escape'].includes(scenario)) await p.evaluate(() => window.hc256Transport.hold());
    await retry.focus();
    await p.keyboard.press('Enter');
    assert.equal(await field.evaluate(e => e === document.activeElement), true, 'Retry disappearing keeps useful input focus');
    if (scenario === 'cleared') {
      assert.equal(await p.locator('[data-search-announcement]').textContent(), '');
      assert.equal(await p.locator('.search-result').count(), 0);
      assert.equal(await p.locator('[data-search-message-title]').textContent(), 'Find a project or a note');
    } else if (scenario === 'edited' || scenario === 'success') {
      await waitResults(p, scenario === 'edited' ? '信息' : 'robot');
    } else {
      await p.waitForFunction(() => window.hc256Transport.count() === 2);
      if (scenario === 'repeated') await retry.dispatchEvent('click');
      if (scenario === 'pending-edit') await field.fill('信息');
      if (scenario === 'pending-clear') await field.fill('');
      if (scenario === 'repeated' || scenario === 'pending-edit') {
        await p.waitForFunction(() => window.hc256Transport.count() === 4);
        await p.evaluate(() => window.hc256Transport.release(true));
        await waitResults(p, scenario === 'pending-edit' ? '信息' : 'robot');
        const current = await p.locator('[data-search-results]').textContent();
        await p.evaluate(() => window.hc256Transport.release(false));
        await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
        assert.equal(await p.locator('[data-search-results]').textContent(), current, 'old Retry cannot overwrite a later request');
      } else {
        if (scenario === 'pending-clear') {
          await p.evaluate(() => window.hc256Transport.release(false));
          await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
          assert.equal(await p.locator('.search-result').count(), 0);
          assert.equal(await field.inputValue(), '');
          assert.equal(await p.locator('[data-search-announcement]').textContent(), '');
          await p.close();
          console.log('Real coordinator Retry scenario passed: ' + scenario);
          continue;
        }
        if (scenario === 'close') await p.locator('[data-search-close]').click();
        else {
          await p.keyboard.press('Escape');
          assert.equal(await p.locator('[data-search-dialog]').evaluate(e => e.open), true);
          assert.equal(await field.inputValue(), '');
        }
        if (scenario === 'close') await p.waitForFunction(() => !document.querySelector('[data-search-dialog]').open && document.body.style.overflow !== 'hidden');
        await p.evaluate(() => window.hc256Transport.release(false));
        if (scenario === 'close') {
          await p.locator('[data-search-trigger]').first().click();
          assert.equal(await field.inputValue(), '');
          assert.equal(await p.locator('.search-result').count(), 0);
        } else {
          await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
          assert.equal(await p.locator('.search-result').count(), 0);
          assert.equal(await field.inputValue(), '');
          assert.equal(await p.locator('[data-search-announcement]').textContent(), '');
        }
      }
    }
    await p.close();
    console.log('Real coordinator Retry scenario passed: ' + scenario);
  }


  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 360 }]) {
    const p = await browser.newPage({ viewport: size });
    await p.goto(process.env.SEARCH_ORIGIN || 'http://127.0.0.1:4321/');
    await p.locator('[data-search-trigger]').first().click();
    await p.locator('[data-search-input]').fill('robot');
    await waitResults(p, 'robot');
    const header = await p.locator('.site-search__header').boundingBox();
    const footer = await p.locator('.site-search__footer').boundingBox();
    for (let i = 0; i < expected.get('robot').length; i++) {
      await p.keyboard.press('ArrowDown');
      const visible = await p.evaluate(() => {
        const link = document.activeElement, row = link.getBoundingClientRect();
        const body = link.closest('.site-search__body').getBoundingClientRect();
        const title = link.querySelector('strong').getBoundingClientRect();
        return row.height > body.height - 12
          ? title.top >= body.top && title.bottom <= body.bottom
          : row.top >= body.top + 5 && row.bottom <= body.bottom - 5;
      });
      assert.equal(visible, true, 'handled arrows preserve the complete fitting row outline or a tall row title');
    }
    assert.deepEqual(await p.locator('.site-search__header').boundingBox(), header);
    assert.deepEqual(await p.locator('.site-search__footer').boundingBox(), footer);
    await p.keyboard.press('Tab');
    if (size.width <= 720) {
      assert.equal(await p.locator('[data-search-input]').evaluate(e => e === document.activeElement), true);
    } else {
      // Desktop Search is not a focus trap; Tab is allowed to leave it.
      assert.equal(await p.locator('[data-search-close]').evaluate(e => e === document.activeElement), false);
    }
    await p.close();
  }
  console.log('14 trusted Arrow focus bounds, tall rows and stationary header/footer passed.');

} finally { await browser.close(); }
