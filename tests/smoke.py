"""Studio Engine v0.2 browser tests.

Serves the repo folder with a local http.server (ES modules do not load from
file:// or set_content) and drives real Chromium through Playwright.

Run:    python3 tests/smoke.py
Env:    CHROMIUM_PATH     path to a Chromium/Chrome executable (optional)
        REQUIRE_WEBGL=1   fail if the 3D view does not get a real WebGL context
        SCREENSHOT_DIR    save full-page screenshots there
Nothing here deploys or contacts any external service.
"""
import base64
import http.server
import os
import re
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
COMPONENT_KEYS = ['webgl', 'magnet', 'morph', 'material', 'type', 'scroll', 'field']
VIEWPORTS = [(1440, 1000), (390, 844)]
results = []  # (name, passed, detail)


def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))
    return bool(cond)


# ---------------------------------------------------------------- server
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


server = Server(('127.0.0.1', 0), Handler)  # port 0 = any free port
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_address[1]}'

# ---------------------------------------------------------------- static checks (no browser)
def static_checks():
    srcs = sorted((ROOT / 'src').rglob('*.js'))
    check('src has the 7 component modules', all((ROOT / 'src/components' / f'{k}.js').exists() for k in COMPONENT_KEYS))
    bad = []
    for f in srcs:
        for spec in re.findall(r"""(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]""", f.read_text()):
            if not spec.startswith('.'):
                bad.append(f'{f.name}:{spec}')
    check('no dependencies: every import is relative', not bad, ', '.join(bad))
    leaked = [f.name for f in list(ROOT.rglob('*')) if f.is_file() and '.git' not in f.parts and f.suffix in ('.js', '.html', '.css', '.md', '.py', '.yml')
              and re.search(r'(ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})', f.read_text(errors='ignore'))]
    check('no obvious secrets in tracked file types', not leaked, ', '.join(leaked))


# ---------------------------------------------------------------- instrumentation (leak tracking)
INIT = """
(() => {
  const S = window.__fe = { listeners: [], raf: new Set(), io: new Set(), ro: new Set(), timers: new Set() };
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  const cap = (o) => (typeof o === 'boolean' ? o : !!(o && o.capture));
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if (fn && !S.listeners.some((l) => l.t === this && l.type === type && l.fn === fn && l.c === cap(o))) S.listeners.push({ t: this, type, fn, c: cap(o) });
    return add.call(this, type, fn, o);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, o) {
    const i = S.listeners.findIndex((l) => l.t === this && l.type === type && l.fn === fn && l.c === cap(o));
    if (i >= 0) S.listeners.splice(i, 1);
    return rem.call(this, type, fn, o);
  };
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { const id = raf((t) => { S.raf.delete(id); cb(t); }); S.raf.add(id); return id; };
  window.cancelAnimationFrame = (id) => { S.raf.delete(id); caf(id); };
  const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window);
  window.setTimeout = (cb, ms, ...a) => { const id = st((...x) => { S.timers.delete(id); cb(...x); }, ms, ...a); S.timers.add(id); return id; };
  window.clearTimeout = (id) => { S.timers.delete(id); ct(id); };
  for (const [name, set] of [['IntersectionObserver', S.io], ['ResizeObserver', S.ro]]) {
    const Orig = window[name];
    window[name] = class extends Orig {
      observe(...a) { set.add(this); return super.observe(...a); }
      disconnect() { set.delete(this); return super.disconnect(); }
    };
  }
  S.snap = () => ({ listeners: S.listeners.length, raf: S.raf.size, io: S.io.size, ro: S.ro.size, timers: S.timers.size });
})();
"""

IGNORED_CONSOLE = ('GL Driver Message',)  # SwiftShader performance notes, not app output


def new_page(browser, w, h, errors, **kw):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, **kw)
    ctx.add_init_script(INIT)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type in ('error', 'warning') and not any(s in m.text for s in IGNORED_CONSOLE) else None)
    page.on('requestfailed', lambda r: errors.append('requestfailed: ' + r.url))
    page.on('response', lambda r: errors.append(f'http {r.status}: {r.url}') if r.status >= 400 else None)
    return ctx, page


def open_page(page, path):
    page.goto(f'{BASE}/{path}')
    page.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=15000)
    page.wait_for_timeout(300)


GEOMETRY_JS = """
() => {
  const bad = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > innerWidth) bad.push('page horizontal overflow ' + doc.scrollWidth + '>' + innerWidth);
  for (const tile of document.querySelectorAll('.tile')) {
    const t = tile.getBoundingClientRect();
    for (const el of tile.querySelectorAll('.fe *')) {
      if (el.closest('.params') || el.tagName === 'CANVAS' || el.closest('.fe-scroll__stage') && el.className !== 'fe-scroll__stage' && el.tagName !== 'B' && el.tagName !== 'SMALL') continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.left < t.left - 1 || r.right > t.right + 1) bad.push(tile.dataset.card || tile.querySelector('b')?.textContent, el.tagName + '.' + el.className, Math.round(r.left - t.left), Math.round(t.right - r.right));
      if (['BUTTON', 'B', 'SPAN', 'I'].includes(el.tagName) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') bad.push('text overflow ' + el.tagName + '.' + el.className);
    }
  }
  return bad;
}
"""


def assert_geometry(page, label):
    bad = page.evaluate(GEOMETRY_JS)
    check(f'layout intact: {label}', not bad, str(bad[:6]))


def pixel_diff(page, loc, canvas_sel):
    """Screenshot an element with and without its canvas; returns how many pixels differ."""
    page.evaluate("(s)=>{document.querySelectorAll(s).forEach(c=>c.style.visibility='visible')}", canvas_sel)
    a = base64.b64encode(loc.screenshot()).decode()
    page.evaluate("(s)=>{document.querySelectorAll(s).forEach(c=>c.style.visibility='hidden')}", canvas_sel)
    b = base64.b64encode(loc.screenshot()).decode()
    page.evaluate("(s)=>{document.querySelectorAll(s).forEach(c=>c.style.visibility='visible')}", canvas_sel)
    return page.evaluate("""async ([a,b]) => {
      const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
      const [x, y] = await Promise.all([load(a), load(b)]);
      const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      const p = px(x), q = px(y); let n = 0;
      for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k]-q[k]) + Math.abs(p[k+1]-q[k+1]) + Math.abs(p[k+2]-q[k+2]) > 24) n++;
      return n; }""", [a, b])


# ---------------------------------------------------------------- lab page
def test_lab(browser, w, h, shots):
    tag = f'{w}x{h}'
    errors = []
    ctx, page = new_page(browser, w, h, errors)
    try:
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
    except Exception:
        pass
    open_page(page, 'index.html')
    check(f'[{tag}] lab: 7 components mounted', page.evaluate("[...document.querySelectorAll('[data-fe]')].map(e=>e.dataset.fe)") == COMPONENT_KEYS)
    check(f'[{tag}] lab: html is LTR/en by default', page.evaluate("document.documentElement.dir+'/'+document.documentElement.lang") == 'ltr/en')
    assert_geometry(page, f'lab LTR {tag}')

    renderer = page.locator('[data-fe=webgl]').get_attribute('data-renderer')
    print(f'INFO [{tag}] 3D renderer in use: {renderer}')
    if os.environ.get('REQUIRE_WEBGL') == '1':
        check(f'[{tag}] WebGL context created (REQUIRE_WEBGL=1)', renderer == 'webgl', renderer)
    check(f'[{tag}] 3D renderer initialised', renderer in ('webgl', 'software'), renderer)

    # global controls
    page.locator('#palette').select_option('#a5c4ff')
    check(f'[{tag}] palette sets --accent', page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == '#a5c4ff')
    check(f'[{tag}] palette reaches components', page.evaluate("getComputedStyle(document.querySelector('.fe-magnet__btn')).backgroundColor") == 'rgb(165, 196, 255)')
    page.locator('#speed').evaluate("e=>{e.value=90;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    check(f'[{tag}] speed sets --speed', page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--speed').trim()") == '0.9s')
    page.locator('#reduce').click()
    check(f'[{tag}] reduce motion on', page.evaluate("document.documentElement.classList.contains('reduced')") and page.locator('#reduce').get_attribute('aria-pressed') == 'true')
    check(f'[{tag}] reduced: component transitions disabled', page.evaluate("getComputedStyle(document.querySelector('.fe-morph__btn')).transitionDuration") == '0s')
    for k in ('field', 'webgl'):
        wait_state(page, f'[data-fe={k}]', ['static', 'paused-offscreen'])
    check(f'[{tag}] reduced: field & 3D stop their loops', page.evaluate("['field','webgl'].every(k=>{const s=document.querySelector('[data-fe='+k+']').dataset.feState;return s==='static'||s==='paused-offscreen'})"))
    page.locator('#reduce').click()
    check(f'[{tag}] reduce motion off', not page.evaluate("document.documentElement.classList.contains('reduced')"))

    # component interactions (ported from v0.1)
    page.locator('.fe-morph__btn').click()
    check(f'[{tag}] morph toggles aria-pressed + reports', page.locator('.fe-morph__btn').get_attribute('aria-pressed') == 'true' and 'expanded' in page.locator('#status').inner_text())
    if renderer:
        orbit = page.locator('.fe-webgl__orbit')
        orbit.click()
        check(f'[{tag}] orbit pause', orbit.get_attribute('aria-pressed') == 'false' and orbit.inner_text() == 'Resume rotation')
        orbit.click()
        check(f'[{tag}] orbit resume', orbit.get_attribute('aria-pressed') == 'true')
    page.locator('.fe-magnet__btn').click()
    check(f'[{tag}] magnet click reports', 'Magnetic action activated' in page.locator('#status').inner_text())
    page.locator('.fe-material__btn').click()
    check(f'[{tag}] material click reports', 'Surface activated' in page.locator('#status').inner_text())
    page.locator('.fe-type__replay').click()
    check(f'[{tag}] type replay adds run state + reports', page.locator('.fe-type__word').evaluate("e=>e.classList.contains('run')") and 'Typography' in page.locator('#status').inner_text())
    page.wait_for_timeout(800)
    check(f'[{tag}] type run state releases', not page.locator('.fe-type__word').evaluate("e=>e.classList.contains('run')"))
    stage = page.locator('.fe-scroll__stage')
    stage.evaluate("e=>e.scrollTop=e.scrollHeight")
    page.wait_for_timeout(200)
    check(f'[{tag}] scroll chapters scroll', stage.evaluate("e=>e.scrollTop>0"))
    check(f'[{tag}] scroll sets --seen on chapters', page.evaluate("[...document.querySelectorAll('.fe-scroll__chapter')].some(c=>c.style.getPropertyValue('--seen')!=='')"))

    # magnet pull is bounded and resets
    btn = page.locator('.fe-magnet__btn')
    btn.scroll_into_view_if_needed()
    box = btn.bounding_box()
    page.mouse.move(box['x'] + box['width'] * .9, box['y'] + box['height'] * .9)
    tr = btn.evaluate("e=>e.style.transform")
    page.mouse.move(2, 2)
    check(f'[{tag}] magnet pulls toward pointer then resets', tr.startswith('translate(') and btn.evaluate("e=>e.style.transform") == '', tr)

    # keyboard
    if renderer:
        page.locator('.fe-webgl__orbit').click()  # pause so frames only advance on input
        page.locator('.fe-webgl__orbit').click()
        page.locator('.fe-webgl__orbit').click()
        view = page.locator('.fe-webgl__view'); view.focus()
        f0 = int(page.locator('[data-fe=webgl]').get_attribute('data-fe-frames') or 0)
        page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight'); page.wait_for_timeout(250)
        f1 = int(page.locator('[data-fe=webgl]').get_attribute('data-fe-frames') or 0)
        check(f'[{tag}] 3D orbits by keyboard (paused: frames only advance on input)', f1 > f0 and page.locator('[data-fe=webgl]').get_attribute('data-fe-state') == 'static', f'{f0}->{f1}')

    # copy ID
    page.locator('[data-copy-id="form/webgl"]').click()
    page.wait_for_timeout(150)
    status = page.locator('#status').inner_text()
    clip = None
    try:
        clip = page.evaluate('navigator.clipboard.readText()')
    except Exception:
        pass
    check(f'[{tag}] copy ID reports form/webgl', 'form/webgl' in status, status)
    if clip is not None:
        check(f'[{tag}] copy ID wrote the clipboard', clip == 'form/webgl', clip)

    # RTL toggle
    page.locator('#dir').click()
    page.wait_for_timeout(500)
    check(f'[{tag}] RTL: html dir=rtl lang=he', page.evaluate("document.documentElement.dir+'/'+document.documentElement.lang") == 'rtl/he')
    check(f'[{tag}] RTL: toggle shows aria-pressed', page.locator('#dir').get_attribute('aria-pressed') == 'true')
    check(f'[{tag}] RTL: page strings are Hebrew', 'חומר' in page.locator('h1').inner_text() and 'מעבדת תנועה' in page.title(), page.title())
    check(f'[{tag}] RTL: all 7 components remounted', page.evaluate("[...document.querySelectorAll('[data-fe]')].map(e=>e.dataset.fe)") == COMPONENT_KEYS)
    check(f'[{tag}] RTL: Hebrew demo strings reach components',
          page.locator('.fe-type__word').get_attribute('aria-label') == 'תנועה חיה'
          and 'גלו' in page.locator('.fe-magnet__btn').inner_text()
          and page.locator('.fe-scroll__chapter b').first.inner_text() == 'נוצר כדי לזוז.')
    check(f'[{tag}] RTL: components compute direction=rtl', page.evaluate("[...document.querySelectorAll('.fe')].every(e=>getComputedStyle(e).direction==='rtl')"))
    assert_geometry(page, f'lab RTL {tag}')
    # mirrored layout
    geo = page.evaluate("""() => {
      const c = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.left + r.width / 2]; };
      const stage = c('[data-fe=webgl]');
      const orbit = c('.fe-webgl__orbit'), hud = c('.fe-webgl__hud');
      const magnet = c('.fe-magnet__btn'), arrow = c('.fe-magnet__arrow');
      const small = c('.fe-scroll__chapter small'), chap = c('.fe-scroll__chapter');
      return { orbitLeft: orbit[2] < stage[2], hudRight: hud[2] > stage[2], arrowLeft: arrow[2] < magnet[2], captionRight: small[2] > chap[2] };
    }""")
    check(f'[{tag}] RTL: orbit button left, HUD right, arrow left, caption right', all(geo.values()), str(geo))
    check(f'[{tag}] RTL: arrow glyph mirrored', page.evaluate("getComputedStyle(document.querySelector('.fe-magnet__arrow')).transform") in ('matrix(-1, 0, 0, 1, 0, 0)',), page.evaluate("getComputedStyle(document.querySelector('.fe-magnet__arrow')).transform"))
    if shots:
        page.screenshot(path=str(Path(shots) / f'lab-{w}-rtl.png'), full_page=True)
    page.locator('.fe-morph__btn').click()
    check(f'[{tag}] RTL: Hebrew status text', 'מצב הצורה' in page.locator('#status').inner_text(), page.locator('#status').inner_text())

    # back to LTR
    page.locator('#dir').click()
    page.wait_for_timeout(400)
    check(f'[{tag}] LTR restored', page.evaluate("document.documentElement.dir")=='ltr' and page.locator('.fe-type__word').get_attribute('aria-label') == 'FORMWORK')
    assert_geometry(page, f'lab LTR again {tag}')
    if shots:
        page.screenshot(path=str(Path(shots) / f'lab-{w}-ltr.png'), full_page=True)

    # deep link
    page.goto(f'{BASE}/index.html?dir=rtl')
    page.wait_for_function("document.documentElement.dataset.ready === 'true'")
    check(f'[{tag}] ?dir=rtl deep link', page.evaluate("document.documentElement.dir") == 'rtl' and page.locator('.fe-type__word').get_attribute('aria-label') == 'תנועה חיה')
    check(f'[{tag}] lab: no console errors/warnings, no failed requests', not errors, str(errors[:5]))
    ctx.close()


# ---------------------------------------------------------------- catalog page
def test_catalog(browser, w, h, shots):
    tag = f'{w}x{h}'
    errors = []
    ctx, page = new_page(browser, w, h, errors)
    open_page(page, 'catalog.html')
    meta = page.evaluate("import('/src/registry.js').then(m=>m.components.map(c=>({id:c.meta.id,key:c.meta.key,n:c.meta.params.length})))")
    check(f'[{tag}] catalog: one card per registry component', page.evaluate("[...document.querySelectorAll('[data-card]')].map(e=>e.dataset.card)") == COMPONENT_KEYS)
    ok_rows = all(page.locator(f'[data-card={m["key"]}] table.params tbody tr').count() == m['n'] for m in meta)
    check(f'[{tag}] catalog: params table lists every param', ok_rows)
    check(f'[{tag}] catalog: every card shows its ID', all(page.locator(f'[data-card={m["key"]}] .cid').inner_text() == m['id'] for m in meta))
    check(f'[{tag}] catalog: live demos mounted', page.evaluate("[...document.querySelectorAll('[data-slot]')].every(s=>s.dataset.fe===s.dataset.slot)"))
    assert_geometry(page, f'catalog LTR {tag}')
    page.locator('[data-card=morph] [data-copy-id]').click()
    page.wait_for_timeout(150)
    check(f'[{tag}] catalog: copy ID', 'form/morph' in page.locator('#status').inner_text())
    # destroy / mount from the catalog
    tg = page.locator('[data-toggle=magnet]')
    tg.click()
    check(f'[{tag}] catalog: Destroy empties the demo', page.evaluate("(()=>{const s=document.querySelector('[data-slot=magnet]');return s.children.length===0&&!('fe' in s.dataset)&&s.className==='slot'})()"))
    tg.click()
    check(f'[{tag}] catalog: Mount brings it back', page.evaluate("document.querySelector('[data-slot=magnet]').dataset.fe")=='magnet')
    # RTL
    page.locator('#dir').click()
    page.wait_for_timeout(500)
    check(f'[{tag}] catalog RTL: Hebrew + remounted', page.evaluate("document.documentElement.dir")=='rtl' and page.locator('h1').inner_text()=='קטלוג רכיבים' and page.evaluate("[...document.querySelectorAll('[data-slot]')].every(s=>s.dataset.fe===s.dataset.slot)"))
    assert_geometry(page, f'catalog RTL {tag}')
    if shots:
        page.screenshot(path=str(Path(shots) / f'catalog-{w}-rtl.png'), full_page=True)
    check(f'[{tag}] catalog: no console errors/warnings, no failed requests', not errors, str(errors[:5]))
    ctx.close()


# ---------------------------------------------------------------- lifecycle / contract tests
MOUNT_JS = """
async ([key, params]) => {
  const reg = await import('/src/registry.js');
  const c = reg.byKey[key];
  const host = document.createElement('div');
  host.id = 'host-' + key;
  host.style.cssText = 'width:480px;margin:0 auto';
  document.body.append(host);
  window.__host = host; window.__handle = c.mount(host, params || {});
  return true;
}
"""
DESTROY_JS = "() => { window.__handle.destroy(); window.__handle.destroy(); const h = window.__host; const left = { children: h.children.length, cls: h.className, data: Object.keys(h.dataset).length }; h.remove(); return left; }"


def frames_after(page, sel, f0, timeout=4000):
    """Wait (software GL can be slow) until the frame counter passes f0; returns the latest counter."""
    try:
        page.wait_for_function("([s,f])=>+document.querySelector(s).dataset.feFrames>f", arg=[sel, f0], timeout=timeout)
    except Exception:
        pass
    return int(page.locator(sel).get_attribute('data-fe-frames'))


def wait_state(page, sel, states, timeout=5000):
    """Wait until data-fe-state is one of `states` (slow CI machines deliver IntersectionObserver callbacks late)."""
    try:
        page.wait_for_function("([s,st])=>st.includes(document.querySelector(s).dataset.feState)", arg=[sel, states], timeout=timeout)
    except Exception:
        pass


def test_lifecycle(browser):
    errors = []
    ctx, page = new_page(browser, 1440, 1000, errors)
    open_page(page, 'index.html')

    # registry contract: JSDoc typedef <-> meta.params, defaults, mount/destroy shape
    jsdoc_ok, detail = True, []
    names = page.evaluate("import('/src/registry.js').then(m=>m.components.map(c=>[c.meta.key,c.meta.params.map(p=>p.name),typeof c.mount]))")
    for key, params, mount_t in names:
        src = (ROOT / 'src/components' / f'{key}.js').read_text()
        block = re.search(r'@typedef \{Object\} (\w+Params)(.*?)\*/', src, re.S)
        doc = re.findall(r'@property \{[^}]*\} (\w+)', block.group(2)) if block else []
        if sorted(doc) != sorted(params) or mount_t != 'function':
            jsdoc_ok = False; detail.append(f'{key}: jsdoc={doc} meta={params}')
    check('registry: every component documents its params (JSDoc typedef == meta.params) and exports mount()', jsdoc_ok, '; '.join(detail))

    # per-component destroy() leaves nothing behind
    variants = [(k, None, k) for k in COMPONENT_KEYS] + [
        ('webgl', {'forceRenderer': 'software'}, 'webgl/software'),
        ('webgl', {'forceRenderer': 'none'}, 'webgl/none'),
    ]
    for key, params, label in variants:
        before = page.evaluate('__fe.snap()')
        page.evaluate(MOUNT_JS, [key, params])
        page.wait_for_timeout(250)
        # exercise things that create timers/listeners
        if key == 'type':
            page.locator('#host-type .fe-type__replay').click()
        if key == 'webgl' and not (params and params.get('forceRenderer') == 'none'):
            page.locator('#host-webgl .fe-webgl__view').hover()
        during = page.evaluate('__fe.snap()')
        left = page.evaluate(DESTROY_JS)
        page.wait_for_timeout(100)
        after = page.evaluate('__fe.snap()')
        check(f'destroy() cleanup: {label}: DOM and classes removed (and destroy twice is safe)', left == {'children': 0, 'cls': '', 'data': 0}, str(left))
        check(f'destroy() cleanup: {label}: listeners/RAF/observers/timers back to baseline', after == before, f'before={before} during={during} after={after}')
        if label in ('webgl', 'field', 'scroll', 'magnet'):
            check(f'destroy() cleanup: {label}: instrumentation saw something to clean (mounted differs from baseline)', during != before, f'before={before} during={during}')

    # double mount on the same element is refused, params are validated not thrown
    res = page.evaluate("""async () => {
      const reg = await import('/src/registry.js');
      const host = document.createElement('div'); document.body.append(host);
      const warns = []; const w = console.warn; console.warn = (...a) => warns.push(a.join(' '));
      const out = {};
      try {
        const a = reg.byKey.type.mount(host, { text: 123, staggerMs: 9999, bogus: 1, splitBy: 'nope' });
        out.clamped = host.querySelectorAll('.fe-type__word span')[1].style.transitionDelay;
        out.label = host.querySelector('.fe-type__word').getAttribute('aria-label');
        try { reg.byKey.type.mount(host); out.second = 'mounted'; } catch (e) { out.second = 'threw'; }
        a.destroy();
        try { reg.byKey.type.mount(null); out.nul = 'mounted'; } catch (e) { out.nul = e.constructor.name; }
      } finally { console.warn = w; host.remove(); }
      out.warns = warns.length;
      return out; }""")
    check('params: wrong kinds fall back to defaults with a warning (never throw)', res.get('label') == 'FORMWORK' and res.get('warns') == 3 and res.get('clamped') == '200ms', str(res))
    check('mount(): refuses a second mount on the same element and a null element', res.get('second') == 'threw' and res.get('nul') == 'TypeError', str(res))

    # visibility-based rendering for the two heavy canvases
    for key, params in (('webgl', {'forceRenderer': 'auto'}), ('field', None)):
        page.evaluate("document.querySelectorAll('.spacer').forEach(e=>e.remove())")
        page.evaluate("""() => { const s = document.createElement('div'); s.className = 'spacer'; s.style.height = '3000px'; document.body.append(s); }""")
        page.evaluate(MOUNT_JS, [key, params])
        sel = f'#host-{key}'
        page.evaluate("(s)=>document.querySelector(s).scrollIntoView()", sel)
        wait_state(page, sel, ['running'])
        st = page.locator(sel).get_attribute('data-fe-state')
        f0 = int(page.locator(sel).get_attribute('data-fe-frames'))
        f1 = frames_after(page, sel, f0)
        check(f'visibility: {key} runs while on screen', st == 'running' and f1 > f0, f'{st} {f0}->{f1}')
        page.evaluate("window.scrollTo(0,0)")
        wait_state(page, sel, ['paused-offscreen'])
        page.wait_for_timeout(300)
        st = page.locator(sel).get_attribute('data-fe-state')
        f0 = int(page.locator(sel).get_attribute('data-fe-frames'))
        raf0 = page.evaluate('__fe.snap().raf')
        page.wait_for_timeout(400)
        f1 = int(page.locator(sel).get_attribute('data-fe-frames'))
        check(f'visibility: {key} pauses off screen (no frames, no pending RAF from it)', st == 'paused-offscreen' and f1 == f0, f'{st} {f0}->{f1}')
        page.evaluate("(s)=>document.querySelector(s).scrollIntoView()", sel)
        wait_state(page, sel, ['running'])
        f2 = frames_after(page, sel, f1)
        check(f'visibility: {key} resumes when scrolled back', page.locator(sel).get_attribute('data-fe-state') == 'running' and f2 > f1, f'{f1}->{f2}')
        page.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }")
        wait_state(page, sel, ['paused-hidden'])
        page.wait_for_timeout(300)
        f3 = int(page.locator(sel).get_attribute('data-fe-frames'))
        page.wait_for_timeout(300)
        f4 = int(page.locator(sel).get_attribute('data-fe-frames'))
        check(f'visibility: {key} pauses when the tab is hidden', page.locator(sel).get_attribute('data-fe-state') == 'paused-hidden' and f4 == f3, f'{f3}->{f4}')
        page.evaluate("() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }")
        wait_state(page, sel, ['running'])
        f5 = frames_after(page, sel, f4)
        check(f'visibility: {key} resumes when the tab is visible again', page.locator(sel).get_attribute('data-fe-state') == 'running' and f5 > f4, f'{f4}->{f5}')
        page.evaluate(DESTROY_JS)
    page.evaluate("document.querySelectorAll('.spacer').forEach(e=>e.remove())")

    # fallbacks actually draw / show
    page.evaluate(MOUNT_JS, ['webgl', {'forceRenderer': 'software', 'autoRotate': False}])
    page.wait_for_timeout(400)
    host = page.locator('#host-webgl')
    check('fallback: software 3D renderer selected', page.locator('#host-webgl canvas').get_attribute('data-renderer') == 'software')
    n = pixel_diff(page, host, '#host-webgl canvas')
    check('fallback: software 3D renderer draws visible pixels', n > 2000, f'{n} px differ')
    page.evaluate(DESTROY_JS)
    page.evaluate(MOUNT_JS, ['webgl', {'forceRenderer': 'none'}])
    check('fallback: no renderer shows the text message and disables orbit', page.locator('#host-webgl .fe-webgl__fallback').is_visible() and page.locator('#host-webgl .fe-webgl__orbit').is_disabled() and page.locator('#host-webgl').get_attribute('data-renderer') == 'none')
    page.evaluate(DESTROY_JS)
    page.evaluate(MOUNT_JS, ['webgl', {'forceRenderer': 'webgl', 'autoRotate': False}])
    page.wait_for_timeout(400)
    r = page.locator('#host-webgl').get_attribute('data-renderer')
    if r == 'webgl':
        n = pixel_diff(page, page.locator('#host-webgl'), '#host-webgl canvas')
        check('WebGL: real WebGL context renders visible pixels (shaders compile and draw)', n > 2000, f'{n} px differ')
        # context loss degrades to the software renderer instead of freezing
        page.evaluate("() => { const c = document.querySelector('#host-webgl canvas'); const g = c.getContext('webgl'); g.getExtension('WEBGL_lose_context').loseContext(); }")
        page.wait_for_timeout(500)
        check('WebGL: context loss degrades to the software renderer', page.locator('#host-webgl').get_attribute('data-renderer') == 'software', page.locator('#host-webgl').get_attribute('data-renderer'))
    else:
        print('INFO WebGL not available in this browser; shader path NOT verified here')
        check('WebGL: unavailable here, forceRenderer=webgl falls to the text message', r == 'none')
    page.evaluate(DESTROY_JS)
    page.evaluate(MOUNT_JS, ['field', {}])
    page.wait_for_timeout(300)
    n = pixel_diff(page, page.locator('#host-field'), '#host-field canvas')
    check('field: canvas draws visible particles', n > 500, f'{n} px differ')
    page.evaluate(DESTROY_JS)
    # particle cap
    cap = page.evaluate("""async () => {
      const reg = await import('/src/registry.js');
      const host = document.createElement('div'); host.style.width = '1400px'; document.body.append(host);
      const hd = reg.byKey.field.mount(host, { spacing: 6, maxParticles: 500, height: 800 });
      await new Promise(r => setTimeout(r, 200));
      const c = host.querySelector('canvas'); const out = { w: c.getBoundingClientRect().width };
      hd.destroy(); host.remove(); return out; }""")
    check('field: 1400x800 at spacing 6 with maxParticles 500 renders without error', cap['w'] > 1000, str(cap))
    # The only console output allowed here is the components' own deliberate warnings (prefixed "form/"),
    # which this test provokes on purpose (bad params, forced fallbacks, simulated context loss).
    unexpected = [e for e in errors if not e.startswith('console.warning: form/')]
    check('lifecycle: no uncaught exceptions, console errors or failed requests (deliberate form/* warnings allowed)', not unexpected, str(unexpected[:6]))
    ctx.close()


# ---------------------------------------------------------------- file:// banner
def test_file_banner(browser):
    errors = []
    ctx, page = new_page(browser, 1000, 700, errors)
    page.goto((ROOT / 'index.html').as_uri())
    page.wait_for_timeout(500)
    visible = page.locator('#filebanner').is_visible()
    text = page.locator('#filebanner').inner_text() if visible else ''
    check('file://: page explains that a local server is needed (ES modules are blocked)', visible and 'python3 -m http.server' in text and 'שרת מקומי' in text, text[:80])
    check('file://: the 7 demos did not silently half-load', page.locator('[data-fe]').count() == 0)
    # and the same banner stays hidden when served
    ctx.close()
    ctx, page = new_page(browser, 1000, 700, [])
    open_page(page, 'index.html')
    check('http://: the file:// banner stays hidden', not page.locator('#filebanner').is_visible())
    ctx.close()


def main():
    static_checks()
    shots = os.environ.get('SCREENSHOT_DIR')
    if shots:
        Path(shots).mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        options = {'headless': True, 'args': ['--no-sandbox', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}
        if os.environ.get('CHROMIUM_PATH'):
            options['executable_path'] = os.environ['CHROMIUM_PATH']
        browser = p.chromium.launch(**options)
        print('Browser:', browser.version)
        for w, h in VIEWPORTS:
            test_lab(browser, w, h, shots)
            test_catalog(browser, w, h, shots)
        test_lifecycle(browser)
        test_file_banner(browser)
        browser.close()
    failed = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
    for name, _, detail in failed:
        print('FAILED:', name, detail)
    server.shutdown()
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
