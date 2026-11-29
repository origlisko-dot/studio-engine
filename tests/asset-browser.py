"""Run against an already running local server: npm run serve:ai."""
import json,os,struct,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get('STUDIO_URL','http://127.0.0.1:8000').rstrip('/')
out=Path(os.environ.get('ASSET_QA_DIR') or tempfile.mkdtemp(prefix='asset-qa-'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--enable-webgl','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base+'/v12/asset-lab.html');page.locator('#sample').click()
 page.locator('#viewer-status').filter(has_text='המודל נטען').wait_for(timeout=20000)
 assert page.locator('#stage canvas').count()==1
 assert page.locator('#clips option').count()==1
 page.locator('#front').click();page.locator('#side').click();page.locator('#orbit').click();page.locator('#pause').click()
 page.locator('#play').click();page.wait_for_timeout(300);page.locator('#stop').click()
 page.locator('#metal').evaluate("(e)=>{e.value='.7';e.dispatchEvent(new Event('input'))}")
 page.locator('#apply').click();page.locator('#export').wait_for();page.wait_for_function("!document.querySelector('#export').disabled")
 with page.expect_download() as dl:page.locator('#export').click()
 data=Path(dl.value.path()).read_bytes();assert data[:4]==b'glTF'
 n=struct.unpack_from('<I',data,12)[0];j=json.loads(data[20:20+n]);assert j['materials'][0]['pbrMetallicRoughness']['metallicFactor']==.7;assert j['animations']
 page.screenshot(path=str(out/'asset-desktop.png'),full_page=True)
 with page.expect_download() as dl:page.locator('#handoff').click()
 package=out/'sample.form-asset.json';dl.value.save_as(package)
 page.goto(base+'/v12/factory.html');page.locator('#asset-import').set_input_files(str(package))
 page.frame_locator('#preview').locator('figure.model-asset').wait_for(timeout=15000)
 assert page.frame_locator('#preview').locator('a[download]').get_attribute('href').startswith('data:model/gltf-binary;base64,')
 with page.expect_download() as dl:page.locator('#export').click()
 assert 'Download 3D model' in Path(dl.value.path()).read_text()
 page.locator('#asset-remove').click();assert page.frame_locator('#preview').locator('figure.model-asset').count()==0
 page.goto(base+'/v12/asset-lab.html');page.set_viewport_size({'width':390,'height':844});page.emulate_media(reduced_motion='reduce');page.locator('#sample').click();page.locator('#viewer-status').filter(has_text='המודל נטען').wait_for(timeout=20000)
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');assert page.locator('#pause').get_attribute('aria-pressed')=='true';page.screenshot(path=str(out/'asset-mobile.png'),full_page=True)
 # A deliberately blocked module tests the fallback, not the real WebGL renderer.
 fallback=b.new_page();fallback.route('**/asset-viewer.mjs',lambda r:r.abort());fallback.goto(base+'/v12/asset-lab.html');fallback.locator('#sample').click();fallback.locator('#viewer-status').filter(has_text='הרינדור לא אומת').wait_for();assert fallback.locator('#export').is_enabled()
 assert not errors,errors
 b.close()
print('PASS: actual WebGL load, controls, edited GLB download, factory import/export, mobile, missing-renderer fallback. Screenshots:',out)
