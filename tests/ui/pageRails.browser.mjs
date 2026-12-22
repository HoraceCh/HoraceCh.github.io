import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH, headless: true,
  ignoreDefaultArgs: ['--hide-scrollbars'],
  args: ['--disable-features=OverlayScrollbar,FluentOverlayScrollbar'],
});

try {
  const sameTargets = (now, baseline, label) => {
    assert.equal(now.length, baseline.length, label);
    now.forEach((box,i) => assert.ok(box && baseline[i] &&
      box.every((x,j) => Math.abs(x-baseline[i][j]) <= .125), label+' target '+i+': '+box+' / '+baseline[i]));
  };
  for (const [width, height, touch, colorScheme] of [[390,844,true,'light'],[1280,720,false,'dark']]) {
    const page = await browser.newPage({ viewport: {width,height}, hasTouch:touch, isMobile:touch, colorScheme });
    await page.route('**/_astro/Header.astro*.js', async route => {
      const response = await route.fetch();
      await new Promise(resolve => setTimeout(resolve, 750));
      await route.fulfill({ response });
    });
    await page.addInitScript(mobile => {
      window.headerGeometry = () => {
        const selectors = [
          '.hc-header', '.hc-header__brand', '.hc-header__search', '.hc-header .theme-toggle',
          ...(mobile ? ['.hc-header summary'] : ['.hc-header__desktop a[href="/projects/"]',
            '.hc-header__desktop a[href="/notes/"]', '.hc-header__desktop a[href="/about/"]',
            '.hc-header__desktop a[href="/resume/"]']),
        ];
        return selectors.map(selector => {
          const box = document.querySelector(selector)?.getBoundingClientRect();
          return box ? [box.x,box.y,box.width,box.height].map(n => Math.round(n * 10) / 10) : null;
        });
      };
      addEventListener('pagereveal', event => {
        const sample = () => ({
          geometry:window.headerGeometry(),
          radius:getComputedStyle(document.querySelector('.hc-header__bar')).borderRadius,
          enhanced:!!document.querySelector('[data-header][data-enhanced]'),
          transitioning:document.documentElement.matches(':active-view-transition'),
        });
        const frames = window.headerHandoff = [sample()];
        const collect = () => {
          frames.push(sample());
          if (frames.length < 24) requestAnimationFrame(collect);
        };
        requestAnimationFrame(collect);
      });
    }, touch);
    try {
      const start = touch ? '/notes/' : '/about/';
      await page.goto(origin+start);
      await page.locator('[data-header][data-enhanced]').waitFor();
      if (touch) await page.evaluate(() => scrollTo(0,600));
      const before = await page.evaluate(() => window.headerGeometry());
      if (touch) await page.locator('.hc-header summary').tap();
      const nav = page.locator((touch ? '.hc-header__panel' : '.hc-header__desktop')+' a[href="/projects/"]');
      await Promise.all([page.waitForURL(origin+'/projects/',{waitUntil:'commit'}),nav.click()]);
      for (const route of ['/projects/',start]) {
        await page.waitForFunction(() => window.headerHandoff?.length === 24);
        const frames = await page.evaluate(() => window.headerHandoff);
        const label = width+' → '+route;
        if (route === '/notes/') assert.equal(await page.evaluate(() => scrollY),600,label+' cold Back restores the scrolled article index');
        assert.ok(frames.some(frame => !frame.enhanced && frame.transitioning), label+' must sample the cold transition');
        for (const {geometry,radius} of frames) {
          sameTargets(geometry,before,label+' menu targets stay still from the first frame');
          assert.equal(radius,touch?'22px':'20px',label+' stable Frost silhouette');
        }
        await page.locator('[data-header][data-enhanced]').waitFor();
        sameTargets(await page.evaluate(() => window.headerGeometry()),before,label+' stable after SVG enhancement');
        if (route === '/projects/') await page.goBack({waitUntil:'commit'});
      }
    } finally { await page.close(); }
  }

  let layouts = 0;
  for (const width of [270,320,390,600,700,701,768,1024,1440,1920,2560]) {
    const page = await browser.newPage({ viewport:{width,height:820}, reducedMotion:'reduce' });
    try {
      for (const path of ['/', '/projects/', '/about/', '/notes/', '/notes/c-arrays/', '/notes/starting-this-personal-website/', '/resume/']) {
        await page.goto(origin+path,{waitUntil:'domcontentloaded'});
        const layout = await page.evaluate(async () => {
          await document.fonts.ready;
          const header = document.querySelector('.hc-header').getBoundingClientRect();
          const rail = document.querySelector('.home-v2-frame, .site-shell:not(.home-v2-shell)').getBoundingClientRect();
          const prose = document.querySelector('.note-prose');
          const root = document.documentElement;
          const controls = [...document.querySelectorAll('.hc-header__brand,.hc-header__search,.hc-header .theme-toggle,.hc-header__desktop a,.hc-header summary')]
            .map(el => el.getBoundingClientRect()).filter(b => b.width && b.height);
          return {
            headerX:header.x, railX:rail.x, railRight:rail.right, railWidth:rail.width,
            viewport:root.clientWidth, documentWidth:Math.max(root.scrollWidth,document.body.scrollWidth),
            prose:prose?.getBoundingClientRect().width,
            measure:prose && parseFloat(getComputedStyle(prose).getPropertyValue('--note-measure')),
            text:prose && Array.from(prose.querySelectorAll(':scope > :is(p,ol,ul,blockquote):not(:has(:is(img,picture,figure,table,pre,.note-code-block)))'), el => el.getBoundingClientRect().width),
            technical:prose && Array.from(prose.querySelectorAll(':scope > :is(.note-code-block,table)'), el => el.getBoundingClientRect().width),
            minTarget:Math.min(...controls.map(c => Math.min(c.width,c.height))),
            controlInside:controls.every(c => c.left>=header.left && c.right<=header.right),
          };
        });
        const label = width+' '+path;
        assert.ok(Math.abs(layout.headerX-layout.railX)<1,label+' shared rail');
        assert.ok(Math.abs(layout.railX-(layout.viewport-layout.railRight))<1,label+' balanced gutters');
        assert.ok(layout.railX>=17.5 && layout.railWidth<=1440.5,label+' minimum inset and maximum canvas');
        assert.ok(layout.documentWidth<=layout.viewport+1,label+' no document-level overflow');
        assert.ok(layout.controlInside && layout.minTarget>=43.9,label+' navigation retains full touch targets');
        if (path === '/notes/c-arrays/' || path === '/notes/starting-this-personal-website/') {
          assert.ok(layout.prose>0 && layout.prose<=760.5,label+' technical rail remains capped');
          const target = Math.min(layout.prose,layout.measure);
          assert.ok(layout.text.length>1 && layout.text.every(w=>Math.abs(w-target)<1),label+' paragraphs, quotes and lists align');
          if (width>=1440) assert.ok(target>646 && target<760,label+' responsive prose width');
          if (width<=600) assert.equal(target,layout.prose,label+' mobile prose uses the available rail');
          if (path === '/notes/c-arrays/') {
            assert.ok(layout.technical.length>0 && layout.technical.every(w=>Math.abs(w-layout.prose)<1),label+' code and tables retain full width');
          }
        }
        if (path === '/projects/' && width>=1920) assert.ok(layout.railWidth>=1400,label+' wide canvas uses available space');
        layouts++;
      }
    } finally { await page.close(); }
  }
  console.log('4 cold forward/Back handoffs and '+layouts+' responsive page layouts passed');
} finally { await browser.close(); }
