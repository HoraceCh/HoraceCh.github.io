import assert from 'node:assert/strict';

// Resolve transparent ancestors too. The desktop outline sits over the page
// gradient, whose darkest light-mode stop is the root background.
function contrast(element) {
  const rgb = value => value.match(/[\d.]+/g).map(Number);
  function luminance(color) {
    const [r,g,b] = rgb(color).map(v => v / 255)
      .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126*r + .7152*g + .0722*b;
  }
  const style = getComputedStyle(element);
  let background = style.backgroundColor;
  for (let parent = element.parentElement; parent && rgb(background)[3] === 0; parent = parent.parentElement)
    background = getComputedStyle(parent).backgroundColor;
  if (rgb(background).length !== 3) throw Error('Expected an opaque navigation surface');
  const a = luminance(style.color), b = luminance(background);
  return { color:style.color, background, ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05) };
}

export async function checkProjectNavigation(page, origin, projects) {
  const results = [];
  for (const scheme of ['dark','light']) {
    await page.emulateMedia({colorScheme:scheme});
    for (const project of projects) {
      for (const width of [320,390,768,1440]) {
        await page.setViewportSize({width,height:844});
        await page.mouse.move(0,0);
        await page.goto(origin+project);
        await page.evaluate(()=>document.fonts.ready);
        const toc = page.locator('.toc');
        const current = toc.locator('a[aria-current="location"]');
        const inactive = toc.locator('a:not([aria-current]):not(.to-top)').first();
        await current.waitFor();
        const check = async (link,state) => {
          const data = await link.evaluate(contrast);
          assert(data.ratio >= 4.5, JSON.stringify({project,width,scheme,state,...data}));
          results.push({project,width,scheme,state,...data});
        };
        await check(current,'current');
        for (const link of await toc.locator('a:not([aria-current]):visible').all())
          await check(link,'inactive');
        await inactive.hover();
        await check(inactive,'hover');
        await page.mouse.move(0,0);
        await current.focus();
        await page.keyboard.press('Tab');
        const focused = toc.locator('a:focus-visible');
        await focused.waitFor();
        await check(focused,'focus');
        assert(await focused.evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth)>0));
        const evidence = toc.locator('a[href="#evidence"]');
        const target = await evidence.count() ? evidence : toc.locator('a[href="#overview"]');
        const hash = await target.getAttribute('href');
        await target.click();
        await page.waitForURL(url=>url.hash===hash);
        await page.waitForFunction(id=>{
          const rect=document.getElementById(id).getBoundingClientRect();
          return rect.top < innerHeight && rect.bottom > 0;
        },hash.slice(1));
        if (hash==='#evidence') {
          const link = page.locator('#evidence a').first();
          await check(link,'evidence');
        }
        await page.locator('.record .back').click();
        await page.waitForURL(url=>url.pathname==='/projects/');
      }
    }
  }
  return results;
}