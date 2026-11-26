from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,time,urllib.request
root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','tests/v11-server.mjs'],cwd=root)
base='http://127.0.0.1:18992'
try:
 for _ in range(60):
  try:
   urllib.request.urlopen(base+'/api/v11/models',timeout=1).close();break
  except Exception:time.sleep(.2)
 else:raise RuntimeError('Fixture server unavailable')
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'/v10/index.html');page.wait_for_function("!document.querySelector('#save').disabled && document.querySelector('#frame').srcdoc.length>100")
  page.locator('#save').click();page.wait_for_function("document.querySelector('#rev').textContent==='1'")
  pid=page.locator('#saved').input_value()
  page.goto(base+'/v11/index.html');page.wait_for_function("document.querySelector('#project').options.length>1")
  page.locator('#project').select_option(pid);page.locator('#load').click();page.wait_for_function("document.querySelector('#status').textContent.includes('r1')")
  page.locator('#connect').click();page.wait_for_function("document.querySelector('#text-model').options.length>1 && !document.querySelector('#text-model').disabled")
  page.locator('#text-model').select_option('fixture-text');page.locator('#embed-model').select_option('fixture-embed')
  assert page.locator('#run').is_disabled()
  page.locator('#consent').check();page.locator('#run').click()
  frame=page.frame_locator('#frame');frame.locator('h1').get_by_text('Mock concept').wait_for()
  page.wait_for_function("!document.querySelector('#initial').disabled")
  assert page.locator('#apply').is_disabled()
  page.locator('#initial').click();page.locator('#revised').click()
  page.locator('#approve').check();page.screenshot(path=str(root/'v11-preview.png'),full_page=True)
  page.locator('#apply').click();page.wait_for_function("document.querySelector('#status').textContent.includes('r2')")
  saved=page.evaluate("""async id=>{const m=await import('/v10/core/store.mjs');const p=await m.loadProject(id);return {revision:p.revision,title:p.component.title,fg:p.component.fg}}""",pid)
  assert saved=={'revision':2,'title':'Mock concept','fg':'#000000'},saved
  assert not errors,errors
  mobile=browser.new_page(viewport={'width':390,'height':844});mobile.goto(base+'/v11/index.html');mobile.locator('#connect').wait_for()
  assert mobile.evaluate('document.documentElement.scrollWidth<=innerWidth')
  print('PASS V11 browser with explicit MOCK backend: connection, consent, hybrid proposal, preview, approval, V10 revision save, mobile layout')
  browser.close()
finally:
 server.terminate();server.wait(timeout=10)
