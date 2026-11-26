from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import zipfile,tempfile
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
try:
 with sync_playwright() as p, tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce',accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'/v8/index.html');page.wait_for_function("!document.querySelector('#editor').disabled && document.querySelector('#frame').srcdoc.length>100")
  page.locator('#slug').fill('services');page.locator('#page-title').fill('Services');page.locator('#add-page').click()
  page.locator('#sections input').first.fill('Updated services');page.locator('#refresh').click();page.wait_for_function("document.querySelector('#frame').srcdoc.includes('Updated services')")
  page.frame_locator('#frame').locator('h1').get_by_text('Updated services').wait_for()
  page.locator('#note').fill('Use approved minimal typography');page.locator('#record').click()
  page.locator('#save').click();page.wait_for_function("document.querySelector('#status').textContent.includes('נשמרו')")
  page.reload();page.wait_for_function("!document.querySelector('#editor').disabled && document.querySelector('#frame').srcdoc.length>100");page.locator('#load').click()
  page.wait_for_function("document.querySelector('#status').textContent.includes('שוחזר')")
  assert 'Use approved minimal typography' in page.locator('#memory').inner_text()
  page.locator('#page').select_option('services');page.wait_for_function("document.querySelector('#frame').srcdoc.includes('Updated services')")
  assert page.locator('#sections input').first.input_value()=='Updated services'
  page.locator('#approve').check();assert page.locator('#export').is_enabled()
  page.locator('#sections input').first.fill('Final services');assert page.locator('#export').is_disabled()
  page.locator('#refresh').click();page.wait_for_function("!document.querySelector('#editor').disabled");page.locator('#approve').check()
  with page.expect_download() as d:page.locator('#export').click()
  path=root/'v8-export.zip';d.value.save_as(path)
  with zipfile.ZipFile(path) as z:
   assert z.testzip() is None and set(z.namelist())=={'index.html','about.html','contact.html','services.html'}
   z.extractall(td)
  page.screenshot(path=str(root/'v8-preview.png'),full_page=True);assert not errors,errors
  page.close()
  offline=browser.new_context(offline=True,viewport={'width':390,'height':844},reduced_motion='reduce')
  q=offline.new_page();q.goto((Path(td)/'services.html').as_uri());assert q.locator('h1').inner_text()=='Final services'
  q.locator('nav a[href="index.html"]').click();q.locator('#stage[data-ready="true"]').wait_for(timeout=45000)
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  q.locator('nav a[href="about.html"]').click();assert q.locator('h1').count()==1
  offline.close()
  print('PASS V8 page edit, memory persistence, approval reset, valid ZIP, offline page navigation and WebGL')
  browser.close()
finally:
 server.shutdown();server.server_close()
