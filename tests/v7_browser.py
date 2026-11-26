from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import json, struct, zlib
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
def fixture():
 def chunk(t,d):return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
 png=b"\x89PNG\r\n\x1a\n"+chunk(b'IHDR',struct.pack(">IIBBBBB",2,2,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b'\x00\xff\x00\x00\x00\xff\x00\x00\x00\x00\xff\xff\xff\x00'))+chunk(b'IEND',b'')
 data=struct.pack("<15f",0,0,0,1,0,0,0,1,0,0,0,1,0,0,1)+png
 data+=b'\x00'*((-len(data))%4)
 doc={"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{"POSITION":0,"TEXCOORD_0":1},"material":0}]}],"buffers":[{"byteLength":len(data)}],"bufferViews":[{"buffer":0,"byteLength":36},{"buffer":0,"byteOffset":36,"byteLength":24},{"buffer":0,"byteOffset":60,"byteLength":len(png)}],"accessors":[{"bufferView":0,"componentType":5126,"count":3,"type":"VEC3","min":[0,0,0],"max":[1,1,0]},{"bufferView":1,"componentType":5126,"count":3,"type":"VEC2"}],"images":[{"bufferView":2,"mimeType":"image/png"}],"textures":[{"source":0}],"materials":[{"doubleSided":True,"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicFactor":0}}]}
 j=json.dumps(doc).encode();j+=b" "*((-len(j))%4)
 return struct.pack("<III",0x46546c67,2,28+len(j)+len(data))+struct.pack("<II",len(j),0x4e4f534a)+j+struct.pack("<II",len(data),0x004e4942)+data
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce',accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'/v7/index.html');page.locator('#refresh').wait_for();page.wait_for_function("!document.querySelector('#editor').disabled")
  frame=page.frame_locator('#frame');frame.locator('#stage[data-ready="true"]').wait_for(timeout=45000)
  page.locator('#brief').fill('fashion shop retail');page.locator('#brief-form button').click();page.wait_for_function("!document.querySelector('#editor').disabled");assert page.locator('#theme').input_value()=='editorial'
  page.locator('#sections input').first.fill('FORM / Textile concept');page.locator('#add').click();assert page.locator('#export').is_disabled()
  assert page.locator('#sections input').first.input_value()=='FORM / Textile concept', 'Edit lost on adding section'
  page.locator('#glb').set_input_files({'name':'textured.glb','mimeType':'model/gltf-binary','buffer':fixture()});page.wait_for_function("document.querySelector('#shape').value==='imported'")
  page.locator('#refresh').click();page.wait_for_function("!document.querySelector('#editor').disabled")
  frame.locator('#stage[data-ready="true"][data-images="1"]').wait_for(timeout=45000)
  assert frame.locator('h1').inner_text()=='FORM / Textile concept', 'Preview lost title before save'
  page.locator('#save').click();page.wait_for_function("document.querySelector('#status').textContent.includes('נשמרו')")
  page.reload();page.wait_for_function("!document.querySelector('#editor').disabled");page.locator('#load').click();page.wait_for_function("document.querySelector('#status').textContent.includes('שוחזרו')")
  frame.locator('#stage[data-ready="true"][data-images="1"]').wait_for(timeout=45000)
  assert page.locator('#sections input').first.input_value()=='FORM / Textile concept'
  page.locator('#mobile').click();assert page.locator('#preview').evaluate("e=>e.classList.contains('mobile')")
  page.locator('#approve').check()
  with page.expect_download() as d:page.locator('#export').click()
  path=root/'v7-export.html';d.value.save_as(path)
  assert 'FORM / Textile concept' in path.read_text()
  page.locator('#desktop').click()
  assert not errors,errors
  page.screenshot(path=str(root/'v7-preview.png'),full_page=True)
  page.close()
  offline=browser.new_context(offline=True,viewport={'width':390,'height':844},reduced_motion='reduce')
  page=offline.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));requests=[];page.on('request',lambda r:requests.append(r.url))
  page.goto(path.as_uri());page.locator('#stage[data-ready="true"][data-images="1"]').wait_for(timeout=45000)
  page.locator('#next').click();assert page.locator('#time-label').inner_text()=='25%'
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not any(x.startswith(('http:','https:')) for x in requests),requests
  assert not errors,errors
  print('PASS V7 textured GLB, design search, section editing, IndexedDB restore, standalone offline WebGL export, mobile controls')
  offline.close()
  page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
  page.goto(base+'/v7/index.html');page.wait_for_function("!document.querySelector('#editor').disabled")
  page.locator('#glb').set_input_files({'name':'bad.glb','mimeType':'model/gltf-binary','buffer':b'bad'});page.wait_for_function("document.querySelector('#status').textContent.includes('GLB size')")
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  print('PASS V7 invalid GLB rejected, mobile editor layout')
  browser.close()
finally:
 server.shutdown();server.server_close()
