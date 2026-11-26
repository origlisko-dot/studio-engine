from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for mode in ['cinema','editorial','lab']:
   for width,height in [(1440,900),(390,844)]:
    page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'/v5/directions/index.html?mode='+mode+'&fallback')
    page.locator('#steps button').first.wait_for()
    assert page.locator('body').get_attribute('data-mode')==mode
    assert page.locator('#stage').get_attribute('data-renderer')=='fallback'
    page.locator('#steps button').last.click();assert page.locator('#time').inner_text()=='100%'
    page.locator('[data-finish=cobalt]').click();assert page.locator('[data-finish=cobalt]').get_attribute('aria-pressed')=='true'
    if mode=='lab':
     page.locator('#progress').evaluate("(e)=>{e.value='.5';e.dispatchEvent(new Event('input'))}")
     assert page.locator('#time').inner_text()=='50%'
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
    violations=page.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)")
    assert not violations,(mode,width,violations)
    assert not errors,errors
    print(f'PASS direction {mode} {width}x{height} fallback, chapter controls, finish, accessibility')
    page.close()
   page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+'/v5/directions/index.html?mode='+mode)
   page.wait_for_function("document.querySelector('#stage').dataset.renderer==='webgl'",timeout=30000)
   page.locator('#steps button').last.click();page.locator('[data-finish=titanium]').click();page.locator('#right').click()
   assert int(page.locator('#stage').get_attribute('data-triangles'))>0
   page.wait_for_timeout(350)
   assert not errors,errors
   page.screenshot(path=str(root/('direction-'+mode+'.png')),full_page=True)
   print(f'PASS direction {mode}: actual WebGL, finish, orbit, screenshot')
   page.close()
  page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='no-preference')
  page.goto(base+'/v5/directions/index.html?mode=cinema&fallback')
  page.locator('#steps button').first.wait_for()
  page.evaluate("window.scrollTo(0,document.querySelector('#experience').offsetTop+innerHeight*.8)")
  page.wait_for_function("parseInt(document.querySelector('#time').textContent)>10")
  page.locator('#reduce').click();assert page.locator('#time').inner_text()=='0%'
  page.close()
  page=browser.new_page(viewport={'width':390,'height':844})
  page.goto(base+'/v5/brain/index.html');page.locator('.hit').first.wait_for();assert '60' in page.locator('#count').inner_text()
  page.locator('#q').fill('zzzzzz');page.locator('#form button').click();assert page.locator('.hit').count()==0
  page.locator('#q').fill('meshopt draco compression');page.locator('#form button').click();assert 'Mesh compression' in page.locator('.hit').first.inner_text()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  print('PASS Design Brain UI, no-match, source retrieval, mobile layout')
  browser.close()
finally:
 server.shutdown();server.server_close()
