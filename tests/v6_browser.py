from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import json, struct
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
def fixture():
 d={"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{"POSITION":0}}]}],"buffers":[{"byteLength":36}],"bufferViews":[{"buffer":0,"byteLength":36}],"accessors":[{"bufferView":0,"componentType":5126,"count":3,"type":"VEC3","min":[0,0,0],"max":[1,1,0]}]}
 j=json.dumps(d).encode();j+=b" "*((-len(j))%4);b=struct.pack("<9f",0,0,0,1,0,0,0,1,0)
 return struct.pack("<III",0x46546c67,2,28+len(j)+len(b))+struct.pack("<II",len(j),0x4e4f534a)+j+struct.pack("<II",len(b),0x004e4942)+b
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for width,height in [(1440,900),(390,844)]:
   page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce',accept_downloads=True)
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base+'/v6/index.html?fallback')
   page.locator('#keys button').first.wait_for();page.locator('#brief').fill('fashion shop retail');page.locator('#brain button').click();assert page.locator('#composition').input_value()=='editorial'
   page.locator('#apply').click();assert page.locator('#environment').input_value()=='gallery'
   page.locator('#time').evaluate("(e)=>{e.value='.25';e.dispatchEvent(new Event('input'))}");page.locator('#key').click();assert page.locator('#keys button').count()==4
   page.locator('#delete').click();assert page.locator('#keys button').count()==3
   page.locator('#play').click();assert page.locator('#play').get_attribute('aria-pressed')=='false'
   with page.expect_download() as d:page.locator('#export').click()
   data=json.loads(d.value.path().read_text());assert data['environment']=='gallery'
   data['environment']='night';page.locator('#project-file').set_input_files({'name':'project.json','mimeType':'application/json','buffer':json.dumps(data).encode()});page.wait_for_function("document.querySelector('#environment').value==='night'")
   page.locator('#glb').set_input_files({'name':'bad.glb','mimeType':'model/gltf-binary','buffer':b'bad'});page.wait_for_function("document.querySelector('#asset-info').textContent.includes('נדחה')")
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
   violations=page.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)")
   assert not violations,violations
   assert not errors,errors
   print(f'PASS V6 {width}x{height}: brain, composition, timeline, import/export, fallback, axe')
   page.close()
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce',accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base+'/v6/index.html')
  page.wait_for_function("document.querySelector('#stage').dataset.renderer==='webgl'",timeout=35000)
  page.locator('#glb').set_input_files({'name':'fixture.glb','mimeType':'model/gltf-binary','buffer':fixture()})
  page.wait_for_function("document.querySelector('#shape').value==='imported'",timeout=20000)
  assert '1 triangles' in page.locator('#asset-info').inner_text()
  assert page.locator('#material').input_value()=='original'
  with page.expect_download() as d:page.locator('#export').click()
  project=json.loads(d.value.path().read_text());assert project['shape']=='imported' and len(project['assetHash'])==64
  wrong={**project,'assetHash':'0'*64};page.locator('#project-file').set_input_files({'name':'wrong.json','mimeType':'application/json','buffer':json.dumps(wrong).encode()});page.wait_for_function("document.querySelector('#status').textContent.includes('SHA-256 mismatch')")
  page.locator('#project-file').set_input_files({'name':'correct.json','mimeType':'application/json','buffer':json.dumps(project).encode()});page.wait_for_function("document.querySelector('#status').textContent.includes('התאמת נכס נבדקה')")
  page.locator('#shape').select_option('ring')
  for material in ['glass','liquid','brushed','iridescent','ceramic']:page.locator('#material').select_option(material);page.wait_for_timeout(100)
  for env in ['gallery','laboratory','night']:page.locator('#environment').select_option(env);page.wait_for_timeout(100)
  assert page.locator('#stage canvas').count()==1
  page.screenshot(path=str(root/'v6-preview.png'),full_page=True)
  assert not errors,errors
  print('PASS V6 real WebGL, binary GLB import, matching/mismatching asset fingerprint, material/environment switching and export')
  browser.close()
finally:
 server.shutdown();server.server_close()
