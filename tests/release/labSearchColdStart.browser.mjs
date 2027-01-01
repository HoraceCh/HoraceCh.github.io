// Exercise the actual Pages-root artifact, not Astro dev. Serve dist-engineering on loopback first.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';

const origin = new URL(process.env.LAB_SEARCH_ORIGIN || 'http://127.0.0.1:4321').origin;
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) throw Error('Use a local Lab production build');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const english = '/projects/ai-retrieval-tool/';
const zh = '\u68c0\u7d22\u529b';
for (const engine of [webkit, chromium]) {
  const browser = await engine.launch();
  try {
    for (const path of ['/', '/search/']) {
      for (const [mode,width] of [['slow',1280],['keyboard',1280],['ime',390],['retry',320],['nojs',320]]) {
        const context = await browser.newContext({viewport:{width,height:844},javaScriptEnabled:mode !== 'nojs'});
        try {
          const page = await context.newPage();
          const errors = [], workers = new Set(), delayed = new Set();
          let offline = mode === 'retry';
          page.on('pageerror', error => errors.push(error.message));
          await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (/\/search\/pagefind-(en|zh)\/$/.test(url.pathname)) workers.add(url.pathname);
            if (offline && url.pathname === '/pagefind/pagefind.js') return route.abort();
            if (mode === 'slow') {
              const response = await route.fetch();
              if (/\.pf_(meta|index)$/.test(url.pathname)) delayed.add(url.pathname.split('.').pop());
              if (url.pathname.endsWith('.pf_meta')) await delay(19000);
              if (url.pathname.endsWith('.pf_index')) await delay(1200);
              return route.fulfill({response});
            }
            return route.continue();
          });
          await page.goto(origin + path + (path === '/search/' && mode !== 'nojs' ? '?q=PubMed' : ''));
          const header = page.locator('header [data-search-trigger]');
          assert.equal(await header.count(),1,'one header command');
          if(path === '/') await header.click();
          if(mode === 'nojs'){
            assert.equal(new URL(page.url()).pathname,'/search/');
            assert.equal(await page.locator('[data-search-dialog]:visible').count(),0);
            const nativeLink = page.locator('main a[href^="/projects/"]').first();
            await nativeLink.click(); assert.match(new URL(page.url()).pathname,/^\/projects\//);
          } else {
            const input=page.locator('[data-search-input]');
            const first=page.locator('[data-search-results] a').first();
            const start=Date.now();
            if (path === '/') await input.fill('PubMed');
            else assert.equal(await input.inputValue(),'PubMed');
            if (offline){
              await page.locator('[data-search-retry]').waitFor();
              offline=false;
              await page.locator('[data-search-retry]').click();
            }
            try { await first.waitFor({timeout:28000}); } catch (error) { console.error(engine.name(), path, mode, [...workers], [...delayed], errors, await page.locator('[data-search-announcement]').textContent()); throw error; }
            assert.equal(await first.getAttribute('href'),english);
            assert.equal(workers.size,2);
            if (mode === 'slow'){
              assert.deepEqual([...delayed].sort(),['pf_index','pf_meta']);
              console.log('cold latency',Date.now()-start);
            }
            if(mode === 'ime'){
              await input.fill('');
              await input.dispatchEvent('compositionstart',{data:''});
              await input.fill(zh);
              await delay(350);
              assert.equal(await first.isVisible(),false,'incomplete IME must not query');
              await input.dispatchEvent('compositionend',{data:zh});
              await first.waitFor();
              assert.equal(await first.getAttribute('href'),english);
              await input.fill('qzxvnoresult');
              await page.getByText('No results found.', {exact:true}).waitFor();
              await input.fill('PubMed ' + zh);
              await first.waitFor(); assert.equal(await first.getAttribute('href'),english);
            }
            if(mode === 'keyboard'){
              await input.press('ArrowDown');
              assert.ok(await first.evaluate(a=>a===document.activeElement));
              await page.keyboard.press('Enter');
              await page.waitForURL(origin+english);
            }
          }
          assert.deepEqual(errors,[]);
          console.log(engine.name(),path,mode,width,'PASS');
        } finally { await context.close(); }
      }
    }
  } finally { await browser.close(); }
}
