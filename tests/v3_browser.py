from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import json, struct
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/v3/index.html"
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for width,height in [(1440,900),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},accept_downloads=True,reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(url+'?fallback');page.wait_for_function("document.querySelector('#renderer').textContent==='STATIC FALLBACK'")
   page.locator('#brief').fill('product industrial 3d');page.locator('#brief-form button').click();assert 'Product cinema' in page.locator('.recommendation').first.inner_text()
   page.locator('#time').evaluate("(e)=>{e.value='.25';e.dispatchEvent(new Event('input'))}")
   page.locator('#key').click();assert page.locator('#keys button').count()==4
   with page.expect_download() as d: page.locator('#export-json').click()
   data=json.loads(d.value.path().read_text());assert len(data['frames'])==4
   page.locator('#play').click();assert page.locator('#play').get_attribute('aria-pressed')=='false'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
   result=page.evaluate("async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})")
   violations=[(v['id'],v['impact']) for v in result['violations']]
   assert not violations,violations
   assert not errors,errors
   print(f'PASS V3 {width}x{height}: timeline, recommendation, reduced motion, axe, fallback, JSON export')
   page.close()
  page=browser.new_page(viewport={'width':1280,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url)
  page.wait_for_function("document.querySelector('#scene').dataset.renderer==='webgl'",timeout=35000)
  page.locator('#asset').select_option('ring');page.locator('#finish').select_option('cobalt');page.locator('#shader').select_option('2')
  with page.expect_download() as d: page.locator('#export-glb').click()
  raw=d.value.path().read_bytes();magic,version,length=struct.unpack_from('<4sII',raw);assert magic==b'glTF' and version==2 and length==len(raw)
  chunk_len,chunk_type=struct.unpack_from('<II',raw,12);doc=json.loads(raw[20:20+chunk_len]);assert doc['meshes'] and doc['materials']
  assert not errors,errors
  page.screenshot(path=str(root/'v3-preview.png'),full_page=True)
  print('PASS V3 WebGL, shader selection, material/mesh switch, GLB structure and screenshot capture')
  browser.close()
finally:
 server.shutdown();server.server_close()
