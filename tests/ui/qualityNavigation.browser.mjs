import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, headless:true});
try {
  for (const from of ['/zh/resume/', '/resume/', '/zh/about/', '/about/']) {
    const page = await browser.newPage({ viewport:{width:1363,height:936}, reducedMotion:'no-preference' });
    // Stretch the browser's snapshot interval for repeatability on fast CI runners.
    // Never synthesize a click on a DOM node: hit-test a real pointer at the Header.
    await page.addInitScript(() => addEventListener('pagereveal', e => {
      const vt = e.viewTransition;
      const ready = () => { window.localeRevealed = true; };
      if (vt) vt.ready.then(() => {
        for (const a of document.getAnimations()) if (a.effect?.pseudoElement?.includes('view-transition')) a.pause();
        ready();
      }, ready);
      else ready();
    }));
    await page.goto(origin+from);
    const nav = page.locator('.hc-header__desktop a[href="/notes/"]');
    const bounds = await nav.boundingBox();
    const to = from.startsWith('/zh/') ? from.slice(3) : '/zh'+from;
    await Promise.all([page.waitForURL(origin+to,{waitUntil:'commit'}),page.locator('.locale-switch a').click()]);
    await page.waitForFunction(() => window.localeRevealed);
    await page.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
    await page.waitForURL(origin+'/notes/',{timeout:4000});
    await page.close();
    console.log('PASS second native navigation:',from);
  }
  // Preserve a meaningful reading anchor, not an equal pixel offset in translations
  // of different lengths. Use the same line the reader sees below the fixed switch.
  for (const [from,to,selector] of [
    ['/zh/resume/','/resume/','[data-locale-item="ai-retrieval"]'],
    ['/about/','/zh/about/','.about-reading section[aria-labelledby="education"]'],
  ]) {
    const page = await browser.newPage({ viewport:{width:1363,height:720} });
    await page.goto(origin+from); await page.evaluate(() => document.fonts.ready);
    const anchor = page.locator(selector);
    const fraction = el => {
      const line=Math.min(innerHeight*.42,document.querySelector('.locale-switch').getBoundingClientRect().bottom+14);
      const box=el.getBoundingClientRect(); return (line-box.top)/box.height;
    };
    await anchor.evaluate(el => {
      const line=Math.min(innerHeight*.42,document.querySelector('.locale-switch').getBoundingClientRect().bottom+14);
      const box=el.getBoundingClientRect(); scrollBy({top:box.top+box.height*.4-line,behavior:'instant'});
    });
    const before = await anchor.evaluate(fraction);
    assert.ok(before > .2 && before < .6);
    await Promise.all([page.waitForURL(origin+to),page.locator('.locale-switch a').click()]);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(({selector,before}) => {
      const el=document.querySelector(selector);
      const line=Math.min(innerHeight*.42,document.querySelector('.locale-switch').getBoundingClientRect().bottom+14);
      const box=el.getBoundingClientRect(); return Math.abs((line-box.top)/box.height-before)<.05;
    },{selector,before},{timeout:4000});
    console.log('PASS reading anchor:',from,selector,before.toFixed(3),(await anchor.evaluate(fraction)).toFixed(3));
    await page.close();
  }
  // Measure the actual rendered colors (including CSS color-mix), not copied tokens.
  for (const width of [320,390,768,1363]) for (const scheme of ['light','dark']) {
    const page = await browser.newPage({ viewport:{width,height:844}, colorScheme:scheme });
    await page.goto(origin+'/notes/c-io/');
    const button = page.locator('.note-code-copy').first();
    await button.waitFor();
    const report = await button.evaluate(el => {
      const rgb = style => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = style; ctx.fillRect(0,0,1,1);
        return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
      };
      const luminance = channels => channels.map(c => c/255)
        .map(c => c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
        .reduce((sum,v,i) => sum + v*[.2126,.7152,.0722][i], 0);
      const fg = luminance(rgb(getComputedStyle(el).color));
      const bg = luminance(rgb(getComputedStyle(el.parentElement).backgroundColor));
      const root = document.documentElement;
      return {ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05), width:root.clientWidth,
        documentWidth:root.scrollWidth, buttonLang:el.closest('[lang]')?.lang,
        noteLang:el.closest('.note-prose').closest('[lang]').lang,
        headerLang:document.querySelector('header').closest('[lang]').lang};
    });
    assert.ok(report.ratio >= 4.5,JSON.stringify(report));
    assert.ok(report.documentWidth <= report.width+1,JSON.stringify(report));
    assert.equal(report.buttonLang,'en'); assert.equal(report.noteLang,'zh-CN');
    assert.equal(report.headerLang,'en');
    console.log('PASS rendered copy contrast and shell:',width,scheme,report.ratio.toFixed(2));
    await page.close();
  }
} finally { await browser.close(); }
