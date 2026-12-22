
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
// Cold recovery and genuine BFCache admission are distinct, observable journeys.
const coldHistory = process.env.WEBSITE_HISTORY_MODE === 'cold';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,ignoreDefaultArgs:coldHistory ? [] : ['--disable-back-forward-cache']});
const reading = page => page.locator('[data-header]').evaluate(e=>parseFloat(e.style.getPropertyValue('--reading-progress')));
const showProgress = (page,value) => page.waitForFunction(expected=>Math.abs(parseFloat(document.querySelector('[data-header]').style.getPropertyValue('--reading-progress'))-expected)<2, value);
const scroll = (page,fraction) => page.evaluate(f=>{const el=document.scrollingElement;window.scrollTo({top:Math.round((el.scrollHeight-el.clientHeight)*f),behavior:'instant'});},fraction);
const getMarker = locator => locator.evaluate(e=>{
 const a=getComputedStyle(e,'::after');return {content:a.content,width:parseFloat(a.width),label:e.getBoundingClientRect().width,background:a.backgroundSize};
});
try{
  for (const [width,height,scheme,forced] of [[320,530,'dark',false],[701,640,'light',false],[1366,820,'dark',false],[1366,820,'light',true]]){
    const mobile=width<701;
    const context=await browser.newContext({viewport:{width,height},colorScheme:scheme,forcedColors:forced?'active':'none',isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
    await context.addInitScript(()=>addEventListener('pageshow',e=>{window.__readingRestored=e.persisted}));
    const page=await context.newPage();
    const marker=page.locator(mobile?'summary[data-current-section] .hc-header__nav-label':'.hc-header__desktop [aria-current=page] .hc-header__nav-label');
    await page.goto(origin+'/resume/');
    await page.evaluate(()=>document.fonts.ready);
    await showProgress(page,0);
    const start=await getMarker(marker);
    assert.ok(start.width>18 && Math.abs(start.width-start.label)<1);
    assert.match(start.background,/^0%/);
    await scroll(page,.5);await showProgress(page,50);
    assert.match((await getMarker(marker)).background,/^5[0-1]/);
    if(mobile) {
      await page.locator('.hc-header__disclosure summary').tap();
      assert.match((await getMarker(page.locator('#header-mobile-navigation [aria-current=page] .hc-header__nav-label'))).background,/^5[0-1]/);
      await page.locator('.hc-header__disclosure summary').tap();
    }
    await scroll(page,1);await showProgress(page,100);
    await scroll(page,.2);await showProgress(page,20);
    await page.locator('.hc-header__brand').click();
    await page.waitForURL(origin+'/');
    assert.equal(await page.locator('.hc-header').evaluate(e=>e.style.getPropertyValue('--reading-progress')),'');
    await page.goBack({waitUntil:'commit'});
    if(!mobile && !forced) await page.waitForFunction(expected => window.__readingRestored === expected, !coldHistory);
    await showProgress(page,20);
    assert.ok((await reading(page))>18);
    console.log(width,height,forced?'forced-colors':scheme,'top, middle, bottom, reverse, navigation and restoration');
    await context.close();
  }
  const page=await browser.newPage({viewport:{width:1366,height:820},javaScriptEnabled:false});
  await page.goto(origin+'/resume/');
  const marker=await getMarker(page.locator('.hc-header__desktop [aria-current=page] .hc-header__nav-label'));
  assert.match(marker.background,/^100%/);
  await page.close();
}finally{await browser.close()}
