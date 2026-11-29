from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from functools import partial
import os,json
root=Path(__file__).resolve().parents[1]; out=Path(os.environ.get('FACTORY_QA_DIR','/mnt/data'));out.mkdir(exist_ok=True,parents=True)
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)));Thread(target=srv.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{srv.server_port}/v12/factory.html'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto('about:blank');page.evaluate("window.testStore={}; Object.defineProperty(window,'localStorage',{value:{getItem:k=>testStore[k]??null,setItem:(k,v)=>testStore[k]=v,clear:()=>window.testStore={}},configurable:true})");html=(root/'v12/factory.html').read_text();page.set_content(html);page.wait_for_selector('.layer');assert page.locator('.layer').count()==3
  page.screenshot(path=str(out/'factory-desktop.png'),full_page=True,animations='disabled')
  page.locator('#title').fill('Updated headline');page.frame_locator('#preview').locator('h1').filter(has_text='Updated headline').wait_for();page.locator('#palette button').nth(1).click();assert page.locator('.layer').count()==4
  page.locator('#layers .layer').last.locator('button').nth(1).click();assert 'text' in page.locator('.layer').nth(2).inner_text()
  page.locator('#palette button').nth(3).drag_to(page.locator('.layer').first);assert page.locator('.layer').count()==5;assert 'cta' in page.locator('.layer').first.inner_text()
  page.locator('.layer').first.locator('.handle').drag_to(page.locator('.layer').last);assert 'hero' in page.locator('.layer').first.inner_text()
  page.locator('[data-width="390"]').click();assert page.frame_locator('#preview').locator('body').evaluate('(e)=>innerWidth')==390;page.locator('#spatial').click();assert page.locator('#spatial').get_attribute('aria-pressed')=='true';page.locator('#save').click();saved=page.evaluate("testStore");page.goto('about:blank');page.evaluate("s=>{window.testStore=s;Object.defineProperty(window,'localStorage',{value:{getItem:k=>testStore[k]??null,setItem:(k,v)=>testStore[k]=v,clear:()=>window.testStore={}},configurable:true})}",saved);page.set_content(html);assert page.locator('.layer').count()==5
  with page.expect_download() as dl:page.locator('#export').click()
  content=Path(dl.value.path()).read_text();assert 'Updated headline' in content and '<script>' not in content
  page.evaluate("window.fetch=async p=>({ok:true,json:async()=>p.endsWith('models')?{available:true,models:[{name:'fixture-local'}]}:{design:{title:'Fixture proposal',body:'Fixture body',cta:'Fixture link',bg:'#ffffff',fg:'#111111',accent:'#116655'}}})");page.locator('#connect').click();page.locator('#model').select_option('fixture-local');page.locator('#brief').fill('Test fixture only');assert page.locator('#generate').is_disabled();page.locator('#consent').check();page.locator('#generate').click();page.locator('#proposal').filter(has_text='Fixture proposal').wait_for();assert page.locator('#title').input_value()!='Fixture proposal';page.locator('#apply').click();assert page.locator('#title').input_value()=='Fixture proposal';assert page.locator('#generate').is_disabled()
  page.evaluate("window.fetch=async()=>({ok:false,status:503,json:async()=>({error:'Fixture offline'})})");page.locator('#connect').click();page.locator('#aiStatus').filter(has_text='Fixture offline').wait_for();assert page.locator('#generate').is_disabled()
  page.goto('about:blank');page.set_content(html);page.set_viewport_size({'width':390,'height':844});page.locator('[data-width="390"]').click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(out/'factory-mobile.png'),full_page=True,animations='disabled');page.set_viewport_size({'width':320,'height':740});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.emulate_media(reduced_motion='reduce');page.locator('#spatial').click();assert page.locator('#screen').evaluate('(e)=>getComputedStyle(e).transform')=='none';assert not errors,errors;b.close()
 print('PASS: real Chromium live preview, drag add/reorder, button reorder, device width, spatial switch, storage fixture restore, export, mocked AI explicit apply/offline, 390/320 widths, reduced motion, no JS errors.')
finally:srv.shutdown()
