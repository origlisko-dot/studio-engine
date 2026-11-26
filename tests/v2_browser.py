from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}"
try:
 with sync_playwright() as p:
  options={"headless":True,"args":["--no-sandbox","--enable-webgl","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}
  if os.environ.get("CHROMIUM_PATH"): options["executable_path"]=os.environ["CHROMIUM_PATH"]
  browser=p.chromium.launch(**options)
  for width,height in [(1440,900),(390,844)]:
   page=browser.new_page(viewport={"width":width,"height":height})
   errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
   page.goto(base+"/v2/lab.html?fallback");page.wait_for_function("document.querySelector('#renderer').textContent==='STATIC FALLBACK'")
   page.locator("#reduce").click();assert page.locator("#reduce").get_attribute("aria-pressed")=="true"
   page.locator("#reduce").click();page.locator("#story").scroll_into_view_if_needed();page.evaluate("window.scrollTo(0,document.querySelector('#story').offsetTop+innerHeight*.8)")
   page.wait_for_function("parseInt(document.querySelector('#progress').textContent)>0")
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
   page.locator("#color").select_option("#37628a")
   assert not errors,errors
   page.goto(base+"/v2/workflow.html");page.locator("#tasks textarea").fill("Scope evidence");page.locator("#tasks button").click();assert "research" in page.locator(".task").nth(1).inner_text()
   page.reload();assert "Scope evidence" in page.locator("#tasks").inner_text()
   assert not errors,errors
   print(f"PASS {width}x{height}: fallback, controls, scroll, workflow persistence")
   page.close()
  page=browser.new_page(viewport={"width":1200,"height":800})
  errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
  page.goto(base+"/v2/lab.html");page.wait_for_function("document.querySelector('#stage').dataset.renderer==='three' || document.querySelector('#stage').dataset.reason==='3D unavailable'",timeout=25000)
  mode=page.locator("#stage").get_attribute("data-renderer")
  if mode=="three":
   assert page.locator("#stage canvas").count()==1
   page.locator("#right").click();page.locator("#color").select_option("#37628a")
   assert not errors,errors
   print("PASS Three.js actual WebGL renderer and controls")
  elif os.environ.get("REQUIRE_WEBGL")=="1": raise AssertionError("WebGL required but unavailable")
  else: print("SKIP actual WebGL unavailable (fallback tested separately)")
  browser.close()
finally:
 server.shutdown();server.server_close()
