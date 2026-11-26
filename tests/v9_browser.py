from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import json,tempfile
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
try:
 with sync_playwright() as p, tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  page=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'/v9/index.html')
  frame=page.frame_locator('#frame')
  frame.locator('#shader[data-renderer="webgl"]').wait_for(timeout=30000)
  for direction,layout,effect in [('editorial','split','grain'),('cinema','stack','contour'),('lab','grid','prism')]:
   page.locator('#direction').select_option(direction)
   frame.locator('.component.'+layout).wait_for()
   frame.locator('#shader[data-renderer="webgl"]').wait_for(timeout=30000)
   assert effect.upper() in frame.locator('.art-label').inner_text()
   before=frame.locator('#shader').evaluate('c=>c.toDataURL()')
   page.locator('#phase').evaluate("(e)=>{e.value=e.value==='0'?'0.5':'0';e.dispatchEvent(new Event('input'))}")
   frame.locator('#shader[data-renderer="webgl"]').wait_for(timeout=30000)
   after=frame.locator('#shader').evaluate('c=>c.toDataURL()')
   assert before!=after,'Shader did not change'
  for k in ['bg','fg','accent']:
   page.locator('#'+k).evaluate("(e)=>{e.value='#ffffff';e.dispatchEvent(new Event('input'))}")
  page.locator('#audit').click();assert 'text-contrast' in page.locator('#report').inner_text()
  page.locator('#step').click();assert json.loads(page.locator('#report').inner_text())['stage']=='repair'
  page.reload();frame.locator('#shader[data-renderer="webgl"]').wait_for(timeout=30000)
  page.locator('#resume').click();r=json.loads(page.locator('#report').inner_text());assert r['stage']=='review' and r['revision']==1
  assert not r['history'][-1]['issues']
  page.locator('#approve').check()
  page.locator('#title').fill('Revised component');assert page.locator('#export').is_disabled()
  page.locator('#render').click();frame.locator('h1').get_by_text('Revised component').wait_for()
  page.locator('#approve').check()
  with page.expect_download() as d:page.locator('#export').click()
  path=Path(td)/'component.html';d.value.save_as(path)
  page.screenshot(path=str(root/'v9-preview.png'),full_page=True);assert not errors,errors
  page.close()
  ctx=browser.new_context(offline=True,viewport={'width':390,'height':844})
  q=ctx.new_page();q.goto(path.as_uri());q.locator('#shader[data-renderer="webgl"]').wait_for(timeout=30000)
  assert q.locator('h1').inner_text()=='Revised component'
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  ctx.close()
  print('PASS V9 three WebGL shaders, phase changes, contrast repair, checkpoint resume, approval reset, offline mobile export')
  browser.close()
finally:
 server.shutdown();server.server_close()
