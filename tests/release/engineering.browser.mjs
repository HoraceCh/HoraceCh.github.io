// Dedicated Engineering build acceptance; legacy Website suites remain separate.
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
  const page=await context.newPage(), faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  for(const route of ['/','/projects/','/lab/','/archive/','/search/','/projects/ai-retrieval-tool/']){
    assert.equal((await page.goto(origin+route,{waitUntil:'domcontentloaded'})).status(),200);
    assert(await page.locator('h1').first().isVisible(),route);
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:844});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width);
    }
  }
  await page.goto(origin+'/lab/');
  await page.locator('[data-pose="1"]').click();
  const tcp=()=>page.locator('[data-tcp]').evaluateAll(nodes=>nodes.map(n=>n.value));
  assert.deepEqual(await tcp(),['470.0','0.0','120.0']);
  await page.locator('[data-pose="2"]').click();
  assert.deepEqual(await tcp(),['0.0','0.0','590.0']);
  await page.locator('[data-fk-reset]').click();
  assert.equal(await page.locator('[data-joint="0"]').inputValue(),'10');
  await page.goto(origin+'/search/?q=PubMed');
  await page.locator('#query').fill('PubMed');
  await page.waitForFunction(()=>document.querySelector('#lookup ul')?.textContent?.includes('Retrieval'));
  assert.deepEqual(faults,[]);
  await context.close();
  console.log('Engineering release browser PASS: 196 no-JS pages, native target/fragment/query contract, 5 uncaptured paths, 6 surfaces × 2 widths, synthetic FK and project search.');
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
