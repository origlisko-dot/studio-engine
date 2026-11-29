"""Browser UI checks using the exact HTML, not the production HTTP server."""
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=Path(os.environ.get('SPATIAL_QA_DIR') or tempfile.mkdtemp(prefix='spatial-qa-'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
 page=b.new_page(viewport={'width':1440,'height':1000})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 def load(hash_value=""):
  page.goto("about:blank");page.reload();page.evaluate("h=>location.hash=h",hash_value);page.set_content((root/"v12/index.html").read_text(encoding="utf-8"))
 load();assert page.locator('.node').count()==6
 targets={'agents':'../v11/index.html','projects':'../v10/index.html#projects','web':'../v10/index.html#pages','assets':'../v10/index.html#assets','design':'../v10/index.html#components','quality':'../v10/index.html#agents'}
 for station,target in targets.items():
  page.locator(f'[data-station={station}]').click();assert page.locator('#open').get_attribute('href')==target;assert page.locator('.node[aria-pressed=true]').count()==1;assert page.url.endswith('#'+station)
 load("#quality");assert page.locator('[data-station=quality]').get_attribute('aria-pressed')=='true'
 page.locator('[data-station=agents]').focus();page.keyboard.press('Enter');assert page.url.endswith('#agents')
 page.locator('#flat').click();page.wait_for_function("getComputedStyle(document.querySelector('.node')).transform==='none'")
 page.locator('#flat').click();page.wait_for_function("getComputedStyle(document.querySelector('.node')).transform!=='none'")
 page.locator('#pause').click();assert page.locator('.core').evaluate('(e)=>getComputedStyle(e,"::before").animationPlayState')=='paused'
 page.evaluate("window.fetch=async()=>({ok:true,json:async()=>({available:true,models:[{name:'fixture'}]})})");page.locator('#check').click();page.wait_for_function("document.querySelector('#status').textContent.includes('1')")
 page.evaluate("window.fetch=async()=>({ok:false})");page.locator('#check').click();page.wait_for_function("document.querySelector('#status').textContent.includes('אין חיבור')")
 assert page.locator('#check').is_enabled();assert not errors,errors
 load();page.screenshot(path=str(out/'spatial-desktop.png'),full_page=True,animations='disabled')
 for width,height in [(390,844),(320,740)]:
  page.set_viewport_size({'width':width,'height':height});load();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');assert page.locator('.node').count()==6;page.locator('[data-station=web]').click();assert page.locator('#open').get_attribute('href')==targets['web'];page.screenshot(path=str(out/f'spatial-{width}.png'),full_page=True,animations='disabled')
 page.emulate_media(reduced_motion='reduce');load();assert page.locator('#pause').get_attribute('aria-pressed')=='true';assert page.locator('.core').evaluate('(e)=>getComputedStyle(e,"::before").animationName')=='none'
 assert not errors,errors;b.close()
print('PASS: six stations, URLs, hash persistence, keyboard, flat mode, pause, mocked Ollama success/failure, mobile 390/320 no overflow, reduced motion, no page errors.')
print("Screenshots:",out)
