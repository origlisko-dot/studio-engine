from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
url=(root/'index.html').as_uri()
with sync_playwright() as p:
    options={'headless':True,'args':['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
    if os.environ.get('CHROMIUM_PATH'): options['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**options)
    for width,height in [(1440,1000),(390,844)]:
        page=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1)
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content((root/'index.html').read_text(),wait_until='load');page.wait_for_timeout(400)
        assert page.locator('.tile').count()==7
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
        page.locator('#morph').click();assert page.locator('#morph').get_attribute('aria-pressed')=='true'
        page.locator('#palette').select_option('#a5c4ff');assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()")=='#a5c4ff'
        page.locator('#reduce').click();assert page.locator('html').evaluate("e=>e.classList.contains('reduced')")
        page.locator('#reduce').click();assert not page.locator('html').evaluate("e=>e.classList.contains('reduced')")
        assert page.locator('#object').get_attribute('data-renderer') in ('webgl','software'),'3D renderer did not initialize'
        page.locator('#orbit').click();assert page.locator('#orbit').get_attribute('aria-pressed')=='false'
        page.locator('#orbit').click();assert page.locator('#orbit').get_attribute('aria-pressed')=='true'
        page.locator('#magnet').click();assert 'Magnetic action activated' in page.locator('#status').inner_text()
        page.locator('#replay').click();assert 'Typography' in page.locator('#status').inner_text()
        page.locator('.scrollstage').evaluate('e=>e.scrollTop=e.scrollHeight');assert page.locator('.scrollstage').evaluate('e=>e.scrollTop>0')
        assert not errors,errors
        page.locator('#palette').select_option('#d8fc83');page.evaluate('window.scrollTo(0,0)');page.wait_for_timeout(200)
        if os.environ.get('SCREENSHOT_DIR'):
            page.screenshot(path=str(Path(os.environ['SCREENSHOT_DIR'])/f'studio-{width}.png'),full_page=True)
        page.close();print(f'PASS {width}x{height}: layout, 7 modules, controls, 3D renderer init, scroll, no JS exceptions')
    browser.close()
