from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import json,struct,zipfile,tempfile
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
def fixture():
 doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0}}]}],'buffers':[{'byteLength':36}],'bufferViews':[{'buffer':0,'byteLength':36}],'accessors':[{'bufferView':0,'componentType':5126,'count':3,'type':'VEC3','min':[0,0,0],'max':[1,1,0]}]}
 j=json.dumps(doc).encode();j+=b' '*((-len(j))%4);b=struct.pack('<9f',0,0,0,1,0,0,0,1,0)
 return struct.pack('<III',0x46546c67,2,28+len(j)+len(b))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(b),0x004e4942)+b
try:
 with sync_playwright() as p,tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce',accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  page.goto(base+'/v10/index.html');frame=page.frame_locator('#frame')
  frame.locator('#stage[data-ready="true"]').wait_for(timeout=45000)
  page.locator('#asset').set_input_files({'name':'fixture.glb','mimeType':'model/gltf-binary','buffer':fixture()})
  page.wait_for_function("document.querySelector('#asset-count').textContent==='1' && !document.querySelector('#asset-select').disabled")
  page.locator('#asset-select').select_option(index=1)
  page.locator('#generate').click()
  frame.locator('#shader[data-renderer="webgl"]').wait_for(timeout=45000)
  frame.locator('#stage[data-ready="true"]').wait_for(timeout=45000)
  for x in page.locator('#component-fields input[type=color]').all():
   x.evaluate("(e)=>{e.value='#ffffff';e.dispatchEvent(new Event('input'))}")
  page.locator('#step').click();assert json.loads(page.locator('#report').inner_text())['stage']=='repair'
  page.locator('#auto').click();assert json.loads(page.locator('#report').inner_text())['stage']=='review'
  page.locator('#slug').fill('services');page.locator('#page-title').fill('Services');page.locator('#add-page').click()
  page.locator('#fields input').first.fill('Updated service')
  page.locator('#note').fill('Approved contrast correction');page.locator('#record').click()
  page.locator('#save').click();page.wait_for_function("document.querySelector('#rev').textContent==='1'")
  pid=page.locator('#saved').input_value()
  page.reload();page.wait_for_function("document.querySelector('#saved').options.length>0 && !document.querySelector('#load').disabled")
  page.locator('#saved').select_option(pid);page.locator('#load').click()
  page.wait_for_function("document.querySelector('#status').textContent.includes('שוחזר')")
  assert page.locator('#asset-count').inner_text()=='1'
  assert 'Approved contrast correction' in page.locator('#memory').inner_text()
  assert json.loads(page.locator('#report').inner_text())['stage']=='review'
  page.locator('#page').select_option('services');frame.locator('h1').get_by_text('Updated service').wait_for()
  assert page.locator('#fields input').first.input_value()=='Updated service'
  page.locator('#page').select_option('index');frame.locator('#shader[data-renderer="webgl"]').wait_for(timeout=45000)
  page.locator('#approve').check();assert page.locator('#export').is_enabled()
  page.locator('#brand').fill('FORM Revised');assert page.locator('#export').is_disabled()
  page.locator('#refresh').click();page.wait_for_function("!document.querySelector('#refresh').disabled")
  page.locator('#approve').check()
  with page.expect_download() as d:page.locator('#export').click()
  out=root/'v10-export.zip';d.value.save_as(out)
  with zipfile.ZipFile(out) as z:
   assert z.testzip() is None and 'services.html' in z.namelist();z.extractall(td)
  # Two independent reads cannot overwrite a newer revision.
  assert page.evaluate("""async id=>{const m=await import('/v10/core/store.mjs');const a=await m.loadProject(id),b=await m.loadProject(id);await m.saveProject(a);try{await m.saveProject(b);return false}catch(e){return e.message.includes('Revision conflict')}}""",pid)
  page.screenshot(path=str(root/'v10-preview.png'),full_page=True);assert not errors,errors
  page.close()
  ctx=browser.new_context(offline=True,viewport={'width':390,'height':844},reduced_motion='reduce')
  q=ctx.new_page();q.goto((Path(td)/'index.html').as_uri());q.locator('#stage[data-ready="true"]').wait_for(timeout=45000);q.locator('#shader[data-renderer="webgl"]').wait_for(timeout=45000)
  assert q.locator('h1').count()==1 and q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  q.locator('nav a[href="services.html"]').click();assert q.locator('h1').inner_text()=='Updated service'
  ctx.close()
  mobile=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce');mobile.goto(base+'/v10/index.html');mobile.wait_for_function("!document.querySelector('#refresh').disabled")
  assert mobile.evaluate('document.documentElement.scrollWidth<=innerWidth')
  mobile.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
  violations=mobile.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)")
  assert not violations,violations
  print('PASS V10 asset library, integrated 3D and shader, checkpoint, page edit, persistence, revision conflict, offline ZIP and mobile axe')
  browser.close()
finally:
 server.shutdown();server.server_close()
