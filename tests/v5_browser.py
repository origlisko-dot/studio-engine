from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}/v5/index.html"
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for width,height in [(1440,900),(768,1024),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='no-preference')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base+'?fallback')
   page.wait_for_function("document.querySelector('#renderer').textContent==='STATIC FALLBACK'")
   page.locator('.lede .cta').focus();page.keyboard.press('Enter')
   page.wait_for_function("location.hash==='#experience'")
   page.evaluate("window.scrollTo(0,document.querySelector('#experience').offsetTop+innerHeight)")
   page.wait_for_function("parseInt(document.querySelector('#progress').textContent)>0")
   page.locator('[data-color="#37628a"]').click();assert page.locator('[data-color="#37628a"]').get_attribute('aria-pressed')=='true'
   assert 'Ocean' in page.locator('#finish-status').inner_text()
   page.locator('#reduce').click();assert page.locator('#progress').inner_text()=='0%'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
   violations=page.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)")
   assert not violations,violations
   assert not errors,errors
   print(f'PASS V5 {width}x{height}: navigation, scroll, finish, reduced motion, fallback, axe')
   page.close()
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base)
  page.wait_for_function("document.querySelector('#stage').dataset.renderer==='three'",timeout=30000)
  page.locator('#next-angle').click();page.locator('[data-color="#aeb8c8"]').click()
  assert page.locator('#stage canvas').count()==1
  assert not errors,errors
  page.screenshot(path=str(root/'v5-preview.png'),full_page=True)
  print('PASS V5 actual WebGL, orbit, finish and screenshot')
  browser.close()
finally:
 server.shutdown();server.server_close()
