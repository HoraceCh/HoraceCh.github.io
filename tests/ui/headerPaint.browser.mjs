import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH, headless: true,
  ignoreDefaultArgs: ['--hide-scrollbars'],
  args: ['--disable-features=OverlayScrollbar,FluentOverlayScrollbar'],
});

async function paintedHandoff(width, height, colorScheme, touch) {
  const page = await browser.newPage({ viewport: {width,height}, hasTouch:touch, isMobile:touch, colorScheme });
  page.setDefaultTimeout(7500);
  // Pause actual cross-document animations inside their overlap. A geometry-only
  // check cannot detect old text visible through the new glass or a blank body.
  await page.addInitScript(() => {
    addEventListener('pagereveal', event => event.viewTransition?.ready.then(() => {
      const pair = document.getAnimations().filter(a => a.animationName?.startsWith('site-main-'));
      for (const animation of pair) {
        animation.pause();
        animation.currentTime = 50;
      }
      window.held = pair;
    }, () => {}));
  });
  const session = await page.context().newCDPSession(page);
  const capture = async () => {
    const { data } = await session.send('Page.captureScreenshot', { format:'png' });
    return data;
  };
  try {
    await page.goto(origin+'/notes/');
    await page.locator('[data-header][data-glass-ready]').waitFor();
    await page.evaluate(() => scrollTo(0,444));
    if (touch) await page.locator('.hc-header summary').tap();
    const nav = page.locator((touch ? '.hc-header__panel' : '.hc-header__desktop')+' a[href="/projects/"]');
    await Promise.all([page.waitForURL(origin+'/projects/',{waitUntil:'commit'}),nav.click()]);
    for (const path of ['/projects/', '/notes/', '/']) {
      const label = width+' → '+path;
      await page.waitForFunction(() => window.held?.length > 0);
      await page.locator('[data-header][data-glass-ready]').waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
      const bar = await page.locator('.hc-header__bar').boundingBox();
      assert.equal(bar.y,touch?9:12,label+' header is visible at the viewport top');
      assert.equal(await page.evaluate(() => scrollY),path==='/notes/'?444:0,label+' restored native scroll');
      assert.equal(await page.locator('[data-header][data-clear]').count(),path==='/'?1:0,label+' Home clear vs Frost');
      const during = await capture();
      await page.evaluate(() => window.held.forEach(a => a.finish()));
      await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'));
      const after = await capture();
      const delta = await page.evaluate(async ({during,after,bar}) => {
        const pixels = async base64 => {
          const png = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([png], { type:'image/png' }));
          const canvas = new OffscreenCanvas(bitmap.width,bitmap.height);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(bitmap,0,0);
          bitmap.close();
          return ctx.getImageData(0,0,canvas.width,canvas.height);
        };
        const [a,b] = await Promise.all([pixels(during),pixels(after)]);
        const left = Math.round(bar.x), right = Math.round(bar.x+bar.width);
        const bottom = Math.round(bar.y+bar.height);
        let sum = 0, count = 0, bodyChanged = 0;
        for (let y=0;y<a.height;y++) for (let x=left;x<right;x++) {
          const i = (y*a.width+x)*4;
          const difference = Math.max(...[0,1,2].map(k => Math.abs(a.data[i+k]-b.data[i+k])));
          if (y<bottom) { sum+=difference; count++; }
          if (y>=bottom+48 && difference>15) bodyChanged++;
        }
        return {mean:sum/count,bodyChanged};
      },{during,after,bar});
      console.log(label, delta);
      assert.ok(delta.mean < 4,label+' no ghost text, second rim or moving glass');
      assert.ok(delta.bodyChanged > 500,label+' main motion must remain visible below the bar');
      if (path==='/projects/') await page.goBack({waitUntil:'commit'});
      if (path==='/notes/') await Promise.all([
        page.waitForURL(origin+'/',{waitUntil:'commit'}),page.locator('.hc-header__brand').click(),
      ]);
    }
  } finally { await page.close(); }
}

try {
  await paintedHandoff(1280,720,'light',false);
  await paintedHandoff(390,844,'dark',true);
} finally { await browser.close(); }
