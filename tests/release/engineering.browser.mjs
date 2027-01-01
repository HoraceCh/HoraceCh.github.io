// Dedicated Engineering build acceptance; legacy Website suites remain separate.
import { checkProjectNavigation } from './projectNavigation.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const root = path.resolve('dist-engineering');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const routes = JSON.parse(fs.readFileSync('engineering/legacy.json', 'utf8'));
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript',
  '.css':'text/css','.json':'application/json','.svg':'image/svg+xml',
  '.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.wasm':'application/wasm',
  '.xml':'application/xml','.txt':'text/plain' };
const server = createServer((request,response)=>{
  try {
    const requestUrl = new URL(request.url,'http://127.0.0.1');
    let local = path.resolve(root, '.' + decodeURIComponent(requestUrl.pathname));
    if (local !== root && !local.startsWith(root + path.sep)) return response.writeHead(403).end();
    if (fs.existsSync(local) && fs.statSync(local).isDirectory()) local = path.join(local,'index.html');
    const found = fs.existsSync(local);
    if (!found) local = path.join(root,'404.html');
    response.writeHead(found ? 200 : 404, { 'Content-Type':types[path.extname(local)] ?? 'application/octet-stream' });
    fs.createReadStream(local).pipe(response);
  } catch { response.writeHead(500).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
let browser;
try {
  // Real native anchors in all 196 legacy handoff/hold pages, without JS.
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  const offline = await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await offline.route('**/*',r=>r.request().url().startsWith(origin+'/') ? r.continue() : r.abort());
  const entries = Object.entries(routes);
  const picked = (route,record) => record.headings[0]?.[0] ? '#'+encodeURIComponent(record.headings[0][0]) : '';
  const workers = Array.from({length:4},async (_,worker)=>{
    const page = await offline.newPage();
    try {
      for(let index=worker;index<entries.length;index+=4) {
        const [route,record]=entries[index];
        const target=origin+route+'?migration-check=synthetic'+picked(route,record);
        const response=await page.goto(target,{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200,route);
        const state=await page.evaluate(()=>({
          anchors:[...document.querySelectorAll('a[href]')].map(a=>({href:a.getAttribute('href'),visible:a.getClientRects().length>0})),
          canonical:[...document.querySelectorAll('link[rel=canonical]')].map(a=>a.getAttribute('href')),
          ids:[...document.querySelectorAll('[id]')].map(a=>a.id),
          retired:document.querySelector('main')?.textContent?.includes('intentionally retired'),
          original:!!document.querySelector('.original')
        }));
        assert(state.anchors.some(a=>a.href===record.dest&&a.visible),route+' explicit visible native link');
        const canonical=new URL(record.dest);canonical.hash='';
        assert.deepEqual(state.canonical,record.hold?[]:[canonical.href],route+' canonical');
        if(record.retired){assert(state.retired&&!state.original,route+' explicit retirement (no republished content)');}
        assert(!state.anchors.some(a=>a.href?.includes('migration-check=synthetic')),route+' leaked arbitrary query');
        for(const [id,,fragment] of record.headings){
          assert(state.ids.includes(id),route+'#'+id);
          if(fragment) assert(state.anchors.some(a=>a.href===record.dest+'#'+fragment),route+'#'+id+' target');
        }
      }
    } finally {await page.close();}
  });
  await Promise.all(workers);await offline.close();
  assert.equal(entries.length,196);
  assert.equal(entries.filter(([,r])=>r.retired).length,2);
  assert.equal(routes['/research/'].dest,'https://horacech.com/#research-directions');
  // Missing app prefixes in this candidate must never be captured by Lab;
  // live project Pages continue to own the app routes, separately verified.
  for(const route of ['/__engineering-unknown__/','/Information-Retrieval-Tool/','/Linear-Gragh-Explorer/',
      '/Linear-Gragh-Explorer/callback/?code=synthetic&state=synthetic','/__lab-preview/fk/']) {
    const response=await fetch(origin+route);
    assert.equal(response.status,404,route+' must not be captured by this static artifact');
    assert.match(await response.text(),/Page not found/);
  }
  const context=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'dark',reducedMotion:'reduce'});
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
  const navigation = await context.newPage();
  const projects = fs.readdirSync(path.join(root,'projects'),{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>'/projects/'+entry.name+'/');
  assert.equal(projects.length,6);
  await checkProjectNavigation(navigation,origin,projects);
  await navigation.close();
  const page=await context.newPage(), faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  for(const route of ['/','/projects/','/lab/','/archive/','/search/','/projects/ai-retrieval-tool/']){
    assert.equal((await page.goto(origin+route,{waitUntil:'domcontentloaded'})).status(),200);
    assert(await page.locator('h1').first().isVisible(),route);
    for(const width of [1920,1440,1050,1024,768,430,390,360,320]){
      await page.setViewportSize({width,height:844});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width);
    }
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto(origin+'/projects/?category=Robotics&unknown=1#engineering-projects');
  assert.equal(new URL(page.url()).hash,'#engineering-projects');
  assert(!new URL(page.url()).searchParams.has('unknown'));
  assert.equal(await page.locator('.tile:visible').count(),1);
  await page.locator('[name=q]').fill('wheel');
  await page.locator('#mode').click();
  await page.locator('.tile:visible').click();
  await page.waitForLoadState('load');
  assert.match(await page.locator('.record .back').getAttribute('href'),/q=wheel/);
  await page.locator('.record .back').click();
  await page.locator('.filters').waitFor();
  assert.equal(await page.locator('[name=q]').inputValue(),'wheel');
  assert.equal(await page.locator('.list .tile:visible').count(),1);
  await page.locator('[name=q]').fill('no-such-build');
  await page.locator('#empty button').press('Enter');
  assert(await page.locator('[name=q]').evaluate(el=>el===document.activeElement));
  assert.equal(await page.locator('.tile:visible').count(),6);
  await page.goto(origin+'/projects/robomaster-2026-engineering-robot/?from=q%3Dwheel%26unknown%3D1');
  assert.equal(await page.locator('.record .back').getAttribute('href'),'/projects/?q=wheel');
  await page.locator('.actions a[href="#simulation"]').click();
  assert(await page.locator('[data-joint="5"]').isVisible());
  assert(!await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>/\/render\..*js/.test(r.name))));
  await page.goto(origin+'/lab/');
  for(const joint of await page.locator('[data-joint]').all()){
    for(const [key,limit] of [['End','max'],['Home','min']]){
      await joint.press(key);
      assert.equal(await joint.inputValue(),await joint.getAttribute(limit));
    }
  }
  if(process.env.LAB_WEBGL === '1'){
    const canvas=page.locator('.fk-viewport canvas');
    const toggle=page.locator('[data-fk-toggle]');
    await toggle.press('Enter');
    await canvas.waitFor();
    assert(await toggle.evaluate(el=>el===document.activeElement));
    await canvas.press('ArrowLeft');
    for(const [width,height] of [[320,700],[844,390],[1440,900]]){
      await page.setViewportSize({width,height});
      await page.locator('[data-camera="front"]').click();
      assert(await canvas.evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.views').getBoundingClientRect().bottom));
    }
    await canvas.focus();
    await canvas.evaluate(el=>{
      window.contextLoss=el.getContext('webgl2').getExtension('WEBGL_lose_context');
      window.contextLoss.loseContext();
    });
    await page.waitForFunction(()=>document.querySelector('[data-fk-status]').textContent.includes('LOST'));
    await page.evaluate(()=>window.contextLoss.restoreContext());
    await toggle.click();
    await canvas.waitFor();
  }
  await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await page.reload();
  await page.locator('[data-fk-toggle]').press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-fk-status]').textContent.includes('UNAVAILABLE'));
  assert(await page.locator('[data-joint="0"]').evaluate(el=>el===document.activeElement));
  await page.locator('[data-pose="1"]').click();
  const tcp=()=>page.locator('[data-tcp]').evaluateAll(nodes=>nodes.map(n=>n.value));
  assert.deepEqual(await tcp(),['470.0','0.0','120.0']);
  await page.locator('[data-pose="2"]').click();
  assert.deepEqual(await tcp(),['0.0','0.0','590.0']);
  await page.locator('[data-fk-reset]').click();
  assert.equal(await page.locator('[data-joint="0"]').inputValue(),'10');

  // Shared SearchCommandButton + SearchDialog + dual-language Pagefind workers on Engineering Lab.
  await page.goto(origin+'/');
  const dialog=page.locator('[data-search-dialog]');
  const input=page.locator('[data-search-input]');
  const results=page.locator('[data-search-results]');
  const headerTrigger=page.locator('header [data-search-trigger]');
  await headerTrigger.click();
  assert.equal(await dialog.evaluate(el=>el.open&&!el.matches(':modal')),true,'desktop search opens as anchored non-modal dialog');
  const geometry=await page.evaluate(()=>{
    const d=document.querySelector('[data-search-dialog]').getBoundingClientRect();
    const nav=document.querySelector('[data-search-nav]').getBoundingClientRect();
    return {left:d.left,right:d.right,width:d.width,navRight:nav.right,viewport:document.documentElement.clientWidth};
  });
  assert(geometry.width>=350&&geometry.left>=geometry.navRight&&geometry.right<=geometry.viewport,'desktop dialog fits cleanly beside nav');
  await input.fill('RoboMaster');
  await page.waitForFunction(()=>document.querySelector('[data-search-results] a')?.getAttribute('href')?.includes('/projects/robomaster-2026-engineering-robot/'));
  assert(await results.locator('mark').count()>0,'search results render highlighted excerpt marks');
  await page.keyboard.press('Escape');
  assert.equal(await dialog.evaluate(el=>el.open),true,'first Escape clears query without closing');
  assert.equal(await input.inputValue(),'');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('[data-search-dialog]').open);
  assert.equal(await headerTrigger.evaluate(el=>el===document.activeElement),true,'closing restores focus to header trigger');

  // Keyboard shortcut Ctrl+K opens search anywhere on Engineering Lab, and Shift+Tab outside closes it.
  await page.keyboard.press('Control+k');
  assert.equal(await dialog.evaluate(el=>el.open),true,'Ctrl+K opens search dialog');
  await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(()=>!document.querySelector('[data-search-dialog]').open);

  // Wrapped desktop header (721-800px) aligns dialog with row 1 and neutralizes gallery nav padding.
  await page.setViewportSize({width:760,height:844});
  await page.goto(origin+'/');
  await headerTrigger.click();
  const wrapped=await page.evaluate(()=>{
    const d=document.querySelector('[data-search-dialog]').getBoundingClientRect();
    const btn=document.querySelector('[data-search-command]').getBoundingClientRect();
    const navPad=getComputedStyle(document.querySelector('.site-search__message nav')).paddingTop;
    return {dialogTop:Math.round(d.top),btnTop:Math.round(btn.top),navPad};
  });
  assert(Math.abs(wrapped.dialogTop-wrapped.btnTop)<=8,'wrapped desktop header aligns SearchDialog with row 1 trigger');
  assert.equal(wrapped.navPad,'0px','gallery nav padding-top must not leak into SearchDialog browse nav');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('[data-search-dialog]').open);

  // Desktop Search tracks header position across page scroll and yields to active PhotoSwipe overlay.
  await page.setViewportSize({width:1440,height:900});
  await page.goto(origin+'/projects/robomaster-2026-engineering-robot/');
  await page.evaluate(()=>window.scrollTo(0,800));
  await page.keyboard.press('Control+k');
  assert.equal(await dialog.evaluate(el=>Math.round(el.getBoundingClientRect().top)),8,'scrolled desktop search docks at 8px');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForFunction(()=>Math.round(document.querySelector('[data-search-dialog]').getBoundingClientRect().top)===16);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('[data-search-dialog]').open);
  await page.locator('[data-view-image]').first().click();
  await page.locator('.pswp').waitFor();
  await page.keyboard.press('Control+k');
  assert.equal(await dialog.evaluate(el=>el.open),false,'Search shortcut must not open over PhotoSwipe');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('.pswp'));

  // /search/?q=PubMed auto-opens SearchDialog, prefills q, queries dual Pagefind workers, and restores focus on close.
  await page.goto(origin+'/search/?q=PubMed');
  assert.equal(await dialog.evaluate(el=>el.open),true,'/search/ auto-opens SearchDialog');
  assert.equal(await input.inputValue(),'PubMed','/search/?q= prefills query');
  await page.waitForFunction(()=>document.querySelector('[data-search-results]')?.textContent?.includes('Retrieval'));
  assert(await results.locator('mark').count()>0,'prefilled query renders highlighted excerpt');
  await input.fill('Linear');
  await page.waitForFunction(()=>document.querySelector('[data-search-results] a')?.getAttribute('href')==='/projects/linear-graph-explorer/');
  await input.fill('SolidWorks');
  await page.waitForFunction(()=>document.querySelector('[data-search-results] a')?.getAttribute('href')==='/projects/mechanical-design-portfolio/');
  await input.fill('检索力');
  await page.waitForFunction(()=>document.querySelector('[data-search-results] a')?.getAttribute('href')==='/projects/ai-retrieval-tool/');
  await input.fill('Reserve a project entry');
  await page.waitForFunction(()=>document.querySelector('[data-search-message-title]')?.textContent==='No results found.');
  await page.keyboard.press('Escape');
  const emptyDetailText=await page.locator('[data-search-message-detail]').textContent();
  for(const example of ['RoboMaster','Linear','检索力']){
    assert(emptyDetailText?.includes(example),'emptyDetail mentions indexed query '+example);
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('[data-search-dialog]').open&&document.activeElement===document.querySelector('[data-search-reopen] [data-search-trigger]'));

  // Light scheme + no-preference motion Retry recovery and decode hint check.
  const lightCtx=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light',reducedMotion:'no-preference'});
  await lightCtx.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
  const lightPage=await lightCtx.newPage();
  lightPage.on('pageerror',e=>faults.push(e.message));
  await lightPage.route('**/pagefind/**',r=>r.abort());
  await lightPage.goto(origin+'/');
  await lightPage.locator('header [data-search-trigger]').click();
  await lightPage.locator('[data-search-input]').fill('RoboMaster');
  await lightPage.waitForFunction(()=>document.querySelector('[data-search-announcement]')?.textContent?.startsWith('Search is unavailable'));
  await lightPage.unroute('**/pagefind/**');
  await lightPage.locator('[data-search-retry]').click();
  await lightPage.waitForFunction(()=>document.querySelector('[data-search-results] a')?.getAttribute('href')?.includes('/projects/robomaster-2026-engineering-robot/'));
  await lightCtx.close();

  // Narrow mobile header keeps Row 1 (brand + search) and Row 2 (local + external) cleanly separated across 320-560px.
  await page.goto(origin+'/');
  for(const width of [320,390,480,560]){
    await page.setViewportSize({width,height:844});
    const nav=await page.evaluate(()=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect();
      const brand=rect('header .brand'),search=rect('header .hc-header__search');
      const local=rect('header .local'),ext=rect('header .external');
      const localLinks=[...document.querySelectorAll('header .local a')];
      const extLinks=[...document.querySelectorAll('header .external a')];
      return {
        overflow:document.documentElement.scrollWidth>innerWidth+1,
        viewport:innerWidth,
        brand:{l:brand.left,r:brand.right,t:brand.top,b:brand.bottom},
        search:{l:search.left,r:search.right,t:search.top,b:search.bottom},
        local:{l:local.left,r:local.right,t:local.top,b:local.bottom},
        ext:{l:ext.left,r:ext.right,t:ext.top,b:ext.bottom},
        row2Gap:extLinks[0].getBoundingClientRect().left-localLinks.at(-1).getBoundingClientRect().right,
      };
    });
    assert.equal(nav.overflow,false,'narrow header overflow at '+width);
    assert(Math.abs(nav.brand.t-nav.search.t)<=4,'Row 1 brand/search vertical alignment at '+width);
    assert(nav.search.l>=nav.brand.r+12,'Row 1 brand/search separation at '+width);
    assert(nav.search.r<=nav.viewport,'Row 1 search within viewport at '+width);
    assert(nav.local.t>=nav.brand.b-1,'Row 2 local sits below Row 1 at '+width);
    assert(Math.abs(nav.local.t-nav.ext.t)<=4,'Row 2 local/external sit on same row at '+width);
    assert(nav.row2Gap>=12,'Row 2 local/external clean separation at '+width);
    assert(nav.ext.r<=nav.viewport,'Row 2 external within viewport at '+width);
  }

  // Mobile modal search opens, locks scroll, searches, and releases scroll on close.
  await page.setViewportSize({width:390,height:844});
  await page.locator('header [data-search-trigger]').click();
  assert.equal(await dialog.evaluate(el=>el.open&&el.matches(':modal')),true,'mobile search opens as modal sheet');
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden','mobile modal locks body scroll');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.site-search__message nav')).paddingTop),'0px','mobile browse nav has zero leaked padding');
  await input.fill('PubMed');
  await page.waitForFunction(()=>document.querySelector('[data-search-results]')?.textContent?.includes('Retrieval'));
  await page.locator('[data-search-close]').click();
  await page.waitForFunction(()=>!document.querySelector('[data-search-dialog]').open&&document.body.style.overflow!=='hidden');

  // No-JS /search/ keeps dialog closed and exposes static project links without leaking arbitrary query params.
  const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  const noJsPage=await noJs.newPage();
  await noJsPage.goto(origin+'/search/?q=PubMed&synthetic=1');
  assert.equal(await noJsPage.locator('[data-search-dialog]').evaluate(el=>el.open),false,'no-JS search dialog remains closed');
  assert.equal(await noJsPage.locator('[data-search-reopen]').isVisible(),false,'no-JS hides JS-only reopen button');
  assert(await noJsPage.locator('.archive-row a[href="/projects/ai-retrieval-tool/"]').isVisible(),'no-JS retains static project archive links');
  assert.equal(await noJsPage.locator('a[href*="synthetic=1"]').count(),0,'no-JS never leaks arbitrary query parameters');
  await noJs.close();

  assert.deepEqual(faults,[]);
  await context.close();
  console.log('Engineering release browser PASS: 196 no-JS pages, native target/fragment/query contract, 5 uncaptured paths, 6 surfaces × 9 widths, narrow 320-560px header geometry, synthetic FK, and shared Pagefind SearchDialog.');
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
