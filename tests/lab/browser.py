"""Real browser tests against explicitly enabled Lab dev; no external navigation."""
import os, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
SITE = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:42917/__lab-preview/fk/'
OUT = Path(os.environ.get('LAB_FK_PROOF', '.'))
OUT.mkdir(exist_ok=True)
SEL = '[data-lab-fk]'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True, executable_path=os.environ.get('CHROME'), args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'])
 report={}
 with browser.new_context(viewport={'width':1440,'height':1000}) as c:
  page=c.new_page();requests=[];errors=[]
  page.on('request',lambda q: requests.append(q.url));page.on('pageerror',lambda e:errors.append(str(e)))
  resp=page.goto(SITE);assert resp.status==200 and 'noindex' in resp.headers['x-robots-tag']
  page.wait_for_selector('[data-fk-toggle]');initial_count=len(requests);assert not any('/fk/render.mjs' in q or 'three' in q.lower() for q in requests),requests
  value=page.locator('[data-tcp="0"]').inner_text();page.locator('#fk-j1').focus();page.keyboard.press('ArrowLeft');assert page.locator('[data-tcp="0"]').inner_text()!=value
  page.locator('[data-fk-reset]').click();assert page.locator('[data-tcp="0"]').inner_text()==value
  page.locator('[data-fk-toggle]').click();page.wait_for_function("document.querySelector('[data-fk-status]').textContent.startsWith('3D')",timeout=20000)
  canvas=page.locator(SEL+' canvas');assert canvas.is_visible()
  canvas.focus();page.keyboard.press('ArrowRight');page.wait_for_timeout(120)
  page.screenshot(path=str(OUT/'lab-desktop-3d.png'),full_page=True)
  page.locator('[data-fk-toggle]').click();assert page.locator('[data-fk-drawing]').is_visible()
  assert any('/fk/render.mjs' in q for q in requests[initial_count:]);assert not errors,errors
  report['desktop']='real Chromium software WebGL; lazy request, keyboard FK, reset, orbit, return 2D, no errors'
 with browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce') as c:
  page=c.new_page();page.goto(SITE);page.wait_for_selector('[data-fk-toggle]');assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  slider=page.locator('#fk-j0');slider.scroll_into_view_if_needed();box=slider.bounding_box();page.touchscreen.tap(box['x']+box['width']*.95,box['y']+box['height']/2);assert page.locator('[data-angle="0"]').inner_text()!='10°'
  slider.focus();page.keyboard.press('End');assert page.locator('[data-angle="0"]').inner_text()=='170°'
  page.locator('[data-fk-reset]').tap();assert page.locator('[data-angle="0"]').inner_text()=='10°'
  assert page.evaluate("document.querySelector('[data-lab-fk]').getAnimations({subtree:true}).length===0")
  page.locator('[data-fk-toggle]').tap();page.wait_for_function("document.querySelector('[data-fk-status]').textContent.startsWith('3D')")
  canvas=page.locator(SEL+' canvas');canvas.scroll_into_view_if_needed();box=canvas.bounding_box();x=box['x']+box['width']*.3;y=box['y']+box['height']*.5
  before=canvas.screenshot();cdp=c.new_cdp_session(page)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+62,'y':y+8}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  page.wait_for_timeout(120);assert canvas.screenshot()!=before
  page.screenshot(path=str(OUT/'lab-mobile-3d.png'),full_page=True)
  report['mobile']='390 CSS px touch slider/reset/3D orbit, keyboard limit, no horizontal overflow; reduced-motion no active animations'
 with browser.new_context() as c:
  page=c.new_page();page.add_init_script("const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(n,...a){return n.includes('webgl')?null:g.call(this,n,...a)}")
  page.goto(SITE);page.locator('[data-fk-toggle]').click();page.wait_for_function("document.querySelector('[data-fk-status]').textContent.includes('UNAVAILABLE')");assert page.locator('[data-fk-drawing]').is_visible()
  page.locator('#fk-j0').focus();page.keyboard.press('Home');assert page.locator('[data-angle="0"]').inner_text()=='-170°'
  report['no_webgl']='interactive 2D and exact limit remain available'
 with browser.new_context() as c:
  page=c.new_page();page.goto(SITE);page.locator('[data-fk-toggle]').click();page.wait_for_function("document.querySelector('[data-fk-status]').textContent.startsWith('3D')")
  assert page.locator(SEL+' canvas').evaluate("(c)=>{const e=c.getContext('webgl2').getExtension('WEBGL_lose_context');if(!e)return false;e.loseContext();return true}")
  page.wait_for_function("document.querySelector('[data-fk-status]').textContent.includes('LOST')");assert page.locator('[data-fk-drawing]').is_visible()
  page.locator('#fk-j0').focus();page.keyboard.press('End');assert page.locator('[data-angle="0"]').inner_text()=='170°';report['context_loss']='post-initialization WebGL context loss retains interactive drawing'
 with browser.new_context() as c:
  page=c.new_page();page.route('**/src/lab-preview/fk/render.mjs*',lambda route:route.abort())
  page.goto(SITE);page.locator('[data-fk-toggle]').click();page.wait_for_function("document.querySelector('[data-fk-status]').textContent.includes('UNAVAILABLE')");assert page.locator('[data-fk-drawing]').is_visible();report['load_failure']='renderer module network failure retains 2D drawing and controls'
 with browser.new_context(java_script_enabled=False) as c:
  page=c.new_page();page.goto(SITE); assert page.locator('[data-fk-drawing]').is_visible() and page.locator('[data-fk-reset]').is_disabled() and page.locator(SEL+' noscript p').is_visible()
  assert page.locator('[data-tcp="0"]').inner_text()=='310.8';report['no_js']='correct static drawing, TCP and disabled controls'
 browser.close()
 print(json.dumps(report,indent=2));(OUT/'browser-results.json').write_text(json.dumps(report,indent=2))
