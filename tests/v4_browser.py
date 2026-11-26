from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import json, subprocess, tempfile
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
try:
 with sync_playwright() as p, tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for width,height in [(1440,900),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},accept_downloads=True,reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base+'/v4/index.html')
   page.frame_locator('#frame').locator('h1').wait_for();assert page.locator('#sources a').count()>0
   page.locator('#theme').select_option('editorial');assert page.locator('#export').is_disabled()
   page.locator('#approve').check();assert page.locator('#export').is_enabled()
   page.locator('#sections input').first.fill('Updated concept')
   page.wait_for_function("document.querySelector('#frame').srcdoc.includes('Updated concept')")
   assert page.locator('#export').is_disabled()
   page.locator('#add').click();assert page.locator('.section-edit').count()==5
   page.locator('#approve').check()
   with page.expect_download() as d: page.locator('#export').click()
   html=d.value.path().read_text();assert 'Updated concept' in html and 'CONCEPT / DRAFT' in html and '<script' not in html
   page.locator('#import-spec').set_input_files({'name':'spec.json','mimeType':'application/json','buffer':json.dumps({'version':1,'brand':'Imported draft','lang':'en','theme':'kinetic','sections':[{'type':'hero','title':'Imported draft','body':'A concept'},{'type':'contact','title':'Next','body':'Review required'}]}).encode()})
   page.wait_for_function("document.querySelector('#frame').srcdoc.includes('Imported draft')")
   assert page.locator('#export').is_disabled()
   page.locator('#mobile').click();assert page.locator('#preview').evaluate("e=>e.classList.contains('mobile')")
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
   violations=page.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)")
   assert not violations,violations
   assert not errors,errors
   print(f'PASS V4 {width}x{height}: retrieval, assembly, edit, approval reset, HTML export, accessibility')
   page.close()
  page=browser.new_page(viewport={'width':1000,'height':700},reduced_motion='reduce')
  page.goto(base+'/v4/index.html');page.frame_locator('#frame').locator('h1').wait_for();page.wait_for_timeout(200)
  frame=page.locator('#frame');a=Path(td)/'approved.png';b=Path(td)/'same.png';c=Path(td)/'changed.png'
  frame.screenshot(path=str(a));frame.screenshot(path=str(b))
  same=subprocess.run(['node','v4/visual-check.mjs',str(a),str(b),str(Path(td)/'diff.png'),'0'],cwd=root,capture_output=True,text=True)
  assert same.returncode==0 and json.loads(same.stdout)['changed']==0,same.stderr
  page.locator('#theme').select_option('editorial');page.wait_for_timeout(300);frame.screenshot(path=str(c))
  changed=subprocess.run(['node','v4/visual-check.mjs',str(a),str(c),str(Path(td)/'diff.png'),'0.01'],cwd=root,capture_output=True,text=True)
  assert changed.returncode==1 and json.loads(changed.stdout)['ratio']>.01,changed.stderr
  page.screenshot(path=str(root/'v4-preview.png'),full_page=True)
  print('PASS real browser screenshots: identical and intentional theme regression detected')
  page.close()
  page=browser.new_page(viewport={'width':1280,'height':900},accept_downloads=True)
  page.goto(base+'/v3/index.html?fallback');page.wait_for_function("!document.querySelector('#export-glb').disabled")
  with page.expect_download() as d:page.locator('#export-glb').click()
  path=Path(td)/'asset.glb';d.value.save_as(path)
  check=subprocess.run(['node','v4/asset-check.mjs',str(path)],cwd=root,capture_output=True,text=True)
  assert check.returncode==0 and json.loads(check.stdout)['errors']==0,(check.stdout,check.stderr)
  print('PASS Khronos GLB validator on actual V3 exported model')
  browser.close()
finally:
 server.shutdown();server.server_close()
