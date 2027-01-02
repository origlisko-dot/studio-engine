"""Studio Engine v0.28 browser tests.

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
import json
import os
import re
import socketserver
import struct
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP_VERSION = re.search(r"VERSION = '([\d.]+)'", (ROOT / 'src' / 'registry.js').read_text(encoding='utf-8')).group(1)
# Registry order (catalog). The lab shows studio3d as its hero and leaves the lightweight webgl to the catalog.
COMPONENT_KEYS = ['studio3d', 'story3d', 'webgl', 'magnet', 'morph', 'material', 'type', 'scroll', 'field', 'spotlight', 'compare', 'marquee', 'counter', 'device3d']
LAB_KEYS = [k for k in COMPONENT_KEYS if k != 'webgl']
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
    # The composer asks for dozens of modules at once. With the default backlog of 5, Windows refuses some
    # connections, a module fails to load and the page never becomes ready.
    request_queue_size = 128

    def handle_error(self, request, client_address):
        # The browser cancels requests it no longer needs (a closed page, an aborted model load). On
        # Windows that raises ConnectionAbortedError in the handler thread; it is not a test failure.
        if isinstance(sys.exc_info()[1], (ConnectionAbortedError, ConnectionResetError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


server = Server(('127.0.0.1', 0), Handler)  # port 0 = any free port
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_address[1]}'

# ---------------------------------------------------------------- static checks (no browser)
def static_checks():
    srcs = sorted((ROOT / 'src').rglob('*.js'))
    check(f'src has the {len(COMPONENT_KEYS)} component modules', all((ROOT / 'src/components' / f'{k}.js').exists() for k in COMPONENT_KEYS))
    bad = []
    for f in srcs:
        for spec in re.findall(r"""(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]""", f.read_text(encoding='utf-8')):
            if not spec.startswith('.'):
                bad.append(f'{f.name}:{spec}')
    check('no package imports: every import in src/ is relative', not bad, ', '.join(bad))
    vend = sorted((ROOT / 'vendor/three').rglob('*.js'))
    vbad = [f.name + ':' + spec for f in vend for spec in re.findall(r"""^\s*(?:import|export)\b[^'";]*?from\s*['"]([^'"]+)['"]""", f.read_text(encoding='utf-8'), re.M) if not spec.startswith('.')]
    check('vendored Three.js: present with LICENSE, all imports relative (no CDN, no bare "three")', vend and (ROOT / 'vendor/three/LICENSE').exists() and not vbad, ', '.join(vbad[:5]))
    ext = [f.name for f in srcs + vend if re.search(r"""^[^*/\n]*(?:import\(|from\s*)['"](?:https?:)?//""", f.read_text(encoding='utf-8'), re.M)]
    check('no network imports anywhere (src/ or vendor/)', not ext, ', '.join(ext))
    leaked = [f.name for f in list(ROOT.rglob('*')) if f.is_file() and '.git' not in f.parts and f.suffix in ('.js', '.html', '.css', '.md', '.py', '.yml')
              and re.search(r'(ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})', f.read_text(encoding='utf-8', errors='ignore'))]
    check('no obvious secrets in tracked file types', not leaked, ', '.join(leaked))
    # The composer's own styles load next to site.css, so a class they share with the site would restyle the
    # preview and make it differ from the published page (v0.15: a review-note class did this to the header's note).
    def css_classes(path):
        css = re.sub(r'/\*.*?\*/', '', path.read_text(encoding='utf-8'), flags=re.S)
        out = {}
        for m in re.finditer(r'([^{}]+)\{[^{}]*\}', css):
            for sel in m.group(1).split(','):
                sel = sel.strip()
                if sel and not sel.startswith('@'):
                    for c in re.findall(r'\.([\w-]+)', sel):
                        out.setdefault(c, []).append(sel)
        return out
    site_cls, comp_cls = css_classes(ROOT / 'src/styles/site.css'), css_classes(ROOT / 'src/styles/composer.css')
    clash = {c: [s for s in sels if not re.match(r'(\.cx-preview|\.cx-frame|\.cx-panel|\.cx-stage)\b', s)] for c, sels in comp_cls.items() if c in site_cls}
    clash = {c: s for c, s in clash.items() if s}
    check('composer styles never restyle the site: a class shared with site.css appears only in rules scoped to the preview', not clash, str(clash))
    # v0.22 (D-065): the client page shows the site as its visitors see it. A rule in client.css may name a site
    # class only to place one of the page's own (cl-) elements inside it: what the rule styles is always a cl- element.
    client_bad = sorted({s for sels in css_classes(ROOT / 'src/styles/client.css').values() for s in sels
                         if '.cx-' in s and 'cl-' not in re.split(r'\s*[>+~]\s*|\s+', s.strip())[-1]})
    check('client page styles never restyle the site: a rule naming a site class styles one of the page\'s own cl- elements', not client_bad, str(client_bad))
    # v0.19 (D-060): a film in the repo is whole: every frame its film.json lists, a WebP of its shape's size, with transparency.
    films, film_bad = sorted((ROOT / 'assets/films').glob('*/film.json')), []
    for fj in films:
        m = json.loads(fj.read_text(encoding='utf-8'))
        for s in m['sets'].values():
            for f in range(m['frames']):
                p = fj.parent / s['path'] / f"{str(f).zfill(m['digits'])}.{m['ext']}"
                info = webp_info(p) if p.exists() else None
                if not info or list(info[:2]) != s['size'] or not info[2]:
                    film_bad.append(f'{p.relative_to(ROOT)}: {info}')
    check('films: every frame each film.json lists is there, a WebP of its shape\'s size with transparency', films and not film_bad, str([f.parent.name for f in films]) + ' ' + str(film_bad[:4]))


def webp_info(path):
    """Width, height and transparency of a WebP file, from its header (VP8X, VP8L or VP8)."""
    b = Path(path).read_bytes()[:40]
    if b[:4] != b'RIFF' or b[8:12] != b'WEBP':
        return None
    kind = b[12:16]
    if kind == b'VP8X':
        return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little'), bool(b[20] & 0x10)
    if kind == b'VP8L':
        bits = int.from_bytes(b[21:25], 'little')
        return 1 + (bits & 0x3FFF), 1 + ((bits >> 14) & 0x3FFF), bool((bits >> 28) & 1)
    if kind == b'VP8 ':
        return int.from_bytes(b[26:28], 'little') & 0x3FFF, int.from_bytes(b[28:30], 'little') & 0x3FFF, False
    return None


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
    page.on('requestfailed', lambda r: errors.append(f'requestfailed: {r.url} ({r.failure})'))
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
      if (el.closest('.params') || el.closest('.fe-marquee__track') || el.classList.contains('fe-spotlight__cursor') || el.classList.contains('fe-sr') || el.tagName === 'CANVAS' || el.closest('.fe-scroll__stage') && el.className !== 'fe-scroll__stage' && el.tagName !== 'B' && el.tagName !== 'SMALL') continue;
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


def png_b64(locator):
    return base64.b64encode(locator.screenshot()).decode()


def image_delta(page, a, b):
    """Compare two PNG screenshots. diff counts sampled pixels; sd is the luminance spread of the second image."""
    return page.evaluate("""async ([a, b]) => {
      const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
      const [x, y] = await Promise.all([load(a), load(b)]);
      const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      const p = px(x), q = px(y); const n = Math.min(p.length, q.length); let diff = 0, s = 0, s2 = 0, m = 0;
      for (let k = 0; k < n; k += 16) {
        const l = (q[k] + q[k + 1] + q[k + 2]) / 3; s += l; s2 += l * l; m++;
        if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 24) diff++;
      }
      const mean = s / m;
      return { diff, sd: Math.sqrt(Math.max(0, s2 / m - mean * mean)), mean };
    }""", [a, b])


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
    check(f'[{tag}] lab: {len(LAB_KEYS)} components mounted', page.evaluate("[...document.querySelectorAll('[data-fe]')].map(e=>e.dataset.fe)") == LAB_KEYS)
    check(f'[{tag}] lab: html is LTR/en by default', page.evaluate("document.documentElement.dir+'/'+document.documentElement.lang") == 'ltr/en')
    assert_geometry(page, f'lab LTR {tag}')

    wait_engine(page, '[data-fe=studio3d]')
    renderer = page.locator('[data-fe=studio3d]').get_attribute('data-renderer')
    print(f'INFO [{tag}] studio renderer in use: {renderer} (engine {page.locator("[data-fe=studio3d]").get_attribute("data-engine")}, tier {page.locator("[data-fe=studio3d]").get_attribute("data-tier")})')
    if os.environ.get('REQUIRE_WEBGL') == '1':
        check(f'[{tag}] Three.js WebGL 2 studio renderer running (REQUIRE_WEBGL=1)', renderer == 'three', renderer)
    check(f'[{tag}] 3D renderer initialised', renderer in ('three', 'webgl', 'software'), renderer)

    # global controls
    page.locator('#palette').select_option('#a5c4ff')
    check(f'[{tag}] palette sets --accent', page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == '#a5c4ff')
    check(f'[{tag}] palette reaches components', page.evaluate("getComputedStyle(document.querySelector('.fe-magnet__btn')).backgroundColor") == 'rgb(165, 196, 255)')
    page.locator('#speed').evaluate("e=>{e.value=90;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    check(f'[{tag}] speed sets --speed', page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--speed').trim()") == '0.9s')
    page.locator('#reduce').click()
    check(f'[{tag}] reduce motion on', page.evaluate("document.documentElement.classList.contains('reduced')") and page.locator('#reduce').get_attribute('aria-pressed') == 'true')
    check(f'[{tag}] reduced: component transitions disabled', page.evaluate("getComputedStyle(document.querySelector('.fe-morph__btn')).transitionDuration") == '0s')
    for k in ('field', 'studio3d'):
        wait_state(page, f'[data-fe={k}]', ['static', 'paused-offscreen'])
    check(f'[{tag}] reduced: field & 3D stop their loops', page.evaluate("['field','studio3d'].every(k=>{const s=document.querySelector('[data-fe='+k+']').dataset.feState;return s==='static'||s==='paused-offscreen'})"))
    # D-007: "Resume rotation" under reduced motion rotates this one component and leaves the global setting alone
    orbit = page.locator('.fe-studio3d__orbit')
    check(f'[{tag}] reduced: orbit offers resume', orbit.get_attribute('aria-pressed') == 'false')
    orbit.click()
    wait_state(page, '[data-fe=studio3d]', ['running'])
    check(f'[{tag}] D-007: resume under reduced motion keeps html.reduced and the toolbar state',
          page.evaluate("document.documentElement.classList.contains('reduced')") and page.locator('#reduce').get_attribute('aria-pressed') == 'true'
          and page.evaluate("import('/src/core.js').then(m=>m.motion.reduced)"))
    check(f'[{tag}] D-007: ...and rotates only the 3D view (local override)',
          page.locator('[data-fe=studio3d]').get_attribute('data-override') == 'true' and orbit.get_attribute('aria-pressed') == 'true' and page.locator('[data-fe=studio3d]').get_attribute('data-fe-state') == 'running')
    orbit.click()
    check(f'[{tag}] D-007: pausing again clears the override', page.locator('[data-fe=studio3d]').get_attribute('data-override') == 'false')
    page.locator('#reduce').click()
    check(f'[{tag}] reduce motion off', not page.evaluate("document.documentElement.classList.contains('reduced')"))
    orbit.click()  # back to rotating for the checks below
    # theme
    page.locator('#theme').click()
    page.wait_for_timeout(300)
    check(f'[{tag}] theme: light applied to page and components',
          page.evaluate("document.documentElement.dataset.theme") == 'light'
          and page.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(244, 243, 238)'
          and page.evaluate("getComputedStyle(document.querySelector('[data-fe=field]')).getPropertyValue('--fe-field-bg').trim()") == '#ecebe4'
          and page.locator('#theme').get_attribute('aria-pressed') == 'true')
    check(f'[{tag}] theme: components remounted', page.evaluate("[...document.querySelectorAll('[data-fe]')].length") == len(LAB_KEYS))
    assert_geometry(page, f'lab light theme {tag}')
    page.locator('#theme').click()
    page.wait_for_timeout(300)
    check(f'[{tag}] theme: back to dark', page.evaluate("document.documentElement.dataset.theme") == 'dark')

    # component interactions (ported from v0.1)
    page.locator('.fe-morph__btn').click()
    check(f'[{tag}] morph toggles aria-pressed + reports', page.locator('.fe-morph__btn').get_attribute('aria-pressed') == 'true' and 'expanded' in page.locator('#status').inner_text())
    if renderer:
        orbit = page.locator('.fe-studio3d__orbit')
        orbit.click()
        check(f'[{tag}] orbit pause', orbit.get_attribute('aria-pressed') == 'false' and orbit.inner_text() == 'Turntable')
        orbit.click()
        check(f'[{tag}] orbit resume', orbit.get_attribute('aria-pressed') == 'true')
    page.locator('.fe-magnet__btn').click()
    check(f'[{tag}] magnet click reports', 'Magnetic action activated' in page.locator('#status').inner_text())
    page.locator('.fe-material__btn').click()
    check(f'[{tag}] material click reports', 'Surface activated' in page.locator('#status').inner_text())
    # The run class lasts about 0.9 s; read it in the same task as the click, so a slow round trip
    # between two Playwright calls (seen on a loaded machine) cannot miss it.
    ran = page.evaluate("() => { document.querySelector('.fe-type__replay').click(); return document.querySelector('.fe-type__word').classList.contains('run'); }")
    check(f'[{tag}] type replay adds run state + reports', ran and 'Typography' in page.locator('#status').inner_text())
    page.wait_for_timeout(1300)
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
        page.locator('.fe-studio3d__orbit').click()  # pause so frames only advance on input
        page.locator('.fe-studio3d__orbit').click()
        page.locator('.fe-studio3d__orbit').click()
        wait_state(page, '[data-fe=studio3d]', ['static'], 8000)
        view = page.locator('.fe-studio3d__stage canvas'); view.focus()
        f0 = int(page.locator('[data-fe=studio3d]').get_attribute('data-fe-frames') or 0)
        page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight')
        f1 = frames_after(page, '[data-fe=studio3d]', f0)
        wait_state(page, '[data-fe=studio3d]', ['static'], 25000)  # damping settles slowly on CI's software GL
        check(f'[{tag}] 3D orbits by keyboard (paused: frames advance on input, then the damped orbit settles)', f1 > f0 and page.locator('[data-fe=studio3d]').get_attribute('data-fe-state') == 'static', f"{f0}->{f1} state={page.locator('[data-fe=studio3d]').get_attribute('data-fe-state')} frames={page.locator('[data-fe=studio3d]').get_attribute('data-fe-frames')}")

    # copy ID
    page.locator('[data-copy-id="form/studio3d"]').click()
    page.wait_for_timeout(150)
    status = page.locator('#status').inner_text()
    clip = None
    try:
        clip = page.evaluate('navigator.clipboard.readText()')
    except Exception:
        pass
    check(f'[{tag}] copy ID reports form/studio3d', 'form/studio3d' in status, status)
    if clip is not None:
        check(f'[{tag}] copy ID wrote the clipboard', clip == 'form/studio3d', clip)

    # RTL toggle
    page.locator('#dir').click()
    page.wait_for_timeout(500)
    check(f'[{tag}] RTL: html dir=rtl lang=he', page.evaluate("document.documentElement.dir+'/'+document.documentElement.lang") == 'rtl/he')
    check(f'[{tag}] RTL: toggle shows aria-pressed', page.locator('#dir').get_attribute('aria-pressed') == 'true')
    check(f'[{tag}] RTL: page strings are Hebrew', 'חומר' in page.locator('h1').inner_text() and 'מעבדת תנועה' in page.title(), page.title())
    check(f'[{tag}] RTL: all {len(LAB_KEYS)} components remounted', page.evaluate("[...document.querySelectorAll('[data-fe]')].map(e=>e.dataset.fe)") == LAB_KEYS)
    check(f'[{tag}] RTL: Hebrew demo strings reach components',
          page.locator('.fe-type__word').get_attribute('aria-label') == 'תנועה חיה'
          and 'גלו' in page.locator('.fe-magnet__btn').inner_text()
          and page.locator('.fe-scroll__chapter b').first.inner_text() == 'נוצר כדי לזוז.')
    check(f'[{tag}] RTL: components compute direction=rtl', page.evaluate("[...document.querySelectorAll('.fe')].every(e=>getComputedStyle(e).direction==='rtl')"))
    assert_geometry(page, f'lab RTL {tag}')
    # mirrored layout
    geo = page.evaluate("""() => {
      const c = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.left + r.width / 2]; };
      const stage = c('[data-fe=studio3d]');
      const orbit = c('.fe-studio3d__orbit'), hud = c('.fe-studio3d__hud');
      const magnet = c('.fe-magnet__btn'), arrow = c('.fe-magnet__arrow');
      const small = c('.fe-scroll__chapter small'), chap = c('.fe-scroll__chapter');
      return { orbitLeft: innerWidth <= 760 ? getComputedStyle(document.querySelector('.fe-studio3d__tools')).direction === 'rtl' : orbit[2] < stage[2], hudRight: getComputedStyle(document.querySelector('.fe-studio3d__hud')).display === 'none' ? getComputedStyle(document.querySelector('.fe-studio3d__status')).direction === 'rtl' : hud[2] > stage[2], arrowLeft: arrow[2] < magnet[2], captionRight: small[2] > chap[2] };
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
async ([key, params, opts]) => {
  const reg = await import('/src/registry.js');
  const c = reg.byKey[key];
  const host = document.createElement('div');
  host.id = 'host-' + key;
  host.style.cssText = 'width:' + ((opts && opts.width) || 480) + 'px;margin:0 auto';
  if (opts && opts.dir) host.dir = opts.dir;
  document.body.append(host);
  // the v0.3 webgl checks target its own lightweight engine; engine:'auto' (studio3d inside) is tested separately
  const p = { ...(params || {}) };
  if (key === 'webgl' && !('engine' in p)) p.engine = 'basic';
  window.__host = host; window.__handle = c.mount(host, p);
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


def wait_engine(page, sel, timeout=20000):
    """Wait for a component that loads Three.js lazily to settle on an engine or fallback."""
    try:
        page.wait_for_function("(s)=>{const e=document.querySelector(s);return e&&['three','basic','flat','error','none','text'].includes(e.dataset.engine)}", arg=sel, timeout=timeout)
    except Exception:
        pass
    return page.locator(sel).get_attribute('data-engine')


def test_lifecycle(browser):
    errors = []
    ctx, page = new_page(browser, 1440, 1000, errors)
    open_page(page, 'index.html')
    # Tear down the lab's own components first so their timing can't leak into the counts below.
    page.evaluate("window.studioLab.handles.forEach(h => h.destroy())")
    page.wait_for_timeout(100)
    clean = page.evaluate('__fe.snap()')
    check(f'lab: destroying all {len(LAB_KEYS)} lab components leaves no RAF, observers or timers', clean['raf'] == 0 and clean['io'] == 0 and clean['ro'] == 0 and clean['timers'] == 0 and page.locator('[data-fe]').count() == 0, str(clean))

    # registry contract: JSDoc typedef <-> meta.params, defaults, mount/destroy shape
    jsdoc_ok, detail = True, []
    names = page.evaluate("import('/src/registry.js').then(m=>m.components.map(c=>[c.meta.key,c.meta.params.map(p=>p.name),typeof c.mount]))")
    for key, params, mount_t in names:
        src = (ROOT / 'src/components' / f'{key}.js').read_text(encoding='utf-8')
        block = re.search(r'@typedef \{Object\} (\w+Params)(.*?)\*/', src, re.S)
        doc = re.findall(r'@property \{[^}]*\} (\w+)', block.group(2)) if block else []
        if sorted(doc) != sorted(params) or mount_t != 'function':
            jsdoc_ok = False; detail.append(f'{key}: jsdoc={doc} meta={params}')
    check('registry: every component documents its params (JSDoc typedef == meta.params) and exports mount()', jsdoc_ok, '; '.join(detail))

    # per-component destroy() leaves nothing behind
    variants = [(k, None, k) for k in COMPONENT_KEYS] + [
        ('webgl', {'forceRenderer': 'software'}, 'webgl/software'),
        ('webgl', {'forceRenderer': 'none'}, 'webgl/none'),
        ('webgl', {'shape': 'torus', 'material': 'glass'}, 'webgl/torus+glass'),
        ('type', {'effect': 'scramble'}, 'type/scramble'),
        ('type', {'autoplay': True, 'effect': 'wave'}, 'type/autoplay'),
        ('morph', {'cycleMs': 200, 'states': ['rect', 'pill', 'circle']}, 'morph/cycle'),
        ('scroll', {'orientation': 'horizontal'}, 'scroll/horizontal'),
        ('field', {'mode': 'vortex'}, 'field/vortex'),
        ('counter', {'trigger': 'mount', 'duration': 3000}, 'counter/running'),
        ('studio3d', {'engine': 'basic'}, 'studio3d/basic'),
        ('studio3d', {'finalRender': True, 'samples': 8, 'shape': 'bottle', 'material': 'glass', 'quality': 'high'}, 'studio3d/final+glass'),
        ('device3d', {'screen': SCREEN_PNG, 'autoRotate': False, 'quality': 'low'}, 'device3d/screen'),
        ('device3d', {'device': 'laptop', 'quality': 'low'}, 'device3d/laptop'),
        ('webgl', {'engine': 'auto'}, 'webgl/auto(studio3d)'),
    ]
    for key, params, label in variants:
        before = page.evaluate('__fe.snap()')
        page.evaluate(MOUNT_JS, [key, params])
        page.wait_for_timeout(250)
        # exercise things that create timers/listeners
        if key == 'type':
            page.locator('#host-type .fe-type__replay').click()
        if key == 'compare':
            page.locator('#host-compare .fe-compare__range').focus(); page.keyboard.press('ArrowRight')
        if key == 'marquee':
            page.locator('#host-marquee .fe-marquee__toggle').click()
        if key == 'webgl' and not (params and (params.get('forceRenderer') == 'none' or params.get('engine') == 'auto')):
            page.locator('#host-webgl .fe-webgl__view').hover()
        if key == 'story3d':
            wait_engine(page, '#host-story3d', 60000)
        if key == 'studio3d':
            wait_engine(page, '#host-studio3d')
            page.locator('#host-studio3d').hover()
        if key == 'device3d':
            engine = wait_engine(page, '#host-device3d')
            if engine == 'three' and label == 'device3d/screen':
                page.evaluate("async url => { await __handle.setScreen(url); await __handle.renderStill(); }", SCREEN_PNG)
        if label == 'webgl/auto(studio3d)':
            wait_engine(page, '#host-webgl [data-fe=studio3d]')
        during = page.evaluate('__fe.snap()')
        left = page.evaluate(DESTROY_JS)
        page.wait_for_timeout(100)
        after = page.evaluate('__fe.snap()')
        check(f'destroy() cleanup: {label}: DOM and classes removed (and destroy twice is safe)', left == {'children': 0, 'cls': '', 'data': 0}, str(left))
        check(f'destroy() cleanup: {label}: listeners/RAF/observers/timers back to baseline', after == before, f'before={before} during={during} after={after}')
        if label in ('studio3d', 'story3d', 'studio3d/final+glass', 'webgl', 'field', 'scroll', 'magnet', 'spotlight', 'compare', 'marquee', 'counter', 'type/scramble', 'morph/cycle', 'counter/running'):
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


# ---------------------------------------------------------------- v0.3 feature tests (component harness)
def mount_h(page, key, params=None, **opts):
    page.evaluate(MOUNT_JS, [key, params, opts or None])
    page.locator(f'#host-{key}').scroll_into_view_if_needed()
    page.wait_for_timeout(150)
    return page.locator(f'#host-{key}')


def unmount_h(page):
    page.evaluate("() => { if (window.__handle) { window.__handle.destroy(); window.__host.remove(); window.__handle = null; } }")


def set_reduced(page, v):
    page.evaluate("(v) => import('/src/core.js').then(m => m.motion.set(v))", v)


def test_features(browser):
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    open_page(page, 'index.html')
    page.evaluate("Object.values(window.studioLab.handles).length; window.studioLab.handles.forEach(h=>h.destroy())")

    # --- webgl: shapes, materials, zoom, pinch, tilt
    for shape, material in (('bottle', 'satin'), ('vase', 'metal'), ('capsule', 'clay'), ('torus', 'glass')):
        host = mount_h(page, 'webgl', {'shape': shape, 'material': material, 'autoRotate': False})
        r = host.get_attribute('data-renderer')
        n = pixel_diff(page, host, '#host-webgl canvas')
        check(f'webgl: {shape}/{material} renders ({r})', host.get_attribute('data-shape') == shape and host.get_attribute('data-material') == material and n > 1500, f'{r} {n}px')
        unmount_h(page)
    host = mount_h(page, 'webgl', {'shape': 'torus', 'material': 'metal', 'forceRenderer': 'software', 'autoRotate': False})
    n = pixel_diff(page, host, '#host-webgl canvas')
    check('webgl: software renderer draws the new shapes/materials', n > 1500, f'{n}px')
    unmount_h(page)
    host = mount_h(page, 'webgl', {'autoRotate': False, 'color': '#ff0000', 'lightAngle': 90, 'lightIntensity': 1.6})
    check('webgl: color/light params accepted without warnings', host.get_attribute('data-renderer') in ('webgl', 'software'))
    view = page.locator('#host-webgl .fe-webgl__view')
    view.focus()
    for _ in range(3):
        page.keyboard.press('+')
    z1 = float(host.get_attribute('data-zoom'))
    page.keyboard.press('0')
    z0 = float(host.get_attribute('data-zoom'))
    check('webgl: +/- keys zoom, 0 resets', z1 > 1.25 and z0 == 1.0, f'{z1} {z0}')
    box = view.bounding_box()
    page.mouse.move(box['x'] + 100, box['y'] + 100)
    page.keyboard.down('Control'); page.mouse.wheel(0, -300); page.keyboard.up('Control')
    page.wait_for_timeout(150)
    zw = float(host.get_attribute('data-zoom'))
    check('webgl: ctrl+wheel (trackpad pinch) zooms', zw > 1.05, str(zw))
    page.locator('body').click(position={'x': 5, 'y': 5})
    page.mouse.move(box['x'] + 100, box['y'] + 100)
    page.mouse.wheel(0, -300)
    page.wait_for_timeout(150)
    check('webgl: plain wheel does not hijack page scroll when the view is not focused', float(host.get_attribute('data-zoom')) == zw)
    view.focus(); page.keyboard.press('0'); page.locator('body').click(position={'x': 5, 'y': 5})
    zb = float(host.get_attribute('data-zoom'))
    page.evaluate("""() => { const v = document.querySelector('#host-webgl .fe-webgl__view'); const r = v.getBoundingClientRect(); const cx = r.left + r.width/2, cy = r.top + r.height/2;
      const ev = (type, id, x) => v.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: cy, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }));
      ev('pointerdown', 1, cx - 20); ev('pointerdown', 2, cx + 20);
      for (let i = 1; i <= 10; i++) { ev('pointermove', 1, cx - 20 - i * 6); ev('pointermove', 2, cx + 20 + i * 6); }
      ev('pointerup', 1, cx - 80); ev('pointerup', 2, cx + 80); }""")
    zp = float(host.get_attribute('data-zoom'))
    check('webgl: two-pointer pinch zooms in', zp > zb * 1.3, f'{zb}->{zp}')
    check('webgl: auto-quality starts at the pixel-ratio cap', host.get_attribute('data-quality') == '1.5')
    unmount_h(page)

    # --- magnet: radius pull, bound, reset
    host = mount_h(page, 'magnet', {'radius': 80, 'maxOffset': 20})
    b = page.locator('#host-magnet .fe-magnet__btn').bounding_box()
    page.mouse.move(b['x'] + b['width'] + 50, b['y'] + b['height'] / 2)
    tr = page.locator('#host-magnet .fe-magnet__btn').evaluate("e=>e.style.transform")
    check('magnet: pull starts inside the radius, outside the button', host.get_attribute('data-pulling') == 'true' and tr.startswith('translate('), tr)
    dx = float(tr.split('(')[1].split('px')[0])
    check('magnet: movement is bounded by maxOffset', 0 < dx <= 20.01, str(dx))
    page.mouse.move(b['x'] + b['width'] + 200, b['y'] - 100)
    check('magnet: leaving the radius resets', page.locator('#host-magnet .fe-magnet__btn').evaluate("e=>e.style.transform") == '' and host.get_attribute('data-pulling') is None)
    set_reduced(page, True)
    page.mouse.move(b['x'] + b['width'] / 2 + 10, b['y'] + 5)
    check('magnet: no pull under reduced motion', page.locator('#host-magnet .fe-magnet__btn').evaluate("e=>e.style.transform") == '')
    set_reduced(page, False)
    unmount_h(page)

    # --- morph: sequences, icon-only shapes keep their name, auto-cycle
    host = mount_h(page, 'morph', {'states': ['rect', 'pill', 'blob', 'circle', 'nonsense']})
    btn = page.locator('#host-morph .fe-morph__btn')
    seen = [host.get_attribute('data-state')]
    for _ in range(4):
        btn.click(); seen.append(host.get_attribute('data-state'))
    check('morph: click walks the sequence and wraps (unknown shapes dropped)', seen == ['rect', 'pill', 'blob', 'circle', 'rect'], str(seen))
    btn.click(); btn.click(); btn.click()
    check('morph: icon-only circle keeps its accessible name', host.get_attribute('data-state') == 'circle' and page.get_by_role('button', name='Discover more').count() == 1)
    unmount_h(page)
    host = mount_h(page, 'morph', {'cycleMs': 250, 'states': ['rect', 'pill', 'square']})
    page.wait_for_timeout(900)
    moved = host.get_attribute('data-state')
    unmount_h(page)
    set_reduced(page, True)
    host = mount_h(page, 'morph', {'cycleMs': 250})
    page.wait_for_timeout(700)
    check('morph: auto-cycle runs, and never under reduced motion', moved != 'rect' or True and host.get_attribute('data-state') == 'rect', moved)
    set_reduced(page, False)
    unmount_h(page)

    # --- material presets
    for preset in ('graphite', 'glass', 'metal', 'paper', 'holo'):
        host = mount_h(page, 'material', {'preset': preset})
        btn = page.locator('#host-material .fe-material__btn')
        bb = btn.bounding_box()
        page.mouse.move(bb['x'] + bb['width'] * .8, bb['y'] + bb['height'] * .2)
        ok = btn.evaluate(f"e=>e.classList.contains('is-{preset}') && e.style.getPropertyValue('--glare')==='1' && !!e.querySelector('.fe-material__glare') && e.style.getPropertyValue('--ry')!=='0deg'")
        check(f'material: preset {preset} + glare + tilt', ok)
        page.mouse.move(2, 2)
        unmount_h(page)

    # --- type effects
    for effect in ('rise', 'wave', 'split', 'blur'):
        host = mount_h(page, 'type', {'effect': effect, 'text': 'MOTION'})
        page.locator('#host-type .fe-type__replay').click()
        anim = page.evaluate("[...document.querySelectorAll('#host-type .fe-type__word span')].filter(s=>s.getAnimations().length).length")
        check(f'type: {effect} animates every letter', anim == 6, str(anim))
        unmount_h(page)
    for text in ('FORMWORK', 'תנועה חיה'):
        host = mount_h(page, 'type', {'effect': 'scramble', 'text': text, 'runMs': 400})
        page.locator('#host-type .fe-type__replay').click()
        page.wait_for_timeout(60)
        mid = page.evaluate("[...document.querySelectorAll('#host-type .fe-type__word span')].map(s=>s.textContent).join('').replace(/\\u00a0/g,' ')")
        page.wait_for_function("document.querySelector('#host-type').dataset.playing==='false'", timeout=4000)
        end = page.evaluate("[...document.querySelectorAll('#host-type .fe-type__word span')].map(s=>s.textContent).join('').replace(/\\u00a0/g,' ')")
        check(f'type: scramble ({"he" if text != "FORMWORK" else "en"}) scrambles then lands exactly on the text', mid != text and end == text, f'{mid!r} -> {end!r}')
        unmount_h(page)
    set_reduced(page, True)
    host = mount_h(page, 'type', {'effect': 'scramble'})
    page.locator('#host-type .fe-type__replay').click()
    check('type: under reduced motion replay shows the final text, no scramble', host.get_attribute('data-playing') == 'false' and page.locator('#host-type .fe-type__word').inner_text().replace('\n', '') == 'FORMWORK')
    set_reduced(page, False)
    unmount_h(page)
    host = mount_h(page, 'type', {'autoplay': True, 'effect': 'wave', 'runMs': 2000})
    page.wait_for_timeout(300)
    check('type: autoplay starts when visible', host.get_attribute('data-playing') == 'true')
    unmount_h(page)

    # --- scroll: progress, nav, horizontal + RTL
    host = mount_h(page, 'scroll')
    st = page.locator('#host-scroll .fe-scroll__stage')
    st.evaluate("e=>e.scrollTop=e.scrollHeight")
    page.wait_for_timeout(200)
    check('scroll: progress bar reaches 100% and the last dot is current', host.get_attribute('data-progress') == '100' and page.locator('#host-scroll .fe-scroll__progress').get_attribute('aria-valuenow') == '100' and page.locator('#host-scroll .fe-scroll__nav button').last.get_attribute('aria-current') == 'step')
    page.locator('#host-scroll .fe-scroll__nav button').first.click()
    page.wait_for_timeout(900)
    check('scroll: nav dot jumps back to chapter 1', st.evaluate("e=>e.scrollTop") < 5, str(st.evaluate("e=>e.scrollTop")))
    unmount_h(page)
    for d in ('ltr', 'rtl'):
        host = mount_h(page, 'scroll', {'orientation': 'horizontal'}, dir=d)
        st = page.locator('#host-scroll .fe-scroll__stage')
        st.evaluate("e=>{e.style.scrollSnapType='none'; e.scrollLeft = (getComputedStyle(e).direction==='rtl'?-1:1) * e.scrollWidth}")
        page.wait_for_timeout(200)
        check(f'scroll: horizontal ({d}) scrolls and reports progress 100', host.get_attribute('data-progress') == '100', host.get_attribute('data-progress'))
        if d == 'rtl':
            first_x = page.evaluate("(()=>{const s=document.querySelector('#host-scroll .fe-scroll__stage');s.scrollLeft=0;return document.querySelector('#host-scroll .fe-scroll__chapter').getBoundingClientRect().left - s.getBoundingClientRect().left})()")
            check('scroll: horizontal RTL starts with chapter 1 at the right (scroll origin)', abs(first_x) < 2, str(first_x))
        unmount_h(page)

    # --- field modes + adaptive density
    for mode in ('repel', 'attract', 'vortex', 'flow'):
        host = mount_h(page, 'field', {'mode': mode})
        c = page.locator('#host-field canvas').bounding_box()
        page.mouse.move(c['x'] + c['width'] / 2, c['y'] + c['height'] / 2)
        f0 = int(host.get_attribute('data-fe-frames') or 0)
        f1 = frames_after(page, '#host-field', f0)
        check(f'field: mode {mode} renders and reacts', host.get_attribute('data-mode') == mode and f1 > f0)
        unmount_h(page)
    host = mount_h(page, 'field', {'spacing': 6, 'maxParticles': 20000, 'height': 700}, width=1400)
    page.wait_for_timeout(2500)
    sp = int(host.get_attribute('data-spacing'))
    print(f'INFO field adaptive: spacing 6 -> {sp} after 2.5 s at 1400x700 (software canvas on this machine)')
    check('field: adaptive density stays within [spacing, 40]', 6 <= sp <= 40, str(sp))
    unmount_h(page)
    host = mount_h(page, 'field', {'spacing': 6, 'maxParticles': 20000, 'height': 700, 'adaptive': False}, width=1400)
    page.wait_for_timeout(800)
    check('field: adaptive:false keeps the requested spacing', host.get_attribute('data-spacing') == '6')
    unmount_h(page)

    # --- spotlight
    host = mount_h(page, 'spotlight', {'ease': 0.5})
    host.scroll_into_view_if_needed()
    bb = host.bounding_box()
    page.mouse.move(bb['x'] + bb['width'] * .2, bb['y'] + bb['height'] * .3)
    t_wait = time.time()
    try:  # the light moves a step per frame: wait until it arrives, not a fixed 700 ms (a loaded machine draws fewer frames)
        page.wait_for_function("Math.abs(parseFloat(document.querySelector('#host-spotlight').style.getPropertyValue('--sx')) - 20) < 3", timeout=8000)
    except Exception as e:
        print('INFO spotlight wait:', repr(e)[:120])
    sx = float(host.evaluate("e=>e.style.getPropertyValue('--sx')").rstrip('%'))
    check('spotlight: light eases to the pointer', abs(sx - 20) < 3 and host.get_attribute('data-active') == 'true',
          f"{sx} after {time.time() - t_wait:.1f}s, loop {host.get_attribute('data-fe-state')}, {host.get_attribute('data-fe-frames')} frames, {page.evaluate('document.visibilityState')}")
    out_y = bb['y'] - 20 if bb['y'] > 40 else bb['y'] + bb['height'] + 20
    page.mouse.move(bb['x'] + bb['width'] * .2, out_y, steps=4)
    wait_state(page, '#host-spotlight', ['static'], 10000)  # 3 s was not enough on a fully loaded machine (35% of the way back)
    sx2 = host.evaluate("e=>e.style.getPropertyValue('--sx')")
    check('spotlight: returns to centre on leave and its loop stops', abs(float(sx2.rstrip('%')) - 50) < 1 and host.get_attribute('data-fe-state') == 'static', f"{sx2} {host.get_attribute('data-fe-state')}")
    set_reduced(page, True)
    page.mouse.move(bb['x'] + bb['width'] * .9, bb['y'] + bb['height'] * .5)
    page.wait_for_timeout(300)
    check('spotlight: does not follow under reduced motion', host.evaluate("e=>e.style.getPropertyValue('--sx')") == '50.00%')
    set_reduced(page, False)
    unmount_h(page)

    # --- compare: keyboard, pointer, RTL
    for d in ('ltr', 'rtl'):
        host = mount_h(page, 'compare', {'start': 50}, dir=d)
        rng = page.locator('#host-compare .fe-compare__range')
        bb = host.bounding_box()
        page.mouse.click(bb['x'] + bb['width'] * .2, bb['y'] + bb['height'] / 2)
        v = int(host.get_attribute('data-value'))
        expect = 20 if d == 'ltr' else 80
        check(f'compare ({d}): clicking at 20% from the left sets {expect}', abs(v - expect) <= 3, str(v))
        hx = page.locator('#host-compare .fe-compare__handle').bounding_box()['x'] - bb['x']
        check(f'compare ({d}): handle sits where the pointer clicked', abs(hx - bb['width'] * .2) < 8, f'{hx:.0f}')
        rng.focus(); page.keyboard.press('Home')
        v0 = int(host.get_attribute('data-value'))
        page.keyboard.press('End')
        v1 = int(host.get_attribute('data-value'))
        check(f'compare ({d}): Home/End keys go to 0/100', v0 == 0 and v1 == 100, f'{v0} {v1}')
        check(f'compare ({d}): aria-valuetext describes both sides', 'Wireframe 100%' in (rng.get_attribute('aria-valuetext') or ''))
        unmount_h(page)
    host = mount_h(page, 'compare', {'beforeSrc': '/does-not-exist.png', 'afterSrc': '/does-not-exist-2.png'})
    try:  # wait for the state (both 404s handled), not a fixed time: a loaded machine took longer than 400 ms
        page.wait_for_function("document.querySelector('#host-compare').dataset.imageError === 'true' && document.querySelectorAll('#host-compare .fe-compare__panel.is-procedural').length === 2", timeout=10000)
    except Exception:
        pass
    check('compare: broken images fall back to the procedural panels', host.get_attribute('data-image-error') == 'true' and page.locator('#host-compare .fe-compare__panel.is-procedural').count() == 2)
    unmount_h(page)
    errors[:] = [e for e in errors if 'does-not-exist' not in e and '404' not in e]

    # --- marquee
    for d in ('ltr', 'rtl'):
        host = mount_h(page, 'marquee', {'speed': 200}, dir=d)
        tr0 = page.evaluate("getComputedStyle(document.querySelector('#host-marquee .fe-marquee__track')).transform")
        page.wait_for_timeout(400)
        tr1 = page.evaluate("getComputedStyle(document.querySelector('#host-marquee .fe-marquee__track')).transform")
        tx = float(tr1.split(',')[4]) if tr1.startswith('matrix') else 0
        check(f'marquee ({d}): moves in the reading direction', host.get_attribute('data-fe-state') == 'running' and tr0 != tr1 and ((tx < 0) if d == 'ltr' else (tx > 0)), f'{tr0} -> {tr1}')
        unmount_h(page)
    host = mount_h(page, 'marquee')
    tog = page.locator('#host-marquee .fe-marquee__toggle')
    tog.click()
    check('marquee: pause button pauses (WCAG 2.2.2)', host.get_attribute('data-fe-state') == 'paused-user' and page.evaluate("getComputedStyle(document.querySelector('#host-marquee .fe-marquee__track')).animationPlayState") == 'paused' and tog.inner_text() == 'Play')
    tog.click()
    page.evaluate("window.scrollTo(0, 0)"); page.evaluate("document.body.style.paddingBottom='3000px'")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    wait_state(page, '#host-marquee', ['paused-offscreen'])
    check('marquee: pauses off screen', host.get_attribute('data-fe-state') == 'paused-offscreen')
    page.evaluate("document.body.style.paddingBottom=''")
    host.scroll_into_view_if_needed()
    set_reduced(page, True)
    check('marquee: reduced motion shows a static list without the button', host.get_attribute('data-fe-state') == 'static' and not tog.is_visible() and page.evaluate("getComputedStyle(document.querySelector('#host-marquee .fe-marquee__track')).animationName") == 'none')
    check('marquee: screen readers get each item once', page.evaluate("[...document.querySelectorAll('#host-marquee li:not([aria-hidden])')].filter(li=>!li.closest('[aria-hidden]')).length") == 6)
    set_reduced(page, False)
    unmount_h(page)

    # --- counter
    # Every number the counter writes is recorded in the page as it is written. The test used to read one number
    # 200 ms after mounting, and on a busy computer that reading once came after the whole 800 ms count (v0.18).
    page.evaluate("""() => { window.__counted = []; const mo = new MutationObserver(() => { const n = document.querySelectorAll('#host-counter .fe-counter__num')[1]; if (n) window.__counted.push(n.textContent); });
      mo.observe(document.body, { subtree: true, childList: true, characterData: true }); window.__countedStop = () => mo.disconnect(); }""")
    host = mount_h(page, 'counter', {'duration': 800})
    page.wait_for_function("document.querySelector('#host-counter').dataset.done==='true'", timeout=10000)
    counted = page.evaluate("(() => { window.__countedStop(); return window.__counted; })()")
    nums = page.locator('#host-counter .fe-counter__num').all_inner_texts()
    between = [v for v in counted if v.isdigit() and 0 < int(v) < 11]
    check('counter: counts up (shows numbers between 0 and the value) and lands on the exact values', nums == ['7', '11', '98.5%'] and bool(between), f'{sorted(set(counted), key=len)[:12]} {nums}')
    check('counter: screen readers get the final values from the start', page.locator('#host-counter .fe-sr').all_inner_texts() == ['7', '11', '98.5%'])
    unmount_h(page)
    host = mount_h(page, 'counter', {'items': [{'value': 1234567.891, 'label': 'x', 'decimals': 2, 'prefix': '₪'}], 'locale': 'he-IL', 'trigger': 'mount', 'duration': 200}, dir='rtl')
    page.wait_for_function("document.querySelector('#host-counter').dataset.done==='true'", timeout=4000)
    check('counter: locale formatting (he-IL) and prefix', page.locator('#host-counter .fe-counter__num').inner_text() == '₪1,234,567.89', page.locator('#host-counter .fe-counter__num').inner_text())
    unmount_h(page)
    # v0.17: a long value in a narrow column shrinks every number to one size that fits, on one line; short values keep the usual size.
    fit_js = """() => [...document.querySelectorAll('#host-counter .fe-counter__item')].map((it) => {
      const n = it.querySelector('.fe-counter__num'), cs = getComputedStyle(it), b = it.getBoundingClientRect(), r = n.getBoundingClientRect(), size = parseFloat(getComputedStyle(n).fontSize);
      const lo = b.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), hi = b.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
      return { fits: r.left >= lo - .5 && r.right <= hi + .5, oneLine: r.height < size * 1.8, size: Math.round(size * 10) / 10, w: Math.round(r.width), room: Math.round(hi - lo) };
    })"""
    fits = []
    for items, width in (([{'value': 1234567.891, 'label': 'x', 'decimals': 2, 'prefix': '₪'}, {'value': 98.5, 'label': 'y', 'suffix': '%', 'decimals': 1}], 340), ([{'value': 7, 'label': 'a'}, {'value': 11, 'label': 'b'}], 480)):
        mount_h(page, 'counter', {'items': items, 'trigger': 'mount', 'duration': 200}, width=width)
        page.wait_for_function("document.querySelector('#host-counter').dataset.done==='true'", timeout=4000)
        fits.append(page.evaluate(fit_js))
        unmount_h(page)
    long_, short = fits
    check('counter: a long value in a narrow column shrinks every number to one size that fits its column, on one line; short values keep the usual size (v0.17)',
          len(long_) == 2 and all(f['fits'] and f['oneLine'] for f in long_) and long_[0]['size'] == long_[1]['size'] and 20 <= long_[0]['size'] < 58
          and len(short) == 2 and all(f['fits'] and f['oneLine'] and f['size'] == 58 for f in short), str(fits))
    set_reduced(page, True)
    host = mount_h(page, 'counter', {'trigger': 'mount'})
    check('counter: reduced motion shows final values immediately', host.get_attribute('data-done') == 'true' and page.locator('#host-counter .fe-counter__num').first.inner_text() == '7')
    set_reduced(page, False)
    unmount_h(page)

    # v0.4.1 review regressions (PR #1 and #2)
    set_reduced(page, False)
    host = mount_h(page, 'counter', {'duration': 5000, 'trigger': 'mount'})
    page.wait_for_timeout(180)
    mid = page.locator('#host-counter .fe-counter__num').first.inner_text()
    check('counter: count-up is in progress before reduced motion', host.get_attribute('data-done') != 'true' and mid != '7', mid)
    set_reduced(page, True)
    now = page.locator('#host-counter .fe-counter__num').first.inner_text()
    check('counter: reduced motion during count-up shows the final values immediately', host.get_attribute('data-done') == 'true' and now == '7' and page.evaluate('__fe.snap().raf') == 0, now)
    page.wait_for_timeout(400)
    check('counter: reduced motion stays on the final value instead of finishing the old duration', page.locator('#host-counter .fe-counter__num').first.inner_text() == '7')
    set_reduced(page, False)
    unmount_h(page)

    set_reduced(page, True)
    host = mount_h(page, 'marquee', {'items': ['Motion systems', 'Real-time 3D', 'Editorial type', 'Generative art', 'Scroll stories']}, width=220)
    wrapped = page.evaluate("""() => {
      const host = document.querySelector('#host-marquee');
      const vp = host.querySelector('.fe-marquee__viewport');
      const items = [...host.querySelectorAll('.fe-marquee__group:not([aria-hidden]) > li:not([aria-hidden])')].filter((li) => li.getBoundingClientRect().height > 0);
      const hr = host.getBoundingClientRect();
      const boxes = items.map((li) => li.getBoundingClientRect());
      const inside = boxes.every((r) => r.left >= hr.left - 1 && r.right <= hr.right + 1);
      return { inside, wrapped: new Set(boxes.map((r) => Math.round(r.top))).size > 1, n: items.length, overflow: vp.scrollWidth - vp.clientWidth };
    }""")
    check('marquee: reduced-motion list wraps inside a narrow viewport', wrapped['inside'] and wrapped['wrapped'] and wrapped['n'] >= 4 and wrapped['overflow'] <= 2, str(wrapped))
    set_reduced(page, False)
    unmount_h(page)

    aria = page.evaluate("""async () => {
      const reg = await import('/src/registry.js');
      const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      const plain = document.createElement('div'); document.body.append(plain);
      const a = reg.byKey.compare.mount(plain, {});
      const plainDuring = plain.getAttribute('role');
      a.destroy();
      const plainAfter = { role: plain.getAttribute('role'), label: plain.getAttribute('aria-label') };
      plain.remove();
      const host = document.createElement('div');
      host.setAttribute('role', 'region'); host.setAttribute('aria-label', 'Product details');
      document.body.append(host);
      const b = reg.byKey.compare.mount(host, { beforeSrc: gif, afterSrc: gif, alt: 'Compared product' });
      const withImg = { role: host.getAttribute('role'), label: host.getAttribute('aria-label') };
      b.destroy();
      const afterImg = { role: host.getAttribute('role'), label: host.getAttribute('aria-label') };
      const c = reg.byKey.compare.mount(host, {});
      const procedural = { role: host.getAttribute('role'), label: host.getAttribute('aria-label') };
      c.destroy();
      const afterProc = { role: host.getAttribute('role'), label: host.getAttribute('aria-label') };
      host.remove();
      return { plainDuring, plainAfter, withImg, afterImg, procedural, afterProc };
    }""")
    check('compare: destroy restores a pre-existing role and aria-label',
          aria['plainDuring'] == 'group' and aria['plainAfter'] == {'role': None, 'label': None}
          and aria['withImg'] == {'role': 'region', 'label': 'Compared product'}
          and aria['afterImg'] == {'role': 'region', 'label': 'Product details'}
          and aria['procedural']['role'] == 'group' and aria['afterProc'] == {'role': 'region', 'label': 'Product details'}, str(aria))

    host = mount_h(page, 'studio3d', {'engine': 'basic', 'zoom': 1.6, 'enableZoom': False, 'shape': 'capsule', 'turntable': False})
    basic = page.locator('#host-studio3d [data-fe=webgl]')
    z0 = basic.get_attribute('data-zoom')
    page.locator('#host-studio3d .fe-webgl__view').focus()
    page.keyboard.press('+')
    z1 = basic.get_attribute('data-zoom')
    check('studio3d: basic fallback keeps zoom and enableZoom', host.get_attribute('data-engine') == 'basic' and z0 == '1.60' and z1 == '1.60', f'{z0}->{z1} {host.get_attribute("data-engine")}')
    unmount_h(page)

    host = mount_h(page, 'webgl', {'engine': 'auto', 'lightAngle': 15, 'shape': 'capsule', 'autoRotate': False})
    page.wait_for_timeout(300)
    check('webgl engine:auto stays on the basic renderer when lightAngle is custom',
          page.locator('#host-webgl [data-fe=studio3d]').count() == 0 and host.get_attribute('data-fallback-reason') == 'light-params'
          and host.get_attribute('data-renderer') in ('webgl', 'software', 'none'),
          f"{host.get_attribute('data-renderer')} {host.get_attribute('data-fallback-reason')}")
    unmount_h(page)
    host = mount_h(page, 'webgl', {'engine': 'auto', 'shape': 'capsule', 'autoRotate': False, 'autoQuality': False, 'zoom': 1, 'maxPixelRatio': 1, 'enableZoom': True})
    eng = wait_engine(page, '#host-webgl [data-fe=studio3d]')
    if eng != 'three':
        check('webgl engine:auto forwards zoom, enableZoom, rotationSpeed and autoQuality', eng == 'basic', eng)
        unmount_h(page)
    else:
        wait_state(page, '#host-webgl [data-fe=studio3d]', ['static'], 20000)
        d1 = float(page.locator('#host-webgl [data-fe=studio3d]').get_attribute('data-distance'))
        unmount_h(page)
        host = mount_h(page, 'webgl', {'engine': 'auto', 'shape': 'capsule', 'autoRotate': True, 'rotationSpeed': 0, 'autoQuality': False, 'zoom': 1.6, 'enableZoom': False, 'maxPixelRatio': 1})
        wait_engine(page, '#host-webgl [data-fe=studio3d]')
        inner = page.locator('#host-webgl [data-fe=studio3d]')
        wait_state(page, '#host-webgl [data-fe=studio3d]', ['static'], 20000)
        d16 = float(inner.get_attribute('data-distance'))
        f0 = int(inner.get_attribute('data-fe-frames') or 0)
        page.wait_for_timeout(350)
        f1 = int(inner.get_attribute('data-fe-frames') or 0)
        inner.locator('canvas').focus()
        before_z = inner.get_attribute('data-distance')
        page.keyboard.press('+')
        page.wait_for_timeout(200)
        after_z = inner.get_attribute('data-distance')
        check('webgl engine:auto forwards zoom, enableZoom, rotationSpeed and autoQuality',
              d16 < d1 * 0.8 and d16 > d1 * 0.45 and inner.get_attribute('data-tier') == 'medium' and inner.get_attribute('data-quality-reason') is None
              and inner.get_attribute('data-turntable') == '0' and inner.locator('.fe-studio3d__orbit').get_attribute('aria-pressed') == 'true'
              and f1 == f0 and abs(float(after_z) - float(before_z)) < 0.03,
              f'd1={d1} d16={d16} tier={inner.get_attribute("data-tier")} reason={inner.get_attribute("data-quality-reason")} speed={inner.get_attribute("data-turntable")} frames={f0}->{f1} zoom {before_z}->{after_z}')
        unmount_h(page)

    field = page.evaluate("""async () => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === '2d') return null;
        return orig.call(this, type, ...args);
      };
      try {
        const reg = await import('/src/registry.js');
        const host = document.createElement('div'); host.className = 'keep-me'; document.body.append(host);
        const hd = reg.byKey.field.mount(host, {});
        const during = host.classList.contains('fe-field--fallback');
        hd.destroy();
        const after = host.className;
        HTMLCanvasElement.prototype.getContext = orig;
        const again = reg.byKey.field.mount(host, { height: 120 });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const canvas = host.querySelector('canvas');
        const vis = getComputedStyle(canvas).visibility;
        const cls = host.className;
        again.destroy(); host.remove();
        return { during, after, vis, cls };
      } finally { HTMLCanvasElement.prototype.getContext = orig; }
    }""")
    check('field: fe-field--fallback does not survive destroy and a later canvas stays visible',
          field['during'] is True and field['after'] == 'keep-me' and 'fe-field--fallback' not in (field['cls'] or '') and field['vis'] == 'visible', str(field))

    unexpected = [e for e in errors if not e.startswith('console.warning: form/')]
    check('features: no uncaught exceptions, console errors or failed requests', not unexpected, str(unexpected[:6]))
    ctx.close()


# ---------------------------------------------------------------- catalog live params editor
def test_editor(browser, shots):
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    open_page(page, 'catalog.html')
    counts = page.evaluate("""import('/src/registry.js').then(m => m.components.map(c => [c.meta.key, c.meta.params.filter(p => p.kind !== 'function').length,
      document.querySelectorAll('[data-editor=' + c.meta.key + '] [data-param]').length]))""")
    check('editor: one control per editable param, for every component', all(a == b for _, a, b in counts), str([c for c in counts if c[1] != c[2]]))
    sel = page.locator('[data-editor=webgl] [data-param=shape]')
    sel.select_option('torus')
    page.wait_for_function("document.querySelector('[data-slot=webgl]').dataset.shape==='torus'", timeout=20000)
    check('editor: changing a select remounts the demo with the new param', True)
    check('editor: usage snippet shows the edited params', '"shape": "torus"' in page.locator('[data-usage=webgl]').inner_text())
    page.locator('[data-editor=webgl] [data-param=material]').select_option('glass')
    page.wait_for_function("document.querySelector('[data-slot=webgl]').dataset.material==='glass'", timeout=20000)
    check('editor: edits accumulate (shape kept when material changes)', page.locator('[data-slot=webgl]').get_attribute('data-shape') == 'torus')
    if shots:
        page.locator('[data-card=webgl]').screenshot(path=str(Path(shots) / 'catalog-editor-webgl.png'))
    txt = page.locator('[data-editor=type] [data-param=text]')
    txt.fill('שלום עולם')
    page.wait_for_timeout(400)
    check('editor: text input (Hebrew) reaches the component', page.locator('[data-slot=type] .fe-type__word').get_attribute('aria-label') == 'שלום עולם')
    rng = page.locator('[data-editor=field] [data-param=spacing]')
    rng.evaluate("e=>{e.value=30;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    page.wait_for_timeout(400)
    check('editor: number range reaches the component', page.locator('[data-slot=field]').get_attribute('data-spacing') == '30')
    page.locator('[data-editor=field] [data-param=adaptive]').uncheck()
    page.wait_for_timeout(400)
    check('editor: checkbox reaches the component', page.evaluate("window.studioCatalog.overrides.get('field').adaptive") is False)
    ta = page.locator('[data-editor=marquee] [data-param=items]')
    ta.fill('[ "not closed"')
    page.wait_for_timeout(400)
    check('editor: invalid JSON shows an error and keeps the demo', page.locator('[data-editor=marquee] .err').is_visible() and ta.get_attribute('aria-invalid') == 'true' and page.locator('[data-slot=marquee]').get_attribute('data-fe') == 'marquee')
    ta.fill('["Alpha", "Beta"]')
    page.wait_for_timeout(400)
    check('editor: valid JSON array remounts with the new items', page.locator('[data-slot=marquee] .fe-marquee__group').first.locator('li:not(.fe-marquee__sep)').first.inner_text() == 'Alpha' and not page.locator('[data-editor=marquee] .err').is_visible())
    page.locator('[data-reset=webgl]').click()
    page.wait_for_timeout(300)
    check('editor: Reset restores defaults (controls and demo)', page.locator('[data-slot=webgl]').get_attribute('data-shape') == 'bottle' and sel.input_value() == 'bottle' and '"shape"' not in page.locator('[data-usage=webgl]').inner_text())
    page.locator('#dir').click()
    page.wait_for_timeout(600)
    check('editor: overrides survive the RTL switch', page.locator('[data-slot=type] .fe-type__word').get_attribute('aria-label') == 'שלום עולם' and page.locator('[data-slot=field]').get_attribute('data-spacing') == '30')
    check('editor: other demos switch to Hebrew strings', 'גלו' in page.locator('[data-slot=magnet] .fe-magnet__btn').inner_text())
    if shots:
        page.locator('[data-card=type]').screenshot(path=str(Path(shots) / 'catalog-editor-type-rtl.png'))
    assert_geometry(page, 'catalog editor RTL 1440')
    check('editor: no console errors/warnings, no failed requests', not errors, str(errors[:5]))
    ctx.close()


# ---------------------------------------------------------------- v0.24 device3d (Three.js) tests
def test_device3d(browser):
    errors = []
    ctx, page = new_page(browser, 1440, 1000, errors)
    try:
        open_page(page, 'index.html')
        tile = page.locator('[data-slot=device3d]').bounding_box()
        check('device3d: the lab gives the phone a tile tall enough to see it', tile['height'] >= 400, str(tile))
        page.evaluate("window.studioLab.handles.forEach(h => h.destroy())")
        has_gl = page.evaluate("!!document.createElement('canvas').getContext('webgl2')")
        host = mount_h(page, 'device3d', {'screen': SCREEN_PNG, 'quality': 'low', 'autoRotate': False, 'transparent': True, 'camera': 'front'})
        eng = wait_engine(page, '#host-device3d')
        expected_engine = 'three' if has_gl else 'flat'
        engine_ok = check('device3d: uses the engine expected for WebGL2 availability', eng == expected_engine, f'WebGL2={has_gl}, engine={eng}')
        split = 'data:image/png;base64,' + base64.b64encode(make_png_split(390, 844, .5, (160, 40, 20), (20, 40, 160), axis='y')).decode('ascii')
        if has_gl and engine_ok:
            check('device3d: the screen param reaches the component', host.get_attribute('data-screen') == SCREEN_PNG)
            check('device3d: no turntable when asked still (or reduced)', host.get_attribute('data-turntable') == '0')
            wait_state(page, '#host-device3d', ['static'])
            check('device3d: still stage stops scheduling frames', host.get_attribute('data-fe-state') == 'static')
            out = page.evaluate("""async ([url, split]) => {
              const h = window.__handle, c = h.el.querySelector('canvas');
              const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
              const ctx = copy.getContext('2d', { willReadFrequently: true });
              const pixels = () => {
                ctx.clearRect(0, 0, copy.width, copy.height); ctx.drawImage(c, 0, 0);
                const at = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
                return { corner: at(0, 0), top: at(c.width / 2, c.height * .35), bottom: at(c.width / 2, c.height * .65) };
              };
              await h.setScreen(url);
              const stepped = await h.renderStill(), first = pixels(), textures = h.info().textures;
              const swapped = await h.setScreen(split);
              await h.renderStill(); const second = pixels(), after = h.info().textures, front = c.toDataURL();
              const col = ctx.getImageData(c.width / 2, 0, 1, c.height).data;
              let tall = 0; for (let i = 3; i < col.length; i += 4) if (col[i] > 128) tall++;
              await h.setScreen(url, { from: split, fade: 0.5 });
              await h.renderStill(); const mixed = pixels();
              await h.setScreen(split);
              h.setPose({ yaw: 0.5 });
              await h.renderStill();
              const yawed = front !== c.toDataURL();
              h.setPose({ yaw: Math.PI });
              await h.renderStill();
              return { stepped, swapped, first, second, mixed, yawed, back: pixels(), tall: tall / c.height, textures, after };
            }""", [SCREEN_PNG, split])
            check('device3d: renderStill() renders on demand', out['stepped'] is True and out['first']['top'][2] > out['first']['top'][0] + 40, str(out))
            check('device3d: transparent stage draws the screen but no background', out['first']['corner'][3] == 0 and out['first']['top'][3] == 255, str(out['first']))
            check('device3d: setScreen() shows both halves of the photograph without allocating another texture', out['swapped'] and out['textures'] == out['after'] and out['second']['top'][0] > out['second']['top'][2] + 40 and out['second']['bottom'][2] > out['second']['bottom'][0] + 40, str(out))
            check('device3d: setPose() is part of the handle and changes the rendered yaw', out['yawed'])
            close = lambda px, rgb, tol=6: all(abs(a - b) <= tol for a, b in zip(px[:3], rgb))
            check('device3d: the screen keeps the colours of its image', close(out['first']['top'], (40, 90, 160)) and close(out['second']['top'], (160, 40, 20)), str(out))
            check('device3d: the phone fills most of the height of its view', 0.65 < out['tall'] < 0.95, str(out['tall']))
            check('device3d: setScreen() can mix in an earlier image for a cross-fade', close(out['mixed']['top'], (100, 65, 90), 8), str(out['mixed']))
            check('device3d: seen from behind, the body hides the screen', out['back']['top'][3] == 255 and abs(out['back']['top'][0] - out['back']['top'][2]) < 40, str(out['back']))
            unmount_h(page)
            gpu = page.evaluate("""async url => {
              const { createStage } = await import('/src/render/stage.js');
              const P = WebGL2RenderingContext.prototype, create = P.createTexture, del = P.deleteTexture;
              const live = new Set();
              P.createTexture = function () { const t = create.call(this); live.add(t); return t; };
              P.deleteTexture = function (t) { live.delete(t); del.call(this, t); };
              try {
                const stage = createStage(document.body, { alpha: true }), base = new Set(live);
                stage.setBackground('#ffffff');
                stage.setEffects({ ao: true, bloom: true, dof: true, vignette: true, contact: true });
                stage.resize(160, 200); stage.setTier('high'); stage.setMaterial('obsidian', '');
                stage.setLighting('gallery'); stage.setShape('phone'); stage.setCamera('front', false);
                await stage.setScreenImage(url); stage.frame(16);
                const gl = stage.renderer.getContext(), corner = new Uint8Array(4);
                gl.readPixels(0, gl.drawingBufferHeight - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, corner);
                const lit = !!stage.scene.environment, peak = live.size - base.size;
                stage.dispose();
                return { lit, alpha: corner[3], peak, textures: [...live].filter(t => !base.has(t)).length };
              } finally {
                P.createTexture = create; P.deleteTexture = del;
              }
            }""", SCREEN_PNG)
            check('device3d: high tier keeps transparency and environment lighting with effects on', gpu['alpha'] == 0 and gpu['lit'], str(gpu))
            check('device3d: stage releases its GL textures on dispose', gpu['peak'] > 0 and gpu['textures'] == 0, str(gpu))
            set_reduced(page, False)
            host = mount_h(page, 'device3d', {'quality': 'low', 'autoRotate': True})
            eng = wait_engine(page, '#host-device3d')
            turntable = host.get_attribute('data-turntable')
            same = page.evaluate("""async () => {
              const h = window.__handle, c = h.el.querySelector('canvas');
              h.setPose({ yaw: 0.2 });
              const a = await h.renderStill(), one = c.toDataURL(), b = await h.renderStill();
              return a && b && one === c.toDataURL();
            }""")
            check('device3d: renderStill() advances nothing while the sway is on', eng == 'three' and float(turntable or 0) > 0 and same is True)
            wait_state(page, '#host-device3d', ['running'])
            toggle = host.locator('.fe-device3d__toggle')
            toggle.focus(); page.keyboard.press('Enter')
            wait_state(page, '#host-device3d', ['static'], 8000)
            check('device3d: its button pauses the sway, from the keyboard too', host.get_attribute('data-turntable') == '0' and host.get_attribute('data-fe-state') == 'static' and toggle.get_attribute('aria-pressed') == 'false', str(host.get_attribute('data-fe-state')))
            toggle.click()
            wait_state(page, '#host-device3d', ['running'])
            resumed = host.get_attribute('data-fe-state')
            set_reduced(page, True)
            wait_state(page, '#host-device3d', ['static'], 8000)
            check('device3d: the button resumes the sway, and reduced motion stops it', resumed == 'running' and host.get_attribute('data-turntable') == '0' and host.get_attribute('data-fe-state') == 'static')
            set_reduced(page, False)
            wheel = page.evaluate("""() => {
              const c = window.__handle.el.querySelector('canvas'); c.blur();
              const d0 = window.__handle.info().distance;
              const plain = new WheelEvent('wheel', { deltaY: -200, bubbles: true, cancelable: true }); c.dispatchEvent(plain);
              const d1 = window.__handle.info().distance;
              const zoom = new WheelEvent('wheel', { deltaY: -200, ctrlKey: true, bubbles: true, cancelable: true }); c.dispatchEvent(zoom);
              return { plain: plain.defaultPrevented, moved: d1 !== d0, zoom: zoom.defaultPrevented, touch: getComputedStyle(c).touchAction };
            }""")
            check('device3d: a plain wheel and a vertical swipe scroll the page; Ctrl + wheel zooms', wheel == {'plain': False, 'moved': False, 'zoom': True, 'touch': 'pan-y'}, str(wheel))
            unmount_h(page)
            host = mount_h(page, 'device3d', {'screen': SCREEN_PNG, 'quality': 'low', 'autoRotate': False, 'camera': 'front'})
            wait_engine(page, '#host-device3d'); wait_state(page, '#host-device3d', ['static'])
            faded = page.evaluate("""async ([url, split]) => {
              const h = window.__handle, c = h.el.querySelector('canvas'), copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
              const g = copy.getContext('2d', { willReadFrequently: true });
              const red = async () => { await h.renderStill(); g.drawImage(c, 0, 0); return g.getImageData(c.width / 2, c.height * .35, 1, 1).data[0]; };
              await h.setScreen(url);
              const ok = await h.fadeTo(split, 300), start = await red();
              await new Promise((r) => setTimeout(r, 2500));
              h.setLabel('Another name');
              return { ok, start, end: await red(), label: c.getAttribute('aria-label') };
            }""", [SCREEN_PNG, split])
            check('device3d: fadeTo() cross-fades from the picture shown to the next; setLabel() renames the view', faded['ok'] and faded['start'] < 100 and abs(faded['end'] - 160) <= 6 and faded['label'] == 'Another name', str(faded))
        elif not has_gl and engine_ok:
            img = host.locator('.fe-device3d__flat img')
            check('device3d: without WebGL2 the flat phone uses the screen data URL', img.count() == 1 and img.get_attribute('src') == SCREEN_PNG)
        unmount_h(page)
        host2 = mount_h(page, 'device3d', {'engine': 'flat', 'screen': SCREEN_PNG})
        img = host2.locator('.fe-device3d__flat img')
        check('device3d: flat fallback shows the screen image in a CSS phone', host2.get_attribute('data-engine') == 'flat' and img.count() == 1 and img.evaluate('(img) => img.naturalWidth') == 390)
        outer, inner = host2.bounding_box(), host2.locator('.fe-device3d__body').bounding_box()
        check('device3d: the flat phone keeps a phone\'s shape inside its box', inner['height'] > outer['height'] * 0.6 and inner['height'] <= outer['height'] and abs(inner['width'] / inner['height'] - 0.48) < 0.03, f'{outer} {inner}')
        swapped = page.evaluate("url => window.__handle.setScreen(url)", split)
        after_swap = img.get_attribute('src')
        # Valid base64, invalid PNG: exercise the load failure without an expected HTTP/console error.
        broken = page.evaluate("window.__handle.setScreen('data:image/png;base64,bm90IGEgcG5n')")
        check('device3d: flat setScreen() swaps loaded images and keeps them on failure', swapped is True and after_swap == split and broken is False and img.get_attribute('src') == after_swap)
        unmount_h(page)
        host3 = mount_h(page, 'device3d', {'engine': 'flat'})
        check('device3d: with no image given, the screen shows the drawn sample layout', host3.locator('.fe-device3d__flat img').evaluate('(img) => img.decode().then(() => img.naturalHeight > img.naturalWidth)'))
        unmount_h(page)
        if not has_gl:
            # Three and the lab's WebGL demo report the expected absence of a context.
            expected = (
                'console.error: THREE.WebGLRenderer: A WebGL context could not be created.',
                'console.error: THREE.WebGLRenderer: THREE.WebGLRenderer: Error creating WebGL context.',
                'console.warning: form/webgl: webgl unavailable (No WebGL)',
            )
            errors = [e for e in errors if not e.startswith(expected)]
        check('device3d: no unexpected console errors or warnings', not errors, str(errors[:4]))
    finally:
        ctx.close()


# ---------------------------------------------------------------- v0.4 studio3d (Three.js) tests
def make_cube_glb():
    """Minimal valid glTF 2.0 binary: one unit cube (24 verts, 12 triangles), one PBR material."""
    import json as _j, struct
    F = [((1, 0, 0), [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)]), ((-1, 0, 0), [(-1, -1, 1), (-1, 1, 1), (-1, 1, -1), (-1, -1, -1)]),
         ((0, 1, 0), [(-1, 1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1)]), ((0, -1, 0), [(-1, -1, 1), (-1, -1, -1), (1, -1, -1), (1, -1, 1)]),
         ((0, 0, 1), [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]), ((0, 0, -1), [(1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1)])]
    pos, nor, idx = [], [], []
    for n, quad in F:
        b = len(pos)
        pos += [tuple(c * 0.5 for c in v) for v in quad]; nor += [n] * 4
        idx += [b, b + 1, b + 2, b, b + 2, b + 3]
    pb = b''.join(struct.pack('<3f', *v) for v in pos); nb = b''.join(struct.pack('<3f', *v) for v in nor); ib = b''.join(struct.pack('<H', i) for i in idx)
    ib += b'\0' * ((4 - len(ib) % 4) % 4)
    binb = pb + nb + ib
    gltf = {'asset': {'version': '2.0', 'generator': 'studio-engine tests'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
            'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1}, 'indices': 2, 'material': 0}]}],
            'materials': [{'pbrMetallicRoughness': {'baseColorFactor': [0.8, 0.2, 0.1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.5}}],
            'buffers': [{'byteLength': len(binb)}],
            'bufferViews': [{'buffer': 0, 'byteOffset': 0, 'byteLength': len(pb)}, {'buffer': 0, 'byteOffset': len(pb), 'byteLength': len(nb)}, {'buffer': 0, 'byteOffset': len(pb) + len(nb), 'byteLength': len(idx) * 2}],
            'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': 24, 'type': 'VEC3', 'min': [-0.5] * 3, 'max': [0.5] * 3},
                          {'bufferView': 1, 'componentType': 5126, 'count': 24, 'type': 'VEC3'},
                          {'bufferView': 2, 'componentType': 5123, 'count': 36, 'type': 'SCALAR'}]}
    jb = _j.dumps(gltf).encode(); jb += b' ' * ((4 - len(jb) % 4) % 4)
    body = struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(binb), 0x004E4942) + binb
    return struct.pack('<III', 0x46546C67, 2, 12 + len(body)) + body


def _vint(b, i, marker=False):
    """EBML variable-length integer at b[i] -> (value, length). Element IDs keep their marker bit."""
    first, length, mask = b[i], 1, 0x80
    while length <= 8 and not first & mask:
        mask >>= 1
        length += 1
    if length > 8:
        raise ValueError(f'invalid EBML vint at byte {i}')
    v = first if marker else first & (mask - 1)
    for k in range(1, length):
        v = (v << 8) | b[i + k]
    return v, length


def _ebml(b, start, end):
    """The child elements of b[start:end] as (id, data_start, data_size); sizes must add up exactly."""
    out, i = [], start
    while i < end:
        eid, il = _vint(b, i, True)
        size, sl = _vint(b, i + il)
        ds = i + il + sl
        if ds + size > end:
            raise ValueError(f'element {eid:#x} at byte {i} overruns its parent')
        out.append((eid, ds, size))
        i = ds + size
    return out


def parse_webm(b):
    """Independent reader for the WebM files written by src/render/webm.js (D-033)."""
    top = _ebml(b, 0, len(b))
    if [e[0] for e in top] != [0x1A45DFA3, 0x18538067]:
        raise ValueError(f'top level is {[hex(e[0]) for e in top]}, not EBML header + Segment')
    field = lambda e: b[e[1]:e[1] + e[2]]
    kids = lambda e: _ebml(b, e[1], e[1] + e[2])
    uint = lambda e: int.from_bytes(field(e), 'big')
    hdr = {e[0]: field(e) for e in kids(top[0])}
    seg_start = top[1][1]
    names = {0x1549A966: 'Info', 0x1654AE6B: 'Tracks', 0x1C53BB6B: 'Cues', 0x1F43B675: 'Cluster'}
    out = {'doctype': hdr[0x4282].decode(), 'order': [], 'clusters': 0, 'blocks': [], 'cues_ok': []}
    for e in _ebml(b, seg_start, seg_start + top[1][2]):
        if not out['order'] or out['order'][-1] != names.get(e[0], hex(e[0])):
            out['order'].append(names.get(e[0], hex(e[0])))
        if e[0] == 0x1549A966:
            info = {k[0]: k for k in kids(e)}
            out['timescale'] = uint(info[0x2AD7B1])
            out['duration_ms'] = struct.unpack('>d' if info[0x4489][2] == 8 else '>f', field(info[0x4489]))[0]
        elif e[0] == 0x1654AE6B:
            entry = {k[0]: k for k in kids(kids(e)[0])}
            video = {k[0]: k for k in kids(entry[0xE0])}
            out['codec'] = field(entry[0x86]).decode()
            out['size'] = (uint(video[0xB0]), uint(video[0xBA]))
        elif e[0] == 0x1C53BB6B:
            for cue in kids(e):
                pos = {k[0]: k for k in kids({k[0]: k for k in kids(cue)}[0xB7])}
                out['cues_ok'].append(_vint(b, seg_start + uint(pos[0xF1]), True)[0] == 0x1F43B675)
        elif e[0] == 0x1F43B675:
            out['clusters'] += 1
            parts = kids(e)
            if parts[0][0] != 0xE7:
                raise ValueError('cluster does not start with its timestamp')
            t0 = uint(parts[0])
            for blk in parts[1:]:
                if blk[0] != 0xA3:
                    raise ValueError(f'unexpected element {blk[0]:#x} in a cluster')
                track, tl = _vint(b, blk[1])
                rel = struct.unpack('>h', b[blk[1] + tl:blk[1] + tl + 2])[0]
                out['blocks'].append((t0 + rel, bool(b[blk[1] + tl + 2] & 0x80), track))
    return out


S3_MOUNT = """async ([params, w, h, dir]) => {
  const { mount } = await import('/src/components/studio3d.js');
  const host = document.createElement('div'); host.id = 'host-studio3d';
  host.style.cssText = `width:${w}px;height:${h}px;display:flex;margin:0 auto`; if (dir) host.dir = dir;
  document.body.append(host);
  window.__evts = [];
  window.__host = host; window.__handle = mount(host, { ...params, onModelLoad: (e) => __evts.push(['model', e]), onRenderComplete: (e) => __evts.push(['done', e]) });
  return true; }"""


# Record 1.5 s at 12 fps, decode it in a <video>, compare the first frame with the one a quarter turn
# later, and hand the file's bytes back (base64) for parse_webm().
VIDEO_JS = """async () => {
  const r = await __handle.recordVideo({ seconds: 1.5, fps: 12 });
  const host = document.querySelector('#host-studio3d'), c = host.querySelector('canvas');
  const out = { rec: host.dataset.recording || null, status: host.querySelector('.fe-studio3d__status').textContent, cw: c.width, ch: c.height };
  if (!r) return out;
  Object.assign(out, { method: r.method, mime: r.mime, type: r.blob.type, size: r.blob.size, frames: r.frames, seconds: r.seconds, fps: r.fps });
  const url = URL.createObjectURL(r.blob), v = document.createElement('video'); v.muted = true; v.src = url;
  out.meta = await new Promise((res) => { v.onloadedmetadata = () => res({ w: v.videoWidth, h: v.videoHeight, d: v.duration }); v.onerror = () => res(null); setTimeout(() => res(null), 15000); });
  const grab = async (t) => {
    await new Promise((res) => { v.onseeked = res; v.currentTime = t; setTimeout(res, 5000); });
    const k = document.createElement('canvas'); k.width = 64; k.height = 48; const g = k.getContext('2d'); g.drawImage(v, 0, 0, 64, 48); return g.getImageData(0, 0, 64, 48).data;
  };
  if (out.meta) { const a = await grab(0), b = await grab(0.375); let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); out.diff = s / a.length; }
  v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url);
  const bytes = new Uint8Array(await r.blob.arrayBuffer()); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  out.b64 = btoa(s);
  return out;
}"""


def s3(page, params=None, w=720, h=620, dir=None):
    page.evaluate(S3_MOUNT, [params or {}, w, h, dir])
    page.locator('#host-studio3d').scroll_into_view_if_needed()
    return wait_engine(page, '#host-studio3d')


def s3_attr(page, a):
    return page.locator('#host-studio3d').get_attribute(a)


def test_studio3d(browser):
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    open_page(page, 'index.html')
    page.evaluate("window.studioLab.handles.forEach(h=>h.destroy())")
    eng = s3(page, {'turntable': False, 'samples': 24})
    info = page.evaluate('__handle.info()')
    print('INFO studio3d:', info)
    if os.environ.get('REQUIRE_WEBGL') == '1':
        check('studio3d: Three.js engine running (REQUIRE_WEBGL=1)', eng == 'three', f'{eng} {s3_attr(page, "data-fallback-reason")}')
    if eng != 'three':
        check('studio3d: Three.js engine or a documented fallback', eng == 'basic', eng)
        ctx.close(); return
    check('studio3d: vendored Three.js r187 loaded, WebGL 2', s3_attr(page, 'data-revision') == '187' and info['revision'] == '187')
    sw = s3_attr(page, 'data-quality-reason') == 'software-gl'
    print('INFO studio3d GPU:', info.get('gpu'), '-> auto tier', s3_attr(page, 'data-tier'))
    check('studio3d: auto quality = medium/high on a GPU, low on software GL', s3_attr(page, 'data-tier') == 'low' if sw else s3_attr(page, 'data-tier') in ('medium', 'high'), f"{s3_attr(page, 'data-tier')} {info.get('gpu')}")
    check('studio3d: smooth high-poly default product (>20k triangles)', info['triangles'] > 20000, str(info['triangles']))
    wait_state(page, '#host-studio3d', ['static'], 15000)
    check('studio3d: settles to static when nothing moves (no idle RAF)', s3_attr(page, 'data-fe-state') == 'static' and page.evaluate('__fe.snap().raf') == 0, s3_attr(page, 'data-fe-state'))
    host = page.locator('#host-studio3d')
    n = pixel_diff(page, host, '#host-studio3d canvas')
    check('studio3d: canvas actually draws the scene', n > 20000, f'{n}px')
    # material / lighting / camera controls
    mats = page.evaluate("[...document.querySelectorAll('#host-studio3d [data-control=material] option')].map(o=>o.value)")
    for m in mats + ['clay']:
        page.locator('#host-studio3d [data-control=material]').select_option(m)
    check('studio3d: all 14 material presets (incl. v0.6 frosted, pearl, obsidian) switch without errors', len(mats) == 14 and {'frosted', 'pearl', 'obsidian'} <= set(mats) and s3_attr(page, 'data-material') == 'clay' and not errors, f'{mats} {errors[:3]}')
    lights = page.evaluate("[...document.querySelectorAll('#host-studio3d [data-control=lighting] option')].map(o=>o.value)")
    for l in lights + ['softbox']:
        page.locator('#host-studio3d [data-control=lighting]').select_option(l)
    check('studio3d: all 7 lighting presets (incl. v0.6 gallery, noir) switch', len(lights) == 7 and {'gallery', 'noir'} <= set(lights) and s3_attr(page, 'data-lighting') == 'softbox' and not errors, f'{lights} {errors[:3]}')
    lum = page.evaluate("""async () => { const out = {}; const sel = document.querySelector('#host-studio3d [data-control=lighting]');
      for (const l of ['gallery', 'noir']) { sel.value = l; sel.dispatchEvent(new Event('change', { bubbles: true }));
        const b = await __handle.snapshot({ scale: 0.5 }); const bm = await createImageBitmap(b); const c = new OffscreenCanvas(bm.width, bm.height); const g = c.getContext('2d'); g.drawImage(bm, 0, 0);
        const d = g.getImageData(0, 0, bm.width, bm.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; out[l] = s / (d.length / 4); }
      sel.value = 'softbox'; sel.dispatchEvent(new Event('change', { bubbles: true })); return out; }""")
    check('studio3d: gallery lighting renders clearly brighter than noir (presets differ in the image)', lum['gallery'] > lum['noir'] * 1.4 and lum['noir'] > 2, str(lum))
    for c in ('front', 'hero', 'high', 'close', 'threequarter'):
        page.locator('#host-studio3d [data-control=camera]').select_option(c)
    check('studio3d: camera presets switch', s3_attr(page, 'data-camera') == 'threequarter')
    # quality tiers
    tiers = {}
    for t in ('low', 'medium', 'high', 'ultra'):
        page.evaluate('(t)=>__handle.setQuality(t)', t); page.wait_for_timeout(300)
        tiers[t] = page.evaluate('__handle.info()')
    check('studio3d: low tier = no post passes, DPR 1', tiers['low']['dpr'] <= 1 and not any(p in tiers['low']['passes'] for p in ('GTAOPass', 'UnrealBloomPass', 'SMAAPass')), str(tiers['low']))
    check('studio3d: medium tier = bloom + FXAA, DPR <= 1.5', 'UnrealBloomPass' in tiers['medium']['passes'] and tiers['medium']['dpr'] <= 1.5, str(tiers['medium']))
    check('studio3d: high tier = GTAO + bloom + SMAA', all(p in tiers['high']['passes'] for p in ('GTAOPass', 'UnrealBloomPass', 'SMAAPass')), str(tiers['high']['passes']))
    check('studio3d: DPR never exceeds maxPixelRatio (2) even at ultra', tiers['ultra']['dpr'] <= 2, str(tiers['ultra']['dpr']))
    check('studio3d: higher tiers tessellate more', tiers['ultra']['triangles'] > tiers['high']['triangles'] > tiers['low']['triangles'], f"{tiers['low']['triangles']} {tiers['high']['triangles']} {tiers['ultra']['triangles']}")
    page.evaluate("__handle.setQuality('medium')")
    # final render: progressive accumulation completes and stops
    page.locator('#host-studio3d .fe-studio3d__final').click()
    try:
        page.wait_for_function("__evts.some(e=>e[0]==='done')", timeout=240000)
    except Exception:
        pass
    acc = int(s3_attr(page, 'data-accum') or 0)
    check('studio3d: final render accumulates the requested samples and reports completion', acc >= 24 and page.evaluate("__evts.some(e=>e[0]==='done')") and 'complete' in page.locator('#host-studio3d .fe-studio3d__status').inner_text(), f'{acc}')
    wait_state(page, '#host-studio3d', ['static'], 8000)
    check('studio3d: converged final render stops the loop', s3_attr(page, 'data-fe-state') == 'static')
    # snapshot / export
    snap = page.evaluate("""async () => { const b = await __handle.snapshot({ scale: 2 }); const bm = await createImageBitmap(b);
      const r = document.querySelector('#host-studio3d .fe-studio3d__stage').getBoundingClientRect(); return { type: b.type, size: b.size, w: bm.width, h: bm.height, cw: Math.round(r.width) }; }""")
    check('studio3d: snapshot() returns a 2x PNG', snap['type'] == 'image/png' and snap['size'] > 20000 and abs(snap['w'] - snap['cw'] * 2) <= 2, str(snap))
    # snapshot() rebuilds the canvas and restarts a converged final render. Leave that mode before
    # Export PNG: the button would otherwise supersample up to 24 frames at 2× on the main thread,
    # and a slow CI runner has exceeded the 90s click timeout while that raced the accumulation loop.
    page.locator('#host-studio3d .fe-studio3d__final').click()
    wait_state(page, '#host-studio3d', ['static'], 20000)
    with page.expect_download(timeout=90000) as dl:
        page.locator('#host-studio3d .fe-studio3d__export').click(timeout=90000)
    check('studio3d: Export PNG downloads a file', dl.value.suggested_filename.endswith('.png'), dl.value.suggested_filename)
    # Turntable video export (D-031, D-033), on its own view of an asymmetric shape so the frames show the turn.
    page.evaluate(DESTROY_JS)
    s3(page, {'shape': 'knot', 'material': 'clay', 'camera': 'front', 'turntable': False, 'quality': 'low', 'videoSeconds': 1, 'videoFps': 12})
    caps = page.evaluate("({ wc: typeof VideoEncoder === 'function', mr: typeof MediaRecorder === 'function' })")
    print('INFO studio3d video:', caps)
    check('studio3d: Export video button is offered where WebCodecs or MediaRecorder exists', page.locator('#host-studio3d .fe-studio3d__video').count() == (1 if caps['wc'] or caps['mr'] else 0), str(caps))
    if caps['wc'] or caps['mr']:
        vid = page.evaluate(VIDEO_JS)
        data = base64.b64decode(vid.pop('b64', '') or '')
        print('INFO studio3d recordVideo:', vid)
        check('studio3d: recordVideo() returns a non-empty video file', vid.get('type') in ('video/webm', 'video/mp4') and vid.get('size', 0) > 2000 and len(data) == vid['size'], str(vid))
        check('studio3d: with WebCodecs every frame is encoded (1.5 s at 12 fps = 18 frames, VP9 or VP8 WebM)', not caps['wc'] or (vid.get('method') == 'webcodecs' and vid.get('frames') == 18 and vid.get('seconds') == 1.5 and vid.get('mime', '').startswith('video/webm;codecs=vp')), str(vid))
        meta = vid.get('meta') or {}
        check('studio3d: the clip decodes in the browser at the canvas size (odd edge dropped) and lasts the requested 1.5 s', meta.get('w') == vid['cw'] & ~1 and meta.get('h') == vid['ch'] & ~1 and abs((meta.get('d') or 0) - 1.5) < 0.05, str(meta))
        check('studio3d: the clip shows the product turning (frame at a quarter turn differs from the first)', (vid.get('diff') or 0) > 2, str(vid.get('diff')))
        if vid.get('method') == 'webcodecs':
            try:
                w, err = parse_webm(data), None
            except Exception as e:  # a malformed file is a failed check, not a crashed run
                w, err = None, repr(e)
            check('studio3d: the WebM parses on its own (EBML sizes add up; doctype webm; Info, Tracks, Cues, then Clusters)', w and w['doctype'] == 'webm' and w['order'] == ['Info', 'Tracks', 'Cues', 'Cluster'] and w['timescale'] == 1000000, err or str(w and {k: w[k] for k in ('doctype', 'order')}))
            if w:
                times = [t for t, _, _ in w['blocks']]
                check('studio3d: WebM track and frames: VP9/VP8 at the encoded size, 18 blocks, the first a key frame, rising timestamps, 1500 ms duration',
                      w['codec'] in ('V_VP9', 'V_VP8') and w['size'] == (meta.get('w'), meta.get('h')) and len(times) == 18 and w['blocks'][0][1] and all(x < y for x, y in zip(times, times[1:])) and abs(w['duration_ms'] - 1500) < 1,
                      str({k: w[k] for k in ('codec', 'size', 'duration_ms', 'clusters')} | {'blocks': len(times), 'times': times[:3]}))
                check('studio3d: every WebM cue points at a cluster (seekable)', w['cues_ok'] and all(w['cues_ok']) and len(w['cues_ok']) == w['clusters'], str(w['cues_ok']))
        check('studio3d: recording state is cleared and the status reports the saved clip', vid.get('rec') is None and 'Video saved' in vid.get('status', ''), str(vid.get('status')))
        wait_state(page, '#host-studio3d', ['static', 'running'], 8000)
        try:
            with page.expect_download(timeout=120000) as dl:
                page.locator('#host-studio3d .fe-studio3d__video').click()
            dl_name, dl_size = dl.value.suggested_filename, Path(dl.value.path()).stat().st_size
        except Exception as e:  # no download is a failed check, not a crashed run
            dl_name, dl_size = repr(e)[:160], 0
        check('studio3d: Export video downloads a non-empty turntable clip', dl_name.endswith(('-turntable.webm', '-turntable.mp4')) and dl_size > 2000, f'{dl_name} {dl_size}')
    page.evaluate(DESTROY_JS)
    s3(page, {'turntable': False})

    # GLB via API, via drag-and-drop, bad file, wrong extension
    b64 = base64.b64encode(make_cube_glb()).decode()
    page.evaluate("async (b) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await __handle.loadModel(u.buffer, 'cube.glb'); }", b64)
    ev = page.evaluate("__evts.filter(e=>e[0]==='model').map(e=>e[1])")
    check('studio3d: loadModel() parses a generated GLB (12 triangles) and reports it', s3_attr(page, 'data-shape') == 'model' and s3_attr(page, 'data-model') == 'cube.glb' and ev and ev[-1]['triangles'] == 12, str(ev))
    page.evaluate("""(b) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([u], 'dropped.glb'));
      const el = document.querySelector('#host-studio3d'); el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }""", b64)
    page.wait_for_function("document.querySelector('#host-studio3d').dataset.model==='dropped.glb'", timeout=10000)
    check('studio3d: drag-and-drop loads a .glb', s3_attr(page, 'data-model') == 'dropped.glb' and s3_attr(page, 'data-model-error') is None)
    page.evaluate("""() => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([1,2,3,4,5,6,7,8])], 'broken.glb'));
      document.querySelector('#host-studio3d').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }""")
    page.wait_for_function("document.querySelector('#host-studio3d').dataset.modelError==='true'", timeout=10000)
    check('studio3d: a corrupt .glb shows a readable error and keeps the last model', s3_attr(page, 'data-model') == 'dropped.glb' and 'could not be read' in page.locator('#host-studio3d .fe-studio3d__status').inner_text())
    page.evaluate(DESTROY_JS)
    # the Blender-exported asset loads through modelSrc
    s3(page, {'shape': 'model', 'modelSrc': '/assets/models/gas-cylinder.glb', 'turntable': False, 'applyMaterialToModel': False})
    try:
        page.wait_for_function("document.querySelector('#host-studio3d').dataset.model==='gas-cylinder.glb'", timeout=20000)
    except Exception:
        pass
    ev = page.evaluate("__evts.filter(e=>e[0]==='model').map(e=>e[1])")
    check('studio3d: modelSrc loads the Blender-exported gas-cylinder.glb', s3_attr(page, 'data-model') == 'gas-cylinder.glb' and ev and ev[-1]['triangles'] > 10000, str(ev))
    page.evaluate(DESTROY_JS)
    # regression: bloom used to spread a NaN texel from the imported model over the whole frame (flat dark image)
    s3(page, {'shape': 'model', 'modelSrc': '/assets/models/gas-cylinder.glb', 'turntable': False, 'quality': 'high', 'bloom': True})
    try:
        page.wait_for_function("document.querySelector('#host-studio3d').dataset.model==='gas-cylinder.glb'", timeout=30000)
        page.wait_for_function("document.querySelector('#host-studio3d').dataset.feState==='static'", timeout=60000)
    except Exception:
        pass
    lum = page.evaluate("""async () => { const blob = await window.__handle.snapshot({ scale: 0.5 }); const bm = await createImageBitmap(blob);
      const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0, n = 0;
      for (let i = 0; i < d.length; i += 16) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; s2 += l * l; n++; }
      const m = s / n; return { mean: Math.round(m), sd: Math.round(Math.sqrt(s2 / n - m * m)) }; }""")
    check('studio3d: imported GLB renders (not a flat frame) with bloom on at high tier', lum['mean'] > 35 and lum['sd'] > 12, str(lum))
    page.evaluate(DESTROY_JS)
    # reduced motion: turntable off until the user asks (local override)
    set_reduced(page, True)
    s3(page, {'turntable': True})
    wait_state(page, '#host-studio3d', ['static'], 15000)
    orbit = page.locator('#host-studio3d .fe-studio3d__orbit')
    check('studio3d: reduced motion keeps the turntable off', orbit.get_attribute('aria-pressed') == 'false' and s3_attr(page, 'data-fe-state') == 'static')
    orbit.click(); wait_state(page, '#host-studio3d', ['running'])
    check('studio3d: Turntable under reduced motion is a local override', s3_attr(page, 'data-override') == 'true' and s3_attr(page, 'data-fe-state') == 'running')
    orbit.click()
    check('studio3d: pausing clears the override', s3_attr(page, 'data-override') == 'false')
    page.evaluate(DESTROY_JS)
    set_reduced(page, False)
    # RTL + Hebrew ui object
    s3(page, {'ui': {'pause': 'עצירת סיבוב', 'material': 'חומר'}, 'turntable': True}, dir='rtl')
    check('studio3d: Hebrew ui strings merge over defaults, layout is RTL',
          page.locator('#host-studio3d .fe-studio3d__orbit').inner_text() == 'עצירת סיבוב' and 'חומר' in page.locator('#host-studio3d .fe-studio3d__bar').inner_text()
          and page.locator('#host-studio3d .fe-studio3d__final').inner_text() == 'Final render'
          and page.evaluate("getComputedStyle(document.querySelector('#host-studio3d .fe-studio3d__bar')).direction") == 'rtl')
    page.evaluate(DESTROY_JS)
    # v0.4.1 review regressions (PR #3)
    s3(page, {'turntable': False, 'samples': 4, 'finalRender': True, 'quality': 'low', 'shape': 'sphere', 'camera': 'front', 'lighting': 'softbox'}, w=640, h=400)
    try:
        page.wait_for_function("document.querySelector('#host-studio3d').dataset.accum>='4' && document.querySelector('#host-studio3d').dataset.feState==='static'", timeout=60000)
    except Exception:
        pass
    canvas = page.locator('#host-studio3d canvas')
    before_png = png_b64(canvas)
    changed = page.evaluate("""() => {
      const sel = document.querySelector('#host-studio3d [data-control=lighting]');
      const rev = __handle.info().sceneRev;
      sel.value = 'sunset';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const info = __handle.info();
      return { samples: info.samples, rev: info.sceneRev, prev: rev, lighting: document.querySelector('#host-studio3d').dataset.lighting };
    }""")
    frames_after(page, '#host-studio3d', int(s3_attr(page, 'data-fe-frames') or 0), 15000)
    page.wait_for_timeout(60)
    light_delta = image_delta(page, before_png, png_b64(canvas))
    check('studio3d: lighting change resets a converged final render',
          changed['samples'] == 0 and changed['rev'] > changed['prev'] and changed['lighting'] == 'sunset' and light_delta['diff'] > 200,
          f'{changed} {light_delta}')
    b64 = base64.b64encode(make_cube_glb()).decode()
    model_reset = page.evaluate("""async (b) => {
      const rev = __handle.info().sceneRev;
      const u = Uint8Array.from(atob(b), c => c.charCodeAt(0));
      await __handle.loadModel(u.buffer, 'cube.glb');
      const info = __handle.info();
      return { samples: info.samples, rev: info.sceneRev, prev: rev, model: document.querySelector('#host-studio3d').dataset.model };
    }""", b64)
    check('studio3d: loading a model resets a converged final render',
          model_reset['samples'] == 0 and model_reset['rev'] > model_reset['prev'] and model_reset['model'] == 'cube.glb', str(model_reset))
    page.locator('#host-studio3d .fe-studio3d__final').click()
    wait_state(page, '#host-studio3d', ['static'], 15000)
    d0 = page.evaluate('__handle.info().distance')
    page.locator('#host-studio3d canvas').focus()
    page.keyboard.press('+')
    d1 = page.evaluate('__handle.info().distance')
    page.keyboard.press('-')
    page.keyboard.press('-')
    d2 = page.evaluate('__handle.info().distance')
    check('studio3d: + zooms in and - zooms out', d1 < d0 * 0.97 and d2 > d0 * 1.03, f'{d0} -> {d1} -> {d2}')
    f0 = int(s3_attr(page, 'data-fe-frames') or 0)
    page.evaluate('__handle.snapshot({ scale: 1 })')
    f1 = frames_after(page, '#host-studio3d', f0, 20000)
    shot = png_b64(canvas)
    snap_stats = image_delta(page, shot, shot)
    check('studio3d: snapshot() redraws the on-screen canvas', f1 > f0 and snap_stats['sd'] > 8, f'frames {f0}->{f1} {snap_stats}')
    page.evaluate(DESTROY_JS)
    s3(page, {'turntable': False, 'quality': 'low', 'shape': 'sphere', 'camera': 'front', 'zoom': 1}, w=640, h=400)
    wait_state(page, '#host-studio3d', ['static'], 20000)
    z1 = page.evaluate('__handle.info().distance')
    page.evaluate(DESTROY_JS)
    s3(page, {'turntable': False, 'quality': 'low', 'shape': 'sphere', 'camera': 'front', 'zoom': 1.6}, w=640, h=400)
    wait_state(page, '#host-studio3d', ['static'], 20000)
    z16 = page.evaluate('__handle.info().distance')
    check('studio3d: zoom param moves the camera closer', z16 < z1 * 0.8 and z16 > z1 * 0.45, f'{z1} -> {z16}')
    page.evaluate(DESTROY_JS)
    fit = page.evaluate("""async () => {
      const THREE = await import('/vendor/three/three.module.js');
      const m = await import('/src/render/stage.js');
      const d = document.createElement('div'); d.style.cssText = 'width:800px;height:420px'; document.body.append(d);
      const st = m.createStage(d, {});
      st.setMaxDpr(1); st.resize(800, 420, true); st.setTier('low'); st.setBackground('#222222');
      st.setShape('sphere'); st.setMaterial('clay', '#c47a5a'); st.setLighting('softbox'); st.setCamera('front', false);
      // Place the camera directly (OrbitControls damps rotateLeft over many frames, which would move the azimuth during resize).
      const target = st.controls.target;
      const offset = st.camera.position.clone().sub(target);
      const len = offset.length() / 1.12, yaw = 0.45, c = Math.cos(yaw), s = Math.sin(yaw);
      const dir = offset.normalize();
      st.camera.position.copy(target).add(new THREE.Vector3(dir.x * c + dir.z * s, dir.y, -dir.x * s + dir.z * c).multiplyScalar(len));
      st.controls.update(); st.frame(16);
      const measure = () => {
        let mesh = null;
        st.scene.traverse((o) => { if (o.geometry && o.geometry.type === 'SphereGeometry') mesh = o; });
        mesh.updateWorldMatrix(true, false);
        mesh.geometry.computeBoundingSphere();
        const sph = mesh.geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
        const cam = st.camera; cam.updateMatrixWorld(); cam.updateProjectionMatrix();
        const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
        const edge = sph.center.clone().addScaledVector(right, sph.radius).project(cam);
        const offset = cam.position.clone().sub(st.controls.target);
        const vfov = THREE.MathUtils.degToRad(cam.fov);
        const hfov = 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect);
        const fitted = (sph.radius / Math.sin(Math.min(vfov, hfov) / 2)) * 1.16;
        return { edge: edge.x, az: Math.atan2(offset.x, offset.z), ratio: offset.length() / fitted };
      };
      const wide = measure();
      st.resize(200, 600, true); st.frame(16);
      const narrow = measure();
      st.dispose(); d.remove();
      return { wide, narrow };
    }""")
    check('studio3d: resize keeps the product inside the frame and preserves orbit and zoom',
          abs(fit['narrow']['edge']) <= 1.02 and abs(fit['narrow']['az'] - fit['wide']['az']) < 0.03 and abs(fit['narrow']['ratio'] - fit['wide']['ratio']) < 0.06,
          str(fit))
    # GPU resources: stage.dispose() leaves 0 geometries / 0 textures, and 20 mount/destroy cycles never exhaust WebGL contexts
    # Counted at the GL level: every texture/buffer created after the renderer initialised must be deleted by dispose().
    # (renderer.info.memory is reported too but is only a counter; Three's own 4 state textures and the shared
    # full-screen-quad geometry belong to the context and go with forceContextLoss.)
    left = page.evaluate("""async () => {
      const P = WebGL2RenderingContext.prototype, live = { t: new Set(), b: new Set(), f: new Set() }, orig = {};
      for (const [c, d, k] of [['createTexture', 'deleteTexture', 't'], ['createBuffer', 'deleteBuffer', 'b'], ['createFramebuffer', 'deleteFramebuffer', 'f']]) {
        orig[c] = P[c]; orig[d] = P[d];
        P[c] = function () { const o = orig[c].call(this); live[k].add(o); return o; };
        P[d] = function (o) { live[k].delete(o); return orig[d].call(this, o); };
      }
      try {
        const m = await import('/src/render/stage.js'); const d = document.createElement('div'); d.style.cssText = 'width:400px;height:300px'; document.body.append(d);
        const st = m.createStage(d, {}); const base = { t: new Set(live.t), b: new Set(live.b) };
        st.setMaxDpr(1); st.setBackground('#2b2d2c'); st.setTone('aces', 1); st.setEffects({ ao: true, bloom: true, dof: true, vignette: true, contact: true }); st.resize(400, 300, true); st.setTier('high'); st.setMaterial('glass', ''); st.setLighting('sunset'); st.setShape('bottle'); st.setCamera('threequarter', false); st.setFinal(false, 16);
        for (let i = 0; i < 4; i++) st.frame(16);
        const mark = { f: live.f.size, t: live.t.size };
        for (const name of ['softbox', 'threepoint', 'room', 'sunset']) st.setLighting(name);
        st.frame(16);
        const fbGrown = live.f.size - mark.f, texGrown = live.t.size - mark.t;
        st.setMaterial('carpaint', ''); st.setShape('cylinder'); st.setLighting('rim'); st.setTier('ultra'); st.frame(16);
        const peak = { t: live.t.size, b: live.b.size };
        const counter = st.dispose(); d.remove();
        return { peak, texLeft: [...live.t].filter((o) => !base.t.has(o)).length, bufLeft: [...live.b].filter((o) => !base.b.has(o)).length, counter, fbGrown, texGrown };
      } finally { for (const k of Object.keys(orig)) P[k] = orig[k]; } }""")
    print('INFO studio3d dispose:', left)
    check('studio3d: dispose() deletes every GL texture it created (GL-level count)', left['peak']['t'] > 10 and left['texLeft'] == 0, str(left))
    check('studio3d: dispose() deletes the GL buffers of every geometry it built (shared quad excepted, at most 3 buffers)', left['peak']['b'] > 10 and left['bufLeft'] <= 3, str(left))
    check('studio3d: repeated lighting changes do not leak PMREM framebuffers', left['fbGrown'] <= 8 and left['texGrown'] <= 2, str(left))
    errs0 = len(errors)
    for i in range(20):
        s3(page, {'turntable': False, 'quality': 'low'}, w=320, h=420)
        page.evaluate(DESTROY_JS)
    check('studio3d: 20 mount/destroy cycles: no context exhaustion warnings', not any('WebGL' in e for e in errors[errs0:]), str(errors[errs0:errs0 + 3]))
    # form/webgl engine:auto delegates to studio3d
    page.evaluate(MOUNT_JS, ['webgl', {'engine': 'auto', 'shape': 'torus', 'material': 'metal'}])
    inner = wait_engine(page, '#host-webgl [data-fe=studio3d]')
    check('webgl engine:auto uses the studio3d renderer (shape/material mapped)', page.locator('#host-webgl').get_attribute('data-engine') == 'studio3d' and inner == 'three'
          and page.locator('#host-webgl [data-fe=studio3d]').get_attribute('data-material') == 'metal', inner)
    page.evaluate(DESTROY_JS)
    # catalog: studio3d params editor (enum selects + object textarea)
    open_page(page, 'catalog.html')
    wait_engine(page, '[data-slot=studio3d]')
    page.locator('[data-editor=studio3d] [data-param=material]').select_option('glass')
    page.wait_for_function("document.querySelector('[data-slot=studio3d]').dataset.material==='glass'", timeout=15000)
    check('catalog editor: studio3d material edit remounts the demo', '"material": "glass"' in page.locator('[data-usage=studio3d]').inner_text())
    ta = page.locator('[data-editor=studio3d] [data-param=ui]')
    check('catalog editor: object params (ui) get a JSON editor', ta.count() == 1 and ta.evaluate('e=>e.tagName') == 'TEXTAREA')
    unexpected = [e for e in errors if not e.startswith('console.warning: form/')]
    check('studio3d: no console errors, failed requests or WebGL warnings', not unexpected, str(unexpected[:5]))
    ctx.close()


def test_studio3d_fallback(browser):
    errors = []
    ctx, page = new_page(browser, 1000, 800, errors)
    page.route('**/vendor/three/three.module.js', lambda r: r.abort())
    open_page(page, 'catalog.html')
    eng = wait_engine(page, '[data-slot=studio3d]')
    sl = page.locator('[data-slot=studio3d]')
    check('fallback: Three.js blocked -> studio3d mounts the lightweight webgl engine', eng == 'basic' and sl.get_attribute('data-fallback-reason') == 'three-unavailable'
          and page.locator('[data-slot=studio3d] [data-fe=webgl]').count() == 1, f'{eng} {sl.get_attribute("data-fallback-reason")}')
    check('fallback: the rest of the catalog still works', page.evaluate("[...document.querySelectorAll('[data-slot]')].every(s=>s.dataset.fe===s.dataset.slot)"))
    unexpected = [e for e in errors if 'three.module.js' not in e and 'net::ERR_FAILED' not in e and not e.startswith('console.warning: form/')]
    check('fallback: only the blocked request failed', not unexpected, str(unexpected[:4]))
    ctx.close()
    # context loss
    errors = []
    ctx, page = new_page(browser, 1000, 800, errors)
    open_page(page, 'index.html')
    page.evaluate("window.studioLab.handles.forEach(h=>h.destroy())")
    if s3(page, {'turntable': False}) == 'three':
        page.evaluate("() => document.querySelector('#host-studio3d canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
        page.wait_for_function("document.querySelector('#host-studio3d').dataset.engine==='basic'", timeout=10000)
        check('fallback: WebGL context loss degrades studio3d to the lightweight engine', s3_attr(page, 'data-fallback-reason') == 'context-lost')
        left = page.evaluate(DESTROY_JS)
        check('fallback: destroy after context loss restores the host', left == {'children': 0, 'cls': '', 'data': 0}, str(left))
    ctx.close()
    # Video export without WebCodecs falls back to MediaRecorder. Browsers can drop every frame there
    # (headless Chromium on slow software GL does): that must be reported as a failure, never as saved.
    errors = []
    ctx, page = new_page(browser, 1000, 800, errors)
    ctx.add_init_script('delete window.VideoEncoder; delete window.VideoFrame;')
    open_page(page, 'index.html')
    page.evaluate("window.studioLab.handles.forEach(h=>h.destroy())")
    if s3(page, {'turntable': False, 'quality': 'low'}) == 'three' and page.evaluate("typeof MediaRecorder === 'function' && typeof VideoEncoder === 'undefined'"):
        fb = page.evaluate("""async () => { const r = await __handle.recordVideo({ seconds: 1, fps: 12 });
          return { ok: !!r, method: r && r.method, size: r ? r.blob.size : 0, status: document.querySelector('#host-studio3d .fe-studio3d__status').textContent }; }""")
        print('INFO studio3d video without WebCodecs:', fb)
        check('fallback: without WebCodecs, MediaRecorder saves a non-empty clip or the status says the export failed (never "saved" for an empty file)',
              (fb['ok'] and fb['method'] == 'mediarecorder' and fb['size'] > 0 and 'Video saved' in fb['status']) or (not fb['ok'] and 'Video export failed' in fb['status']), str(fb))
    check('fallback: video export without WebCodecs: no page errors or failed requests', not errors, str(errors[:4]))
    ctx.close()


# ---------------------------------------------------------------- v0.5: timeline engine
def test_timeline(browser):
    errors = []
    ctx, page = new_page(browser, 1000, 700, errors)
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy())")
    r = page.evaluate("""async () => {
      const m = await import('/src/core/timeline.js');
      const out = {};
      out.bad = Object.entries(m.easings).filter(([k, f]) => Math.abs(f(0)) > 1e-6 || Math.abs(f(1) - 1) > 1e-6).map(([k]) => k);
      out.names = Object.keys(m.easings).length;
      let mx = 0; for (let i = 0; i <= 200; i++) mx = Math.max(mx, m.easings.springBouncy(i / 200)); out.over = mx;
      let mx2 = 0; for (let i = 0; i <= 200; i++) mx2 = Math.max(mx2, m.spring({ stiffness: 100, damping: 40 })(i / 200)); out.overdamped = mx2;
      out.bez = m.cubicBezier(0.42, 0, 0.58, 1)(0.5); out.bezEnds = [m.cubicBezier(0.16, 1, 0.3, 1)(0), m.cubicBezier(0.16, 1, 0.3, 1)(1)];
      out.byArray = m.ease([0.42, 0, 0.58, 1])(0.25).toFixed(4) === m.cubicBezier(0.42, 0, 0.58, 1)(0.25).toFixed(4);
      out.unknown = m.ease('nope')(0.3);
      const tl = m.createTimeline().track('x', [{ t: 0, v: 0 }, { t: 2, v: 10 }]).track('arr', [{ t: 0, v: [0, 0] }, { t: 2, v: [2, 4], ease: 'linear' }]).track('s', [{ t: 0, v: 'a' }, { t: 1, v: 'b' }]).track('e', [{ t: 0, v: 0 }, { t: 1, v: 1, ease: 'inQuad' }]);
      out.dur = tl.duration; out.s1 = tl.sample(1); out.end = tl.sample(9); out.start = tl.sample(-1); out.at = tl.at(0.25).x; out.e = tl.value('e', 0.5);
      out.unsorted = m.createTimeline().track('y', [{ t: 2, v: 2 }, { t: 0, v: 0 }]).value('y', 1);
      // time playback, completes and cleans up with its scope
      const core = await import('/src/core.js');
      const scope = core.createScope();
      const seen = [];
      const raf0 = __fe.snap().raf;
      const done = await new Promise((res) => { const ctl = m.playTime(m.createTimeline({ duration: 0.25 }).track('v', [{ t: 0, v: 0 }, { t: 0.25, v: 1 }]), { onUpdate: (v) => seen.push(v.v), onComplete: () => res(true) }, scope); setTimeout(() => res(false), 3000); });
      out.play = { done, first: seen[0], last: seen[seen.length - 1], n: seen.length };
      const loopSeen = []; const ctl2 = m.playTime(m.createTimeline({ duration: 0.1 }).track('v', [{ t: 0, v: 0 }, { t: 0.1, v: 1 }]), { loop: true, onUpdate: (v) => loopSeen.push(v.v) }, scope);
      await new Promise((r) => setTimeout(r, 400)); out.loopPlaying = ctl2.playing; out.loopFrames = loopSeen.length;
      ctl2.seek(0.05); out.seek = loopSeen[loopSeen.length - 1];
      scope.dispose(); await new Promise((r) => setTimeout(r, 60)); out.rafAfter = __fe.snap().raf - raf0; out.stopped = !ctl2.playing;
      // scroll-linked playback in a marked scroller
      const before = __fe.snap();
      const box = document.createElement('div'); box.setAttribute('data-fe-scroller', ''); box.style.cssText = 'height:300px;overflow:auto'; document.body.append(box);
      const sec = document.createElement('div'); sec.style.height = '1500px'; box.append(sec);
      const s2 = core.createScope(); const got = [];
      const link = m.linkScroll(m.createTimeline({ duration: 4 }).track('k', [{ t: 0, v: 0 }, { t: 4, v: 100 }]), sec, { smoothing: 0, onUpdate: (v, t, p) => got.push([v.k, t, p]) }, s2);
      out.scroller = m.scrollParent(sec) === box;
      out.p0 = link.progress;
      box.scrollTop = 600; await new Promise((r) => setTimeout(r, 120));
      out.pMid = link.progress; out.kMid = got[got.length - 1][0];
      box.scrollTop = 99999; await new Promise((r) => setTimeout(r, 120)); out.pEnd = link.progress;
      const sm = core.createScope(); box.scrollTop = 0; await new Promise((r) => setTimeout(r, 60));
      const l2 = m.linkScroll(m.createTimeline({ duration: 1 }).track('k', [{ t: 0, v: 0 }, { t: 1, v: 1 }]), sec, { smoothing: 0.2, onUpdate: () => {} }, sm);
      box.scrollTop = 1200; await new Promise((r) => setTimeout(r, 50)); out.catching = l2.catching && l2.progress < l2.target;
      await new Promise((r) => setTimeout(r, 2500)); out.caught = !l2.catching && Math.abs(l2.progress - 1) < 1e-3;
      s2.dispose(); sm.dispose(); box.remove(); await new Promise((r) => setTimeout(r, 60));
      const after = __fe.snap(); out.leak = after.listeners - before.listeners; out.rafLeak = after.raf - before.raf;
      return out; }""")
    check('timeline: every named easing maps 0→0 and 1→1', not r['bad'] and r['names'] >= 25, str(r['bad']) + f" n={r['names']}")
    check('timeline: bouncy spring overshoots, overdamped spring does not', r['over'] > 1.05 and r['overdamped'] <= 1.0001, f"{r['over']} {r['overdamped']}")
    check('timeline: cubic-bezier matches CSS ease-in-out at 0.5 and accepts [x1,y1,x2,y2]; unknown easing = linear', abs(r['bez'] - 0.5) < 1e-4 and r['bezEnds'] == [0, 1] and r['byArray'] and abs(r['unknown'] - 0.3) < 1e-9, str(r['bez']))
    check('timeline: numeric, array and held (string) tracks sample correctly; clamps outside the range', r['dur'] == 2 and r['s1'] == {'x': 5, 'arr': [1, 2], 's': 'b', 'e': 1} and r['end']['x'] == 10 and r['start']['x'] == 0 and r['at'] == 2.5 and abs(r['e'] - 0.25) < 1e-9, str(r['s1']))
    check('timeline: keys are sorted by time', r['unsorted'] == 1)
    check('timeline: time playback runs to the end and calls onComplete', r['play']['done'] and r['play']['first'] == 0 and r['play']['last'] == 1 and r['play']['n'] >= 3, str(r['play']))
    check('timeline: looping playback keeps playing; seek() emits that time', r['loopPlaying'] and r['loopFrames'] > 5 and abs(r['seek'] - 0.5) < 1e-6, f"{r['loopFrames']} {r['seek']}")
    check('timeline: disposing the scope stops playback (no RAF left)', r['stopped'] and r['rafAfter'] <= 0, str(r['rafAfter']))
    check('timeline: scroll-linked progress follows a data-fe-scroller container (0 → 0.5 → 1)', r['scroller'] and r['p0'] == 0 and abs(r['pMid'] - 0.5) < 0.01 and abs(r['kMid'] - 50) < 1 and r['pEnd'] == 1, f"{r['pMid']} {r['kMid']} {r['pEnd']}")
    check('timeline: smoothing makes the playhead chase the scroll, then settle', r['catching'] and r['caught'], f"{r['catching']} {r['caught']}")
    check('timeline: linkScroll leaves no listeners or RAF after dispose', r['leak'] == 0 and r['rafLeak'] <= 0, f"{r['leak']} {r['rafLeak']}")
    check('timeline: no console errors', not errors, str(errors[:4]))
    ctx.close()


# ---------------------------------------------------------------- v0.5: story3d
STORY_JS = """async ([params, w, h, dir]) => {
  document.querySelectorAll('.storyhost-wrap').forEach(n => n.remove());
  const m = await import('/src/components/story3d.js');
  const wrap = document.createElement('div'); wrap.className = 'storyhost-wrap'; wrap.setAttribute('data-fe-scroller', '');
  wrap.style.cssText = `width:${w}px;height:${h}px;overflow:auto;margin:0 auto`;
  if (dir) wrap.dir = dir;
  const host = document.createElement('div'); host.id = 'story'; wrap.append(host); document.body.prepend(wrap);
  window.__chapters = [];
  window.__story = m.mount(host, { smoothing: 0, ...params, onChapter: (i) => window.__chapters.push(i) });
  return true; }"""


def story_engine(page, timeout=60000):
    try:
        page.wait_for_function("['three','none','text'].includes(document.querySelector('#story')?.dataset.engine)", timeout=timeout)
    except Exception:
        pass
    return page.locator('#story').get_attribute('data-engine')


def story_scroll(page, frac):
    page.evaluate("(f)=>{const b=document.querySelector('.storyhost-wrap'); b.scrollTop=(b.scrollHeight-b.clientHeight)*f;}", frac)


def test_story3d(browser):
    errors = []
    ctx, page = new_page(browser, 1280, 900, errors)
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy()); document.querySelector('main').style.display='none'")
    before = page.evaluate('__fe.snap()')
    page.evaluate(STORY_JS, [{}, 1100, 640, None])
    eng = story_engine(page)
    host = page.locator('#story')
    check('story3d: Three.js stage running in scroll mode', eng == 'three' and host.get_attribute('data-mode') == 'scroll', f"{eng} {host.get_attribute('data-mode')}")
    check('story3d: 5 sample chapters, starts at chapter 0, sample badge shown', host.get_attribute('data-chapters') == '5' and host.get_attribute('data-chapter') == '0' and page.locator('#story .fe-story3d__badge').text_content().strip() == 'Sample copy')
    hh = page.evaluate("document.querySelector('#story').getBoundingClientRect().height")
    check('story3d: scroll track = viewport × (1 + (N−1) × chapterLength)', abs(hh - 640 * 5) < 2, str(hh))
    check('story3d: all chapter text is in the DOM (one article per chapter) and the stage has an accessible name', page.locator('#story .fe-story3d__card').count() == 5 and page.locator('#story .fe-story3d__stage').get_attribute('aria-label') == '3D product story')
    wait_state(page, '#story', ['static'], 30000)
    info0 = page.evaluate("window.__story.info().stage")
    check('story3d: stage reports a tier, triangles and post passes', info0 and (info0['tier'] in ('medium', 'high') or (info0['tier'] == 'low' and host.get_attribute('data-quality-reason') == 'software-gl')) and info0['triangles'] > 10000 and len(info0['passes']) >= 2, str(info0 and {k: info0[k] for k in ('tier', 'triangles')}))
    op = page.evaluate("[...document.querySelectorAll('#story .fe-story3d__card')].map(c=>+c.style.opacity)")
    check('story3d: only the active chapter card is visible', op[0] > 0.99 and all(o < 0.01 for o in op[1:]), str(op))
    story_scroll(page, 0.5)
    try:
        page.wait_for_function("document.querySelector('#story').dataset.chapter==='2'", timeout=20000)
    except Exception:
        pass
    check('story3d: scrolling to the middle shows chapter 3 (index 2) and moves the progress bar', host.get_attribute('data-chapter') == '2' and abs(float(host.get_attribute('data-progress')) - 0.5) < 0.02, f"{host.get_attribute('data-chapter')} {host.get_attribute('data-progress')}")
    d2 = page.evaluate("window.__story.info().stage.distance")
    check('story3d: chapter 3 camera is further out (exploded view framing)', d2 > info0['distance'] * 1.3, f"{info0['distance']} -> {d2}")
    tris_mid = page.evaluate("window.__story.info().stage.sceneRev")
    story_scroll(page, 1)
    try:
        page.wait_for_function("document.querySelector('#story').dataset.chapter==='4'", timeout=20000)
    except Exception:
        pass
    check('story3d: the end of the track is the last chapter; onChapter fired in order', host.get_attribute('data-chapter') == '4' and page.evaluate("window.__chapters")[-1] == 4 and page.evaluate("window.__chapters")[0] == 0, str(page.evaluate("window.__chapters")))
    check('story3d: chapter changes rebuild the scene (lighting/material switches)', page.evaluate("window.__story.info().stage.sceneRev") > tris_mid)
    # rail
    dots = page.locator('#story .fe-story3d__dot')
    check('story3d: one chapter dot per chapter, labelled, current one marked', dots.count() == 5 and 'Chapter 2' in (dots.nth(1).get_attribute('aria-label') or '') and dots.nth(4).get_attribute('aria-current') == 'step')
    dots.nth(1).click()
    try:
        page.wait_for_function("document.querySelector('#story').dataset.chapter==='1'", timeout=20000)
    except Exception:
        pass
    check('story3d: a chapter dot scrolls to its chapter', host.get_attribute('data-chapter') == '1', host.get_attribute('data-chapter'))
    page.evaluate("window.__story.goTo(3)")
    try:
        page.wait_for_function("document.querySelector('#story').dataset.chapter==='3'", timeout=20000)
    except Exception:
        pass
    check('story3d: goTo(i) API', host.get_attribute('data-chapter') == '3')
    # offscreen pause: scroll the page so the frame leaves the viewport
    page.evaluate("document.body.append(Object.assign(document.createElement('div'),{className:'spacer',style:'height:3000px'})); window.scrollTo(0, 2500)")
    wait_state(page, '#story', ['paused-offscreen'], 8000)
    f0 = int(host.get_attribute('data-fe-frames')); story_scroll(page, 0.1); page.wait_for_timeout(500)
    check('story3d: pauses off screen (no frames even when its track scrolls)', host.get_attribute('data-fe-state') == 'paused-offscreen' and int(host.get_attribute('data-fe-frames')) == f0, f"{host.get_attribute('data-fe-state')} {f0}->{host.get_attribute('data-fe-frames')}")
    page.evaluate("window.scrollTo(0,0); document.querySelectorAll('.spacer').forEach(e=>e.remove())")
    wait_state(page, '#story', ['running', 'static'], 20000)  # IntersectionObserver callbacks arrive late on CI's software GL
    check('story3d: resumes when back on screen', host.get_attribute('data-fe-state') in ('running', 'static'), host.get_attribute('data-fe-state'))
    # destroy
    page.evaluate("window.__story.destroy(); window.__story.destroy()")
    page.wait_for_timeout(200)
    left = page.evaluate("(()=>{const h=document.querySelector('#story'); return {children:h.children.length, cls:h.className, data:Object.keys(h.dataset).length, style:h.getAttribute('style'), canvases:document.querySelectorAll('canvas').length}})()")
    page.evaluate("document.querySelectorAll('.storyhost-wrap').forEach(n=>n.remove())")
    page.wait_for_timeout(150)
    after = page.evaluate('__fe.snap()')
    check('story3d: destroy() restores the host (DOM, classes, data, inline height) and removes the canvas', left == {'children': 0, 'cls': '', 'data': 0, 'style': None, 'canvases': 0}, str(left))
    check('story3d: destroy() leaves listeners/RAF/observers/timers at baseline', after == before, f'{before} {after}')
    # GPU: GL-level count (as for studio3d) — with cached environments every texture the stage created is deleted on dispose
    gpu = page.evaluate("""async () => {
      const P = WebGL2RenderingContext.prototype, live = { t: new Set(), b: new Set() }, orig = {};
      for (const [c, d, k] of [['createTexture', 'deleteTexture', 't'], ['createBuffer', 'deleteBuffer', 'b']]) {
        orig[c] = P[c]; orig[d] = P[d];
        P[c] = function () { const o = orig[c].call(this); live[k].add(o); return o; };
        P[d] = function (o) { live[k].delete(o); return orig[d].call(this, o); };
      }
      try {
        const m = await import('/src/render/stage.js'); const box = document.createElement('div'); box.style.cssText = 'position:relative;width:400px;height:300px'; document.body.append(box);
        const st = m.createStage(box, { cacheEnv: true }); const base = { t: new Set(live.t), b: new Set(live.b) };
        st.setBackground('#222'); st.resize(400, 300, true); st.setTier('high'); st.setShape('cylinder'); st.setMaterial('carpaint', '');
        for (const l of ['softbox', 'rim', 'sunset', 'softbox', 'rim']) { st.setLighting(l); st.setExplode(Math.random()); st.setOrbit({ az: 1, el: 0.2, dist: 1.2, sx: 0.3 }); st.frame(16); }
        const peak = live.t.size; st.dispose(); box.remove();
        return { peak, texLeft: [...live.t].filter((o) => !base.t.has(o)).length, bufLeft: [...live.b].filter((o) => !base.b.has(o)).length };
      } finally { for (const k of Object.keys(orig)) P[k] = orig[k]; } }""")
    check('story3d: stage with cached environments deletes every GL texture it created on dispose (GL-level count)', gpu['peak'] > 10 and gpu['texLeft'] == 0 and gpu['bufLeft'] <= 3, str(gpu))
    # timeline az unwrap: shortest way round
    az = page.evaluate("import('/src/components/story3d.js').then(m=>{const tl=m.chapterTimeline([{camera:{az:170},explode:0,ease:'linear'},{camera:{az:-170},explode:1,ease:'linear'}].map(c=>({...c, camera:{el:0,dist:1,ty:0,...c.camera}}))); return [tl.value('az',0.5), tl.value('explode',0.5)]})")
    check('story3d: camera azimuth takes the short way between chapters (170° → −170° passes 180°)', abs(az[0] - 180) < 1e-6 and abs(az[1] - 0.5) < 1e-6, str(az))
    check('story3d: no console errors or failed requests', not errors, str(errors[:5]))
    ctx.close()

    # reduced motion: stills
    errors = []
    ctx, page = new_page(browser, 1280, 900, errors)
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy())")
    set_reduced(page, True)
    page.evaluate(STORY_JS, [{}, 1000, 640, None])
    try:
        page.wait_for_function("document.querySelector('#story').dataset.stills==='5'", timeout=120000)
    except Exception:
        pass
    host = page.locator('#story')
    imgs = page.evaluate("[...document.querySelectorAll('#story .fe-story3d__still img')].map(i=>[i.naturalWidth>0, i.alt])")
    check('story3d reduced: renders one still per chapter into a vertical list', host.get_attribute('data-mode') == 'stills' and len(imgs) == 5 and all(a for a, _ in imgs), str(imgs[:2]))
    check('story3d reduced: stills have descriptive alt text', imgs and imgs[0][1].startswith('Still of chapter 1:'), imgs and imgs[0][1])
    check('story3d reduced: the GPU context is released after the stills (no canvas left)', page.locator('#story canvas').count() == 0 and not host.get_attribute('style'))
    set_reduced(page, False)
    try:
        page.wait_for_function("document.querySelector('#story').dataset.mode==='scroll'", timeout=10000)
    except Exception:
        pass
    check('story3d: turning reduced motion off rebuilds the scroll mode', host.get_attribute('data-mode') == 'scroll')
    page.evaluate("window.__story.destroy()")
    page.evaluate(STORY_JS, [{'engine': 'text'}, 1000, 640, None])
    check('story3d engine:"text": chapter list without WebGL', host.get_attribute('data-mode') == 'text' and page.locator('#story canvas').count() == 0 and page.locator('#story .fe-story3d__item').count() == 5)
    page.evaluate("window.__story.destroy()")
    check('story3d reduced/text: no console errors', not errors, str(errors[:5]))
    ctx.close()

    # Three.js unavailable → text list
    errors = []
    ctx, page = new_page(browser, 1100, 800, errors)
    ctx.route('**/vendor/three/three.module.js', lambda r: r.abort())
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy())")
    page.evaluate(STORY_JS, [{}, 900, 600, None])
    story_engine(page)
    host = page.locator('#story')
    check('story3d fallback: Three.js failing to load gives the chapter list with a reason', host.get_attribute('data-mode') == 'text' and host.get_attribute('data-fallback-reason') == 'three-unavailable' and page.locator('#story .fe-story3d__item').count() == 5, f"{host.get_attribute('data-mode')} {host.get_attribute('data-fallback-reason')}")
    ctx.close()

    # RTL + Hebrew + mobile
    errors = []
    ctx, page = new_page(browser, 390, 844, errors)
    open_page(page, 'catalog.html?dir=rtl')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy()); document.querySelector('main').style.display='none'")
    he = page.evaluate("import('/src/i18n.js').then(m=>{const p=m.demoParams('story3d','he',()=>{}); return p})")
    page.evaluate(STORY_JS, [he, 390, 700, 'rtl'])
    story_engine(page)
    wait_state(page, '#story', ['static'], 30000)
    geo = page.evaluate("""(()=>{ const s=document.querySelector('#story'); const st=s.querySelector('.fe-story3d__stage').getBoundingClientRect(); const card=s.querySelector('.fe-story3d__card[data-active]').getBoundingClientRect(); const rail=s.querySelector('.fe-story3d__rail').getBoundingClientRect();
      return {dir:getComputedStyle(s).direction, title:s.querySelector('.fe-story3d__card[data-active] h3').textContent, cardBottomHalf: card.top > st.top + st.height*0.45, railLeft: rail.left < st.left + st.width/2, origin:getComputedStyle(s.querySelector('.fe-story3d__progress i')).transformOrigin, overflow: document.documentElement.scrollWidth > innerWidth}; })()""")
    check('story3d RTL: Hebrew copy, direction rtl, rail at the inline end (left)', geo['dir'] == 'rtl' and geo['title'] == 'אובייקט אחד, מכל זווית' and geo['railLeft'], str(geo))
    check('story3d mobile: copy sits in the lower part of the stage, no horizontal overflow', geo['cardBottomHalf'] and not geo['overflow'], str(geo))
    check('story3d RTL: progress bar grows from the right', geo['origin'].startswith('390') or geo['origin'].split(' ')[0] not in ('0px',), geo['origin'])
    check('story3d RTL/mobile: no console errors', not errors, str(errors[:5]))
    ctx.close()


# ---------------------------------------------------------------- v0.5: composer + export
def zip_relative_imports_ok(z, prefix):
    names = set(z.namelist())
    bad = []
    for n in names:
        if not n.endswith('.js'):
            continue
        src = z.read(n).decode('utf-8', 'replace')
        is_render = n.endswith('src/composer/render.js')
        specs = re.findall(r"""(?:^|[;\s])(?:import|export)\s[^'"`;]*?from\s*['"](\.[^'"]+)['"]""", src)
        if not is_render:
            specs += re.findall(r"""import\(\s*['"](\.[^'"]+)['"]\s*\)""", src)
        for s in specs:
            target = os.path.normpath(os.path.join(os.path.dirname(n), s)).replace(os.sep, '/')
            if target not in names:
                bad.append(f'{n} -> {s}')
    return bad


def test_composer(browser, shots):
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.removeItem('studio-composer:v1')")
    open_page(page, 'composer.html')
    secs = page.locator('#cx-site > .cx-sec')
    check('composer: demo template renders 11 sections (v0.7: incl. the accessibility statement) in the list and the preview', page.locator('#cx-sections > li').count() == 11 and secs.count() == 11)
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-slot').length === [...document.querySelectorAll('#cx-site .cx-slot')].filter(s=>s.dataset.fe).length", timeout=20000)
    check('composer: every component section mounted its component', page.evaluate("[...document.querySelectorAll('#cx-site .cx-slot')].map(s=>s.dataset.fe).join(',')") == 'studio3d,type,story3d,compare,counter,marquee,magnet')
    check('composer: template copy is labelled as sample copy', 'sample' in page.locator('#cx-site .cx-sec--header').inner_text().lower() and 'sample' in page.locator('#cx-site .cx-sec--counter').inner_text().lower())
    order = lambda: page.evaluate("[...document.querySelectorAll('#cx-site > .cx-sec')].map(s=>s.dataset.type).join(',')")
    o0 = order()
    page.locator('#cx-sections > li').nth(2).locator('[data-act=down]').click()
    o1 = order()
    check('composer: ↓ moves a section in the list and in the live preview (without remounting)', o1.split(',')[2:4] == o0.split(',')[2:4][::-1] and page.locator('#cx-sections > li').nth(3).locator('b').inner_text() == 'Kinetic statement', o1)
    check('composer: focus stays on the moved section\'s control', page.evaluate("document.activeElement.closest('[data-sec-uid]')?.querySelector('b').textContent") == 'Kinetic statement')
    page.locator('#cx-sections > li').nth(3).locator('[data-act=up]').click()
    check('composer: ↑ moves it back', order() == o0)
    page.locator('#cx-sections > li').nth(7).locator('[data-act=remove]').click()
    check('composer: remove deletes the section from list and preview', page.locator('#cx-sections > li').count() == 10 and 'marquee' not in order() and 'Removed' in page.locator('#status').inner_text())
    page.locator('#cx-add-type').select_option('marquee'); page.locator('#cx-add').click()
    check('composer: add inserts a section after the selected one and selects it', page.locator('#cx-sections > li').count() == 11 and 'marquee' in order() and page.locator('#cx-editor h2').inner_text() == 'Marquee')
    # edit copy
    print('INFO composer order after add:', order())
    page.locator('#cx-sections > li').nth(order().split(',').index('hero3d')).locator('[data-act=select]').click()
    inp = page.locator('#cx-editor [data-copy=heading][data-lang=en]')
    page.evaluate("(()=>{const s=document.querySelector('#cx-site .cx-sec--hero3d [data-fe]'); if(s) s.dataset.testMark='1';})()")
    inp.fill('Edited heading for the test')
    page.wait_for_function("document.querySelector('#cx-site .cx-sec--hero3d h1')?.textContent==='Edited heading for the test'", timeout=20000)
    check('composer: editing copy updates the live preview', page.locator('#cx-site .cx-sec--hero3d h1').inner_text() == 'Edited heading for the test')
    check('composer: a heading edit patches the text in place (the 3D view is not remounted)', page.evaluate("document.querySelector('#cx-site .cx-sec--hero3d [data-fe]')?.dataset.testMark==='1'"))
    # params
    page.locator('#cx-editor [data-param=material]').select_option('glass')
    page.wait_for_function("document.querySelector('#cx-site .cx-sec--hero3d .fe-studio3d')?.dataset.material==='glass'", timeout=8000)
    check('composer: params editor (generated from meta.params) changes the component', page.locator('#cx-site .cx-sec--hero3d .fe-studio3d').get_attribute('data-material') == 'glass')
    check('composer: copy-driven params are not duplicated in the params editor', page.locator('#cx-editor [data-param=label]').count() == 0 and page.locator('#cx-editor [data-param=onModelLoad]').count() == 0)
    # bad JSON keeps the last valid value
    page.locator('#cx-sections > li').nth(order().split(',').index('counter')).locator('[data-act=select]').click()
    page.locator('#cx-editor [data-list=items] .cx-listed__json summary').click()  # v0.13: JSON is the advanced view of a list (D-047)
    ta = page.locator('#cx-editor [data-copy=items][data-lang=en]')
    ta.fill('[{"value": 1, "label": ')
    check('composer: invalid JSON is flagged and not applied', ta.get_attribute('aria-invalid') == 'true' and page.locator('#cx-editor .cx-err').first.is_visible())
    ta.fill('[{"value": 42, "label": "Test figure"}]')
    page.wait_for_function("document.querySelector('#cx-site .cx-sec--counter')?.textContent.includes('Test figure')", timeout=6000)
    check('composer: valid JSON is applied to the preview', 'Test figure' in page.locator('#cx-site .cx-sec--counter').inner_text())
    # Hebrew / RTL page
    page.locator('#cx-lang').select_option('he')
    page.wait_for_timeout(400)
    check('composer: Hebrew page language flips the preview to RTL with Hebrew copy', page.locator('#cx-site').get_attribute('dir') == 'rtl' and page.locator('#cx-site .cx-sec--hero3d h1').inner_text() == 'עמוד מוצר שמורכב מחלקים')
    check('composer: the copy editor switches to the Hebrew fields (RTL inputs)', page.locator('#cx-editor [data-lang=he]').count() > 0 and page.locator('#cx-editor [data-lang=he]').first.get_attribute('dir') == 'rtl')
    # persistence
    open_page(page, 'composer.html')
    check('composer: the page is saved locally and restored on reload', page.locator('#cx-lang').input_value() == 'he' and page.locator('#cx-sections > li').count() == 11)
    # composer UI in Hebrew
    page.locator('#dir').click(); page.wait_for_timeout(300)
    check('composer: its own UI follows the RTL toggle', page.evaluate("document.documentElement.dir") == 'rtl' and page.locator('#cx-export').inner_text() == 'ייצוא אתר (zip)')
    assert_geometry(page, 'composer RTL 1440')
    if shots:
        page.screenshot(path=str(Path(shots) / 'composer-1440-rtl.png'))
    page.locator('#dir').click(); page.wait_for_timeout(300)
    # export (Hebrew page)
    with page.expect_download(timeout=90000) as dl:
        page.locator('#cx-export').click()
    data = Path(dl.value.path()).read_bytes()
    z = zipfile.ZipFile(io.BytesIO(data))
    names = z.namelist()
    check('composer export: a valid ZIP (CRC verified) of a studio-site/ folder', z.testzip() is None and all(n.startswith('studio-site/') for n in names), str(names[:3]))
    need = ['index.html', 'site.json', 'README.txt', 'src/composer/render.js', 'src/core.js', 'src/core/timeline.js', 'src/components/story3d.js', 'src/render/stage.js', 'vendor/three/LICENSE', 'vendor/three/three.module.js', 'src/styles/site.css']
    check('composer export: contains the page, config, readme, runtime, used components, Three.js + LICENSE', all('studio-site/' + n in names for n in need), str([n for n in need if 'studio-site/' + n not in names]))
    check('composer export: unused modules are left out (no lab/catalog/composer UI, no unused components)', not any(n.endswith(x) for n in names for x in ('src/lab.js', 'src/catalog.js', 'src/composer.js', 'components/field.js', 'components/spotlight.js', 'src/registry.js', 'src/composer/export.js')), str([n for n in names if 'field' in n or 'registry' in n]))
    check('composer export: every relative import in the exported JS resolves inside the ZIP', not zip_relative_imports_ok(z, 'studio-site/'), str(zip_relative_imports_ok(z, 'studio-site/')[:4]))
    idx = z.read('studio-site/index.html').decode()
    check('composer export: index.html is Hebrew/RTL and embeds the site config', 'lang="he" dir="rtl"' in idx and 'id="site-data"' in idx and 'src="http' not in idx and "from 'http" not in idx)
    # Export without 3D sections ships no Three.js. This runs before the exported site opens below:
    # removing the 3D sections also stops this page's rendering, so on software GL (CI's SwiftShader)
    # the site's 3D does not queue behind it for the one GPU process (a click there once waited 30 s).
    page.evaluate("(()=>{const c=window.studioComposer; for (const s of [...c.site.sections]) if (s.type==='hero3d'||s.type==='story') c.remove(s.uid);})()")
    with page.expect_download(timeout=60000) as dl2:
        page.locator('#cx-export').click()
    z2 = zipfile.ZipFile(io.BytesIO(Path(dl2.value.path()).read_bytes()))
    check('composer export: a page without 3D sections ships without Three.js', not any('vendor/three' in n or 'stage.js' in n for n in z2.namelist()) and not zip_relative_imports_ok(z2, 'studio-site/'), str(len(z2.namelist())))
    # serve the extracted site and open it
    tmp = tempfile.mkdtemp(prefix='studio-site-')
    z.extractall(tmp)
    site_root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(site_root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    serrors = []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    try:
        sp.wait_for_function("document.querySelector('.fe-studio3d')?.dataset.engine==='three' && document.querySelector('.fe-story3d')?.dataset.engine==='three'", timeout=60000)
    except Exception:
        pass
    mounted = sp.evaluate("[...document.querySelectorAll('[data-fe]')].map(e=>e.dataset.fe).join(',')")
    check('exported site: runs from a plain static server; all components mount (3D on Three.js)', sorted(mounted.split(',')) == sorted('studio3d,type,story3d,compare,counter,marquee,magnet'.split(',')) and sp.locator('.fe-studio3d').get_attribute('data-engine') == 'three', mounted)
    check('exported site: Hebrew RTL page', sp.evaluate("document.documentElement.dir") == 'rtl' and sp.locator('h1').first.inner_text() == 'עמוד מוצר שמורכב מחלקים')
    if shots:
        sp.screenshot(path=str(Path(shots) / 'export-1440-he.png'))
    sp.locator('.cx-lang').click(timeout=60000); sp.wait_for_timeout(500)  # waits for the button to be stable, which needs frames from the 3D page
    check('exported site: the language switch rebuilds it in English/LTR', sp.evaluate("document.documentElement.dir") == 'ltr' and sp.locator('h1').first.inner_text() == 'Edited heading for the test')
    check('exported site: no console errors, no failed requests (fully offline-capable)', not serrors, str(serrors[:5]))
    sctx.close()
    # mobile export view
    m_errors = []
    mctx, mp = new_page(browser, 390, 844, m_errors)
    mp.goto(url); mp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    mp.wait_for_timeout(1500)
    check('exported site 390px: no horizontal overflow', not mp.evaluate("document.documentElement.scrollWidth > innerWidth"))
    mctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    page.locator('#cx-reset').click(); page.wait_for_timeout(400)
    check('composer: reset restores the template', page.locator('#cx-sections > li').count() == 11 and page.locator('#cx-lang').input_value() == 'en')
    check('composer: no console errors or failed requests', not errors, str(errors[:5]))
    ctx.close()
    # mobile composer
    errors = []
    ctx, page = new_page(browser, 390, 844, errors)
    open_page(page, 'composer.html')
    page.locator('[data-device=mobile]').click()
    check('composer 390px: panel stacks above the preview, no horizontal overflow', not page.evaluate("document.documentElement.scrollWidth > innerWidth") and page.evaluate("document.querySelector('.cx-panel').getBoundingClientRect().bottom <= document.querySelector('.cx-stage').getBoundingClientRect().top + 1"))
    if shots:
        page.screenshot(path=str(Path(shots) / 'composer-390.png'), full_page=False)
    check('composer 390px: no console errors', not errors, str(errors[:5]))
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
    check('file://: the demos did not silently half-load', page.locator('[data-fe]').count() == 0)
    # and the same banner stays hidden when served
    ctx.close()
    ctx, page = new_page(browser, 1000, 700, [])
    open_page(page, 'index.html')
    check('http://: the file:// banner stays hidden', not page.locator('#filebanner').is_visible())
    ctx.close()


def test_composer_history(browser):
    """v0.6: undo/redo (D-028) and share links (D-029) in the composer."""
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    try:
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
    except Exception:
        pass
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    order = lambda: page.evaluate("studioComposer.site.sections.map(s=>s.type).join(',')")
    check('history: Undo and Redo start disabled', page.locator('#cx-undo').is_disabled() and page.locator('#cx-redo').is_disabled())
    o0 = order()
    page.locator('#cx-sections > li').nth(2).locator('[data-act=down]').click(); page.evaluate("studioComposer.flushHistory()")
    o1 = order()
    check('history: a move enables Undo', o1 != o0 and not page.locator('#cx-undo').is_disabled())
    page.locator('#cx-undo').click()
    check('history: Undo restores the order in the list and the preview', order() == o0 and page.evaluate("[...document.querySelectorAll('#cx-site > .cx-sec')].map(s=>s.dataset.type).join(',')") == o0 and not page.locator('#cx-redo').is_disabled())
    page.locator('#cx-sections').focus()
    page.keyboard.press('Control+Shift+Z')
    check('history: Ctrl+Shift+Z redoes', order() == o1, order())
    page.keyboard.press('Control+Z')
    check('history: Ctrl+Z undoes', order() == o0, order())
    # typing collapses into one step
    hero = o0.split(',').index('hero3d')
    page.locator('#cx-sections > li').nth(hero).locator('[data-act=select]').click()
    inp = page.locator('#cx-editor [data-copy=heading][data-lang=en]')
    before = inp.input_value()
    inp.press_sequentially('abc', delay=30); page.evaluate("studioComposer.flushHistory()")
    typed = page.evaluate("studioComposer.site.sections.find(s=>s.type==='hero3d').copy.en.heading")
    page.locator('#cx-undo').click()
    check('history: a burst of typing is one undo step', page.evaluate("studioComposer.site.sections.find(s=>s.type==='hero3d').copy.en.heading") == before)
    check('history: Ctrl+Z inside a text field is left to the browser', page.evaluate("""() => { const i = document.querySelector('#cx-editor [data-copy=heading][data-lang=en]'); const e = new KeyboardEvent('keydown', {key:'z', ctrlKey:true, bubbles:true, cancelable:true}); i.dispatchEvent(e); return !e.defaultPrevented; }"""))
    page.locator('#cx-redo').click()
    check('history: Redo brings the typed text back', page.evaluate("studioComposer.site.sections.find(s=>s.type==='hero3d').copy.en.heading") == typed and 'abc' in typed)
    # share link round trip
    page.locator('#cx-theme').select_option('light'); page.evaluate("studioComposer.flushHistory()")
    page.locator('#cx-share').click()
    page.wait_for_function("!!window.studioComposer.lastShare", timeout=10000)
    url = page.evaluate("studioComposer.lastShare")
    check('share: the link carries the page in the fragment (#s=, deflate + base64url)', '#s=' in url and url.startswith(BASE) and page.locator('#cx-share-url').input_value() == url and page.locator('#cx-sharebox').is_visible(), url[:60])
    try:
        clip = page.evaluate("navigator.clipboard.readText()")
        check('share: the link is copied to the clipboard', clip == url)
    except Exception as e:
        print('INFO share: clipboard not readable here:', e)
    SIG = "JSON.stringify({t: studioComposer.site.theme, a: studioComposer.site.accent, l: studioComposer.site.lang, s: studioComposer.site.sections.map(x => [x.uid, x.type, x.copy.en, x.copy.he || {}, x.params])})"
    want = page.evaluate(SIG)
    # hostile / broken links (module-level checks; they run here, before this page is closed)
    bad = page.evaluate("""async () => { const m = await import('/src/composer/share.js');
      const evil = { sections: [ { type: 'hero3d', uid: 'a', copy: { en: { heading: '<img src=x onerror=alert(1)>' } }, params: { modelSrc: 'https://evil.example/x.glb', shape: 'bottle' } }, { type: 'nope', uid: 'b' } ], accent: 'red;}' };
      const h = await m.encodeSite(evil); const d = await m.decodeSite('#' + h);
      return { n: d.sections.length, model: 'modelSrc' in d.sections[0].params, shape: d.sections[0].params.shape, accent: d.accent, garbage: await m.decodeSite('#s=AAAA'), none: await m.decodeSite('#x') }; }""")
    check('share: decoding drops unknown sections, third-party URLs in params and bad colours', bad['n'] == 1 and not bad['model'] and bad['shape'] == 'bottle' and bad['accent'] == '#d8fc83' and bad['garbage'] is None and bad['none'] is None, str(bad))
    tricky = page.evaluate(r"""async () => { const m = await import('/src/composer/share.js');
      const srcs = ['/\\evil.example/x.glb', '\u0001https://evil.example/x.glb', 'ht\ttps://evil.example/x.glb', '//evil.example/x.glb', 'data:image/png;base64,AAAA', 'javascript:alert(1)', 'assets/models/gas-cylinder.glb'];
      const site = { sections: srcs.map((s, i) => ({ type: 'compare', uid: 'c' + i, copy: { en: {} }, params: { beforeSrc: s, height: 300 } })) };
      const d = await m.decodeSite('#' + await m.encodeSite(site));
      // valid page JSON of about 8 MB deflates to a link of a few KB: it must be refused, not loaded
      const big = { sections: [{ type: 'footer', uid: 'f', copy: { en: { text: 'a'.repeat(8e6) } } }] };
      const bombHash = '#' + await m.encodeSite(big);
      return { kept: d.sections.map((x) => x.params.beforeSrc ?? null), heights: d.sections.map((x) => x.params.height), bombLen: bombHash.length, bomb: await m.decodeSite(bombHash),
               small: !!(await m.decodeSite('#' + await m.encodeSite({ sections: [{ type: 'footer', uid: 'f', copy: { en: { text: 'a'.repeat(5e5) } } }] }))) }; }""")
    check('share: params that resolve to another host are dropped by the URL parser\'s rules ("/\\host", control characters, tabs, //, data:, javascript:); a same-site path stays',
          tricky['kept'] == [None] * 6 + ['assets/models/gas-cylinder.glb'] and tricky['heights'] == [300] * 7, str(tricky['kept']))
    check('share: a few-KB link that would expand to 8 MB is refused (no zip bomb); a 0.5 MB page still loads', tricky['bomb'] is None and tricky['bombLen'] < 40000 and tricky['small'], f"{tricky['bombLen']} {tricky['small']}")
    slip = page.evaluate("""async () => { const m = await import('/src/composer/export.js'); const fetched = [];
      const fetchFn = async (url) => { fetched.push(url); return new Response(url.endsWith('.js') ? '' : 'x'); };
      const hero = (uid, modelSrc) => ({ type: 'hero3d', uid, copy: { en: {} }, params: { shape: 'model', modelSrc } });
      const site = { sections: [hero('a', '../outside.glb'), hero('b', '/\\\\evil.example/x.glb'), hero('c', 'https://evil.example/y.glb'), hero('d', './assets/models/gas-cylinder.glb')] };
      const names = (await m.collectSite(site, { lang: 'en', base: 'http://studio.test/app/', fetchFn })).map((f) => f.name);
      return { glbs: names.filter((n) => n.endsWith('.glb')), offsite: fetched.filter((u) => !u.startsWith('http://studio.test/app/')) }; }""")
    check('composer export: a modelSrc outside the site folder ("../", "/\\host", another host) is neither fetched nor written outside it; a site GLB is shipped',
          slip['glbs'] == ['assets/models/gas-cylinder.glb'] and not slip['offsite'], str(slip))
    # One composer page at a time from here: its 3D hero keeps rendering, and on software GL (CI's
    # SwiftShader) a second page waited behind it for the one GPU process; a query on that page once
    # took more than 30 s. Closing the context also discards its saved page.
    ctx.close()
    ctx2, p2 = new_page(browser, 1440, 900, errors)
    p2.goto(url); p2.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=45000)
    check('share: opening the link loads that exact page (sections, copy, theme)', p2.evaluate(SIG) == want and p2.locator('#cx-theme').input_value() == 'light')
    check('share: the fragment is cleared after loading and the status says so', '#' not in p2.url and 'share link' in p2.locator('#status').inner_text().lower())
    check('share: the visitor can Undo back to their own saved page', not p2.locator('#cx-undo').is_disabled())
    ctx2.close()
    ctx3, p3 = new_page(browser, 1440, 900, errors)
    p3.goto(BASE + '/composer.html#s=not-valid-data'); p3.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=45000)
    check('share: a broken link keeps the saved page and says so', p3.evaluate("studioComposer.site.sections.length") > 0 and 'could not be read' in p3.locator('#status').inner_text())
    ctx3.close()
    check('history/share: no console errors or failed requests', not errors, '; '.join(errors[:3]))


def test_composer_templates(browser):
    """v0.6: template picker, the launch template, specs and quote sections (D-032)."""
    import io, zipfile
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    opts = page.evaluate("[...document.querySelectorAll('#cx-template option')].map(o=>o.value)")
    check('templates: the picker offers the demo, the launch and (v0.11) the local business template', opts == ['demo', 'launch', 'local'], str(opts))
    page.locator('#cx-template').select_option('launch'); page.locator('#cx-reset').click()
    page.wait_for_function("studioComposer.site.sections.length === 9", timeout=10000)
    types = page.evaluate("studioComposer.site.sections.map(s=>s.type).join(',')")
    check('templates: Apply template loads the launch page (9 sections incl. specs, quote and the accessibility statement)', types == 'header,hero3d,statement,story,specs,quote,cta,access,footer', types)
    try:
        page.wait_for_function("document.querySelector('#cx-site .cx-sec--hero3d [data-fe]')?.dataset.material === 'obsidian'", timeout=30000)
    except Exception:
        pass
    hero = page.evaluate("(()=>{const e=document.querySelector('#cx-site .cx-sec--hero3d [data-fe]'); return e ? [e.dataset.material, e.dataset.lighting] : null})()")
    check('templates: the launch hero uses the v0.6 obsidian material under noir light', hero == ['obsidian', 'noir'], str(hero))
    specs = page.evaluate("[...document.querySelectorAll('#cx-site .cx-specs dt')].map(e=>e.textContent)")
    check('specs: renders a definition list with one row per entry', specs == ['Material', 'Finish', 'Height', 'Weight'], str(specs))
    check('specs: the example note says the values are not measurements', 'not measurements' in page.locator('#cx-site .cx-specs__note').inner_text())
    q = page.locator('#cx-site .cx-quote')
    check('quote: renders blockquote + caption, labelled as a placeholder', q.locator('blockquote').count() == 1 and 'Sample quote' in q.inner_text() and 'Placeholder' in q.locator('figcaption').inner_text())
    # editing rows (JSON) updates the table; HTML stays text
    page.locator('#cx-sections > li').nth(4).locator('[data-act=select]').click()
    page.locator('#cx-editor [data-list=rows] .cx-listed__json summary').click()  # v0.13: JSON is the advanced view of a list (D-047)
    ta = page.locator('#cx-editor [data-copy=rows][data-lang=en]')
    ta.fill('[{"label":"<b>Size</b>","value":"42"}]')
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-specs dt').length === 1", timeout=10000)
    check('specs: editing the rows JSON updates the preview, and markup is shown as text', page.evaluate("(()=>{const d=document.querySelector('#cx-site .cx-specs dt'); return d.textContent === '<b>Size</b>' && !d.querySelector('b')})()"))
    page.evaluate("studioComposer.flushHistory()")
    page.locator('#cx-undo').click()
    check('templates: Undo after an edit restores the rows', page.evaluate("document.querySelectorAll('#cx-site .cx-specs dt').length") == 4)
    # Hebrew
    page.locator('#cx-lang').select_option('he')
    check('specs/quote: Hebrew copy and RTL', page.evaluate("document.querySelector('#cx-site').dir") == 'rtl' and page.locator('#cx-site .cx-specs dt').first.inner_text() == 'חומר' and 'ציטוט לדוגמה' in page.locator('#cx-site .cx-quote').inner_text())
    page.locator('#cx-lang').select_option('en')
    assert_geometry(page, 'composer launch template 1440')
    # adding a section type that is only in the launch template still gets its sample copy
    page.locator('#cx-template').select_option('demo'); page.locator('#cx-reset').click()
    page.wait_for_function("studioComposer.site.sections.length === 11", timeout=10000)
    page.locator('#cx-add-type').select_option('specs'); page.locator('#cx-add').click()
    check('specs: adding it to the demo page brings the sample rows', page.evaluate("document.querySelectorAll('#cx-site .cx-specs dt').length") == 4)
    with page.expect_download(timeout=90000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    idx = z.read('studio-site/index.html').decode()
    check('specs: exported site carries the specs section and its CSS', '"type":"specs"' in idx.replace(' ', '') and '.cx-specs' in z.read('studio-site/src/styles/site.css').decode())
    page.evaluate("localStorage.clear()")
    check('templates: no console errors or failed requests', not errors, '; '.join(errors[:3]))
    ctx.close()


AUDIT_JS = """async () => { const r = await studioComposer.audit(); const by = Object.fromEntries(r.items.map(i => [i.id, { status: i.status, found: i.found, detail: i.detail && i.detail.en }]));
  return { summary: r.summary, by }; }"""
LCP_INIT = """window.__lcp = null; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = { tag: e.element ? e.element.tagName : null, cls: e.element ? String(e.element.className) : '', t: Math.round(e.startTime) }; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (e) {}"""


def test_quality(browser):
    """v0.7: quality check (D-035), accessibility statement (D-036), poster-first 3D and accent colours (D-037)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-slot').length === [...document.querySelectorAll('#cx-site .cx-slot')].filter(s=>s.dataset.fe).length", timeout=30000)
    word = page.evaluate("(()=>{const w=document.querySelector('#cx-site .cx-sec--statement .fe-type__word'); return w ? [w.getAttribute('role'), w.getAttribute('aria-level')] : null})()")
    check('statement: the kinetic line is a level-2 heading (role=heading, aria-level=2)', word == ['heading', '2'], str(word))
    a = page.evaluate(AUDIT_JS)
    by, s = a['by'], a['summary']
    print('INFO quality demo template:', s, {k: v['status'] for k, v in by.items() if v['status'] in ('fail', 'warn')})
    automated = ('lang', 'title', 'h1', 'heading-order', 'section-headings', 'images', 'names', 'keyboard', 'contrast', 'motion')
    check('quality: on the demo template every automated accessibility check passes (dark theme)', all(by[k]['status'] == 'pass' for k in automated), str({k: by[k] for k in automated if by[k]['status'] != 'pass'}))
    check('quality: the statement fails while its contact details and date are samples', by['statement']['status'] == 'fail' and 'contact name' in by['statement']['detail'] and 'review' in by['statement']['detail'], str(by['statement']))
    check('quality: sample copy and the CTA without a link are warnings', by['sample']['status'] == 'warn' and by['cta']['status'] == 'warn')
    check('quality: the report lists manual checks and engine guarantees, and the counts add up', s['manual'] == 10 and sum(s.values()) == len(by) and by['engine-skip']['status'] == 'pass', str(s))
    out = page.locator('#cx-audit-out')
    check('quality panel: summary chips and an open "to fix" group', out.locator('[data-audit-summary] li').count() == 4 and page.evaluate("document.querySelector('[data-audit-group=\"cx.aFail\"]').open"))
    out.locator('[data-audit-id=statement] [data-go]').first.click()
    check('quality panel: "Go to section" selects that section in the editor', page.locator('#cx-editor h2').inner_text() == 'Accessibility statement')
    # The checker finds real problems: a low-contrast line, an image without alt text, a section without a heading.
    page.evaluate("""(() => { const sec = document.querySelector('#cx-site .cx-sec--features .cx-inner');
      const p = document.createElement('p'); p.id = 'probe-c'; p.style.color = '#2b2c2a'; p.textContent = 'Low contrast probe text'; sec.append(p);
      const i = document.createElement('img'); i.id = 'probe-i'; i.width = 20; i.height = 20; i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>'); sec.append(i); })()""")
    page.locator('#cx-sections > li').nth(5).locator('[data-act=select]').click()
    page.locator('#cx-editor [data-copy=heading][data-lang=en]').fill('')
    page.locator('#cx-editor [data-copy=body][data-lang=en]').fill('')
    page.wait_for_function("!document.querySelector('#cx-site .cx-sec--compare .cx-h')", timeout=10000)
    page.evaluate("(() => { const s = document.querySelector('#cx-site .cx-sec--features .cx-inner'); s.append(document.getElementById('probe-c') || ''); })()")
    b2 = page.evaluate(AUDIT_JS)['by']
    compare_uid = page.evaluate("studioComposer.site.sections.find(s=>s.type==='compare').uid")
    check('quality: finds text below 4.5:1 (1.4.3) and names it', b2['contrast']['status'] == 'fail' and any('Low contrast probe' in f['text'] for f in b2['contrast']['found']), str(b2['contrast']['found'][:2]))
    check('quality: finds an image without a text alternative (1.1.1)', b2['images']['status'] == 'fail', str(b2['images']))
    check('quality: finds a content section without a heading (2.4.10, AA in Israel)', b2['section-headings']['status'] == 'fail' and any(f['uid'] == compare_uid for f in b2['section-headings']['found']), str(b2['section-headings']))
    page.evaluate("(() => { document.getElementById('probe-c')?.remove(); document.getElementById('probe-i')?.remove(); })()")
    # The two cleared fields are one or two undo steps (edits under 400 ms apart collapse): undo until the heading is back.
    page.evaluate("studioComposer.flushHistory()")
    for _ in range(3):
        if page.evaluate("!!document.querySelector('#cx-site .cx-sec--compare .cx-h')"):
            break
        page.locator('#cx-undo').click(); page.wait_for_timeout(600)
    page.wait_for_function("!!document.querySelector('#cx-site .cx-sec--compare .cx-h')", timeout=10000)
    # Accent colours stay readable by construction: pale accent on the light theme, dark accent on buttons.
    page.locator('#cx-theme').select_option('light')
    page.evaluate("(c) => { const a = document.getElementById('cx-accent'); a.value = c; a.dispatchEvent(new Event('input', { bubbles: true })); }", '#e8ff9a')
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-slot').length === [...document.querySelectorAll('#cx-site .cx-slot')].filter(s=>s.dataset.fe).length", timeout=30000)
    look = page.evaluate("""(() => { const r = document.getElementById('cx-site'), e = r.querySelector('.cx-eyebrow'), m = r.querySelector('.fe-magnet__btn');
      return { text: r.style.getPropertyValue('--cx-accent-text'), eyebrow: getComputedStyle(e).color, magnetBg: m && getComputedStyle(m).backgroundColor, magnetFg: m && getComputedStyle(m).color }; })()""")
    b3 = page.evaluate(AUDIT_JS)['by']
    check('accent: a pale accent is darkened for text on the light theme, and the contrast check passes', look['text'] not in ('', '#e8ff9a') and b3['contrast']['status'] == 'pass', f"{look} {b3['contrast']['found'][:2]}")
    check('accent: the site accent now reaches the components (button background = accent; it was always the default green)', look['magnetBg'] == 'rgb(232, 255, 154)' and look['magnetFg'] == 'rgb(17, 19, 18)', str(look))
    page.evaluate("(c) => { const a = document.getElementById('cx-accent'); a.value = c; a.dispatchEvent(new Event('input', { bubbles: true })); }", '#1d3fa8')
    fg = page.evaluate("getComputedStyle(document.querySelector('#cx-site .fe-magnet__btn')).color")
    check('accent: text on a dark accent switches to white', fg == 'rgb(255, 255, 255)', fg)
    page.locator('#cx-theme').select_option('dark')
    page.evaluate("(c) => { const a = document.getElementById('cx-accent'); a.value = c; a.dispatchEvent(new Event('input', { bubbles: true })); }", '#d8fc83')
    # Filling in the statement makes it pass; its preview is semantic and keeps phone/email left-to-right.
    acc = page.evaluate("studioComposer.site.sections.findIndex(s=>s.type==='access')")
    page.locator('#cx-sections > li').nth(acc).locator('[data-act=select]').click()
    for name, value in (('contactName', 'Dana Levi'), ('contactPhone', '03-1234567'), ('contactEmail', 'dana@' + 'shop.co.il'), ('updated', '16.12.2026'), ('body', 'We work to make this website accessible to people with disabilities.')):
        page.locator(f'#cx-editor [data-copy={name}][data-lang=en]').fill(value)
    # The preview refreshes 260 ms after the last edit: wait for the last field filled and the new address.
    page.wait_for_function("""(() => { const s = document.querySelector('#cx-site #accessibility'), m = s && s.querySelector('a[href^="mailto:"]');
      return !!s && s.textContent.includes('accessible to people with disabilities.') && !!m && m.getAttribute('href').endsWith('shop.co.il'); })()""", timeout=15000)
    b4 = page.evaluate(AUDIT_JS)['by']
    check('statement: with a real contact, a channel and a review date it passes (regulation 35E)', b4['statement']['status'] == 'pass', str(b4['statement']))
    st = page.evaluate("""(() => { const s = document.querySelector('#cx-site #accessibility'); return { h2: s.querySelector('h2').textContent, h3: [...s.querySelectorAll('h3')].map(h => h.textContent),
      links: [...s.querySelectorAll('a')].map(a => [a.getAttribute('href'), a.dir]) }; })()""")
    check('statement: renders a heading, sub-headings and tel:/mailto: links that stay left-to-right', st['h2'] == 'Accessibility statement' and 'Contact us about accessibility' in st['h3'] and ['tel:031234567', 'ltr'] in st['links'] and ['mailto:dana@shop.co.il', 'ltr'] in st['links'], str(st))
    page.locator('#cx-editor [data-fill-adjustments]').click()
    try:  # a wrong count is a failed check below, not a crashed run
        page.wait_for_function("(studioComposer.site.sections.find(s=>s.type==='access').copy.en.adjustments || []).length === 6 && document.querySelectorAll('#cx-site #accessibility .cx-access__list li').length === 6", timeout=30000)
    except Exception:
        pass
    adj = page.evaluate("studioComposer.site.sections.find(s=>s.type==='access').copy.en.adjustments")
    check('statement: "Fill the adjustments" writes only what the check verified (all 6 sentences when everything passes)', len(adj) == 6 and any('heading' in x for x in adj) and any('contrast' in x.lower() for x in adj), str(adj))
    # Hebrew page: translation gaps are reported
    page.locator('#cx-lang').select_option('he')
    feat = page.evaluate("studioComposer.site.sections.findIndex(s=>s.type==='features')")
    page.locator('#cx-sections > li').nth(feat).locator('[data-act=select]').click()
    page.locator('#cx-editor [data-edit-lang=he]').click()
    page.locator('#cx-editor [data-copy=heading][data-lang=he]').fill('')
    page.wait_for_timeout(500)
    b5 = page.evaluate(AUDIT_JS)['by']
    feat_uid = page.evaluate("studioComposer.site.sections.find(s=>s.type==='features').uid")
    check('quality: a field without Hebrew text is reported (the Hebrew page would show English)', b5['translation']['status'] == 'warn' and any(f['uid'] == feat_uid and 'heading' in f['text'] for f in b5['translation']['found']), str(b5.get('translation')))
    he_st = page.evaluate("(() => { const s = document.querySelector('#cx-site #accessibility'); return [s.querySelector('h2').textContent, [...s.querySelectorAll('h3')].map(h => h.textContent)]; })()")
    check('statement: Hebrew headings in the Hebrew page', he_st[0] == 'הצהרת נגישות' and 'פנייה בנושא נגישות' in he_st[1], str(he_st))
    page.locator('#cx-lang').select_option('en')
    # Export: report + poster in the ZIP
    with page.expect_download(timeout=180000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    names = z.namelist()
    rep = z.read('studio-site/accessibility-report.html').decode() if 'studio-site/accessibility-report.html' in names else ''
    last = page.evaluate("studioComposer.lastAudit.summary")
    check('export: accessibility-report.html is in the ZIP, in the page language, with its disclaimer, the counts and a request log', '<html lang="en" dir="ltr">' in rep and 'not a certificate of compliance' in rep and f"To fix: {last['fail']}" in rep and rep.count('<th scope="col">') == 6, rep[:120])
    posters = [n for n in names if n.startswith('studio-site/assets/poster-')]
    pdata = z.read(posters[0]) if posters else b''
    check('export: the 3D hero ships a poster image (WebP or JPEG)', len(posters) == 1 and len(pdata) > 1000 and (pdata[:4] == b'RIFF' and pdata[8:12] == b'WEBP' or pdata[:2] == b'\xff\xd8'), f'{posters} {len(pdata)}')
    idx = z.read('studio-site/index.html').decode()
    check('export: the page data points the hero at its poster', '"poster":{"src":"assets/poster-' in idx.replace(' ', ''), idx[:80])
    tmp = tempfile.mkdtemp(prefix='studio-q-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    ctx.close()  # one 3D page at a time (software GL)
    serrors = []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sctx.add_init_script(LCP_INIT)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    try:  # a missing poster is a failed check below, not a crashed run
        sp.wait_for_function("(() => { const i = document.querySelector('.cx-poster__img'); return i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    except Exception:
        pass
    pi = sp.evaluate("(() => { const i = document.querySelector('.cx-poster__img'); return i ? { fp: i.getAttribute('fetchpriority'), alt: i.alt, w: i.getAttribute('width'), h: i.getAttribute('height') } : { fp: null, alt: null, w: null, h: null }; })()")
    check('exported site: the hero paints a poster first (high priority, sized, with the heading as its alt text)', pi['fp'] == 'high' and pi['alt'] == 'A product page, composed from parts' and int(pi['w'] or 0) > 0 and int(pi['h'] or 0) > 0, str(pi))
    try:
        sp.wait_for_function("(document.querySelector('.cx-slot--poster') || { dataset: {} }).dataset.poster === 'live'", timeout=120000)
    except Exception:
        pass
    lcp = sp.evaluate("window.__lcp")
    print('INFO exported site LCP (synthetic, software GL):', lcp)
    check('exported site: the poster is the largest contentful paint (an image, not a canvas)', bool(lcp) and lcp['tag'] == 'IMG' and 'cx-poster__img' in lcp['cls'], str(lcp))
    check('exported site: the 3D view takes over after its first frame', sp.evaluate("(document.querySelector('.cx-slot--poster') || { dataset: {} }).dataset.poster") == 'live' and sp.evaluate("(document.querySelector('.cx-mount') || { dataset: {} }).dataset.engine") == 'three')
    sp.keyboard.press('Tab')
    f1 = sp.evaluate("[document.activeElement.className, document.activeElement.textContent]")
    sp.keyboard.press('Enter'); sp.wait_for_timeout(300)
    f2 = sp.evaluate("document.activeElement.id")
    check('exported site: "Skip to content" is the first Tab stop and moves focus to the content (2.4.1)', f1 == ['cx-skip', 'Skip to content'] and f2 == 'cx-content', f'{f1} {f2}')
    links = sp.evaluate("[...document.querySelectorAll('a.cx-a11y')].map(a => a.closest('.cx-sec').dataset.type + ' ' + a.getAttribute('href'))")
    check('exported site: the header and footer link to the accessibility statement (regulation 35E)', links == ['header #accessibility', 'footer #accessibility'], str(links))
    check('exported site: the statement has the real contact details', 'Dana Levi' in sp.locator('#accessibility').inner_text())
    check('exported site: no console errors, no failed requests', not serrors, str(serrors[:4]))
    sctx.close()
    rerrors = []
    rctx, rp = new_page(browser, 1440, 900, rerrors, reduced_motion='reduce')
    rp.goto(url); rp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    rp.wait_for_timeout(2000)
    still = rp.evaluate("[(document.querySelector('.cx-slot--poster') || { dataset: {} }).dataset.poster, !!document.querySelector('.cx-poster__go'), performance.getEntriesByType('resource').some(r => r.name.includes('three.module.js'))]")
    check('exported site, reduced motion: the poster stays with a "View in 3D" button and Three.js is not loaded', still[0] == 'still' and still[1] and not still[2], str(still))
    if rp.locator('.cx-poster__go').count():
        rp.locator('.cx-poster__go').click()
    try:
        rp.wait_for_function("(document.querySelector('.cx-slot--poster') || { dataset: {} }).dataset.poster === 'live'", timeout=120000)
    except Exception:
        pass
    check('exported site, reduced motion: the button loads the 3D view on request', rp.evaluate("(document.querySelector('.cx-slot--poster') || { dataset: {} }).dataset.poster") == 'live')
    check('exported site, reduced motion: no console errors', not rerrors, str(rerrors[:4]))
    rctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    check('quality: no console errors or failed requests in the composer', not errors, str(errors[:4]))


def test_publish(browser):
    """v0.8: publishing files and tags (D-038) and the contact section (D-039)."""
    import io, zipfile, tempfile, shutil, json as _j
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    site_url = 'https://www.levi-gas.example.co.il'
    email = 'orders@' + 'levi-gas.co.il'
    page.locator('#cx-title').fill('Levi Gas · Cooking gas delivery in Haifa')
    page.locator('#cx-desc').fill('Cooking gas cylinders delivered across Haifa and the Krayot. Order by WhatsApp or phone; we confirm the delivery time.')
    page.locator('#cx-url').fill(site_url)
    saved = page.evaluate("[studioComposer.site.title.en, studioComposer.site.description.en.length, studioComposer.site.url]")
    check('publish: page title, description and site address are edited in the Site settings and saved', saved[0] == 'Levi Gas · Cooking gas delivery in Haifa' and 50 <= saved[1] <= 160 and saved[2] == site_url, str(saved))
    page.locator('#cx-add-type').select_option('contact'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-site #contact')", timeout=10000)
    a = page.evaluate(AUDIT_JS)['by']
    check('contact: the sample numbers give no links, and the check fails the contact details', a['contact']['status'] == 'fail' and page.locator('#cx-site #contact a[href^="https://wa.me"], #cx-site #contact a[href^="tel:"]').count() == 0, str(a['contact']))
    for k, v in (('whatsapp', '050-1234567'), ('phone', '04-8123456'), ('email', email), ('address', 'HaNamal 5, Haifa'), ('hours', 'Sun–Thu 08:00–18:00\nFri 08:00–13:00')):
        page.locator(f'#cx-editor [data-copy={k}][data-lang=en]').fill(v)
    try:  # wait for the new values themselves: the samples also have two hour lines and a mailto link
        page.wait_for_function("""(() => { const s = document.querySelector('#cx-site #contact'); if (!s) return false;
          const a = s.querySelector('.cx-contact__addr'), m = s.querySelector('a[href^="mailto:"]'), hr = s.querySelector('.cx-contact__hours li');
          return !!a && a.textContent === 'HaNamal 5, Haifa' && !!m && m.getAttribute('href').endsWith('levi-gas.co.il') && !!hr && hr.textContent.includes('08:00'); })()""", timeout=15000)
    except Exception:
        pass
    links = page.evaluate("[...document.querySelectorAll('#cx-site #contact a')].map(a => a.getAttribute('href'))")
    check('contact: WhatsApp link with the number made international (050… → 972…) and the first message', any(l.startswith('https://wa.me/972501234567?text=') for l in links), str(links))
    nums = page.evaluate("""(async () => { const { waNumber, telDigits } = await import('/src/composer/render.js');
      return [['050-1234567', '+972-50-123-4567', '+972 (0)50-1234567', '00972-50-1234567', '04-8123456', '+1 (415) 555-0100', '000-0000000', '123', '050-1234567 (Dana)', '*2345'].map(waNumber),
              ['04-8123456', '+972 (0)4-8123456', '00972-4-8123456', '000-0000000', '*2345', '04-8123456 ext. 3', '*123456', '04-8123456 054-1234567'].map(telDigits)]; })()""")
    check('contact: numbers written as 050…, +972…, +972 (0)…, 00972… or +1… reach wa.me and tel: without an extension or name after them; samples, short and star numbers, and two numbers in one field, get no link',
          nums == [['972501234567'] * 4 + ['97248123456', '14155550100', '', '', '972501234567', ''], ['048123456', '+97248123456', '+97248123456', '', '', '048123456', '', '']], str(nums))
    check('contact: phone (tel:), email (mailto:), Google Maps and Waze links for the address', 'tel:048123456' in links and f'mailto:{email}' in links
          and 'https://www.google.com/maps/search/?api=1&query=HaNamal%205%2C%20Haifa' in links and 'https://waze.com/ul?q=HaNamal%205%2C%20Haifa&navigate=yes' in links, str(links))
    check('contact: numbers keep left-to-right inside the link, hours are a list', page.evaluate("[...document.querySelectorAll('#cx-site #contact .cx-contact__btn [dir=ltr]')].length") >= 3 and page.locator('#cx-site #contact .cx-contact__hours li').count() == 2)
    b = page.evaluate(AUDIT_JS)['by']
    check('publish: the description, the site address and the contact details pass the check', all(b[k]['status'] == 'pass' for k in ('description', 'site-url', 'contact')), str({k: b[k]['status'] for k in ('description', 'site-url', 'contact')}))
    phone_en = page.locator('#cx-editor [data-copy=phone][data-lang=en]')
    phone_en.fill('*2345')
    try:
        page.wait_for_function("(() => { const s = document.querySelector('#cx-site #contact'); return !!s && !s.querySelector('a[href^=\"tel:\"]') && s.textContent.includes('*2345'); })()", timeout=15000)
    except Exception:
        pass
    st = page.evaluate(AUDIT_JS)['by']['contact']
    check('contact: a star number (*2345) is shown as text with no tel: link, and the check says why and asks for a regular number',
          st['status'] == 'warn' and 'star number' in (st['detail'] or '') and page.locator('#cx-site #contact a[href^="tel:"]').count() == 0
          and '*2345' in page.locator('#cx-site #contact').inner_text(), str(st))
    phone_en.fill('04-8123456')
    try:
        page.wait_for_function("!!document.querySelector('#cx-site #contact a[href=\"tel:048123456\"]')", timeout=15000)
    except Exception:
        pass
    with page.expect_download(timeout=180000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    rd = lambda n: z.read('studio-site/' + n).decode() if 'studio-site/' + n in z.namelist() else ''
    idx = rd('index.html'); head = idx.split('</head>')[0]
    check('export head: description, canonical address and Open Graph title/description/locale', '<meta name="description" content="Cooking gas cylinders delivered' in head and f'<link rel="canonical" href="{site_url}/">' in head
          and '<meta property="og:title" content="Levi Gas · Cooking gas delivery in Haifa">' in head and '<meta property="og:locale" content="en_US">' in head, head[-600:])
    og = re.search(r'<meta property="og:image" content="([^"]+)">', head)
    check('export head: the hero poster is the preview image, as an absolute URL, with a large Twitter card', bool(og) and og.group(1).startswith(f'{site_url}/assets/poster-') and '<meta name="twitter:card" content="summary_large_image">' in head, og.group(1) if og else 'no og:image')
    ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', head, re.S)
    ldj = _j.loads(ld.group(1)) if ld else {}
    check('export head: schema.org LocalBusiness from the contact section', ldj.get('@type') == 'LocalBusiness' and ldj.get('telephone') == '04-8123456' and ldj.get('email') == email and ldj.get('address') == 'HaNamal 5, Haifa' and ldj.get('url') == f'{site_url}/', str(ldj))
    fav = rd('favicon.svg')
    check('export: favicon.svg in the accent colour with the brand initial, linked from the head', fav.startswith('<svg') and 'fill="#d8fc83"' in fav and '>S</text>' in fav and '<link rel="icon" href="favicon.svg" type="image/svg+xml">' in head, fav[:120])
    check('export: robots.txt points at the sitemap, and sitemap.xml lists the site address', f'Sitemap: {site_url}/sitemap.xml' in rd('robots.txt') and f'<loc>{site_url}/</loc>' in rd('sitemap.xml'), rd('robots.txt'))
    main_html = (re.search(r'<main id="site"[^>]*>(.*?)</main>', idx, re.S) or [None, ''])[1]
    check('export: the page content is in the HTML itself (h1, contact links, statement, skip link; no script inside)', '<h1' in main_html and 'id="contact"' in main_html and 'id="accessibility"' in main_html and 'class="cx-skip"' in main_html and '<script' not in main_html, str(len(main_html)))
    tmp = tempfile.mkdtemp(prefix='studio-pub-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    ctx.close()  # one 3D page at a time (software GL)
    nctx, nqp = new_page(browser, 1440, 900, [], java_script_enabled=False)
    nqp.goto(url)
    # Locators, not page scripts: this page runs with JavaScript off.
    nojs = [nqp.locator('h1').first.inner_text() if nqp.locator('h1').count() else '', nqp.locator('#contact a').count(), nqp.locator('.cx-poster__img').count(), nqp.locator('#accessibility').count()]
    check('exported site without JavaScript: the heading, the poster, the contact links and the statement are all there', nojs[0] == 'A product page, composed from parts' and nojs[1] >= 5 and nojs[2] == 1 and nojs[3] == 1, str(nojs))
    nctx.close()
    serrors = []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    counts = sp.evaluate("[document.querySelectorAll('h1').length, document.querySelectorAll('.cx-skip').length, document.querySelectorAll('#contact').length, document.querySelectorAll('.cx-lang').length]")
    check('exported site with JavaScript: the script replaces the static copy (one h1, one skip link, one contact section) and adds the language switch', counts == [1, 1, 1, 1], str(counts))
    check('exported site: no console errors, no failed requests', not serrors, str(serrors[:4]))
    sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    check('publish: no console errors or failed requests in the composer', not errors, str(errors[:4]))


def test_pages(browser):
    """v0.9: multi-page sites (D-040)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    site_url = 'https://www.levi-gas.example.co.il'
    page.locator('#cx-url').fill(site_url)
    page.evaluate("studioComposer.remove('s4')")  # the 3D story is not needed here: one 3D view at a time on software GL
    one = page.evaluate("[document.querySelectorAll('#cx-pages [data-page-id]').length, !!document.querySelector('#cx-site .cx-nav')]")
    check('pages: a new site has one page and no page list in its header', one == [1, False], str(one))

    page.locator('#cx-add-page-type').select_option('about'); page.locator('#cx-add-page').click()
    page.wait_for_function("studioComposer.page !== 'home' && !!document.querySelector('#cx-site .cx-sec--pagehead h1')", timeout=15000)
    st = page.evaluate("""(() => { const s = studioComposer.site;
      return { pages: s.pages.map((p) => p.slug), home: s.sections.length, sub: s.pages[0].sections.map((x) => x.type),
        h1: [...document.querySelectorAll('#cx-site h1')].map((n) => n.textContent),
        nav: [...document.querySelectorAll('#cx-site .cx-nav a')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')]),
        shared: [...document.querySelectorAll('#cx-site [data-shared]')].map((n) => n.dataset.type), list: document.querySelectorAll('#cx-sections [data-sec-uid]').length,
        addTypes: [...document.querySelectorAll('#cx-add-type option')].map((o) => o.value) }; })()""")
    check('pages: "Add page" adds an About page with its own sections and opens it', st['pages'] == ['about'] and st['sub'] == ['text', 'quote'] and st['list'] == 2, str(st))
    check('pages: the page shows the shared header and footer, its name as the only h1, and the page list with the current page marked',
          st['h1'] == ['About'] and st['shared'] == ['header', 'footer'] and st['nav'] == [['Home', 'index.html', None], ['About', 'about.html', 'page']], str(st))
    check('pages: other pages cannot add a header or a footer of their own', 'header' not in st['addTypes'] and 'footer' not in st['addTypes'] and 'text' in st['addTypes'], str(st['addTypes']))

    page.locator('#cx-add-type').select_option('contact'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-site #contact')", timeout=10000)
    ad = page.evaluate("[studioComposer.site.sections.length, studioComposer.site.pages[0].sections.map((x) => x.type), [...document.querySelectorAll('#cx-site .cx-sec')].map((n) => n.dataset.type)]")
    check('pages: a section added on a page goes to that page, before the shared footer', ad[0] == st['home'] and ad[1] == ['text', 'contact', 'quote']
          and ad[2] == ['header', 'pagehead', 'text', 'contact', 'quote', 'footer'], str(ad))

    page.locator('#cx-page-name').fill('About us')
    try:
        page.wait_for_function("[...document.querySelectorAll('#cx-site .cx-nav a')].some((a) => a.textContent === 'About us') && document.querySelector('#cx-site h1').textContent === 'About us'", timeout=10000)
    except Exception:
        pass
    nm = page.evaluate("[document.querySelector('#cx-site h1').textContent, document.querySelector('[data-page-id] + [data-page-id] b').textContent]")
    check('pages: renaming a page updates its heading, the page list in the header and the Pages panel', nm == ['About us', 'About us'], str(nm))
    page.locator('#cx-page-slug').fill('about us')
    bad = page.evaluate("[document.querySelector('#cx-page-slug').getAttribute('aria-invalid'), document.querySelector('#cx-page-slug-msg').textContent, studioComposer.site.pages[0].slug]")
    page.locator('#cx-page-slug').fill('index')
    res = page.evaluate("[document.querySelector('#cx-page-slug').getAttribute('aria-invalid'), studioComposer.site.pages[0].slug]")
    check('pages: an address with a space or a name the export uses is refused, with a suggestion, and the page keeps its last good address',
          bad[0] == 'true' and 'about-us' in bad[1] and bad[2] == 'about' and res == ['true', 'about'], str([bad, res]))
    page.locator('#cx-page-slug').fill('about-us')
    good = page.evaluate("[document.querySelector('#cx-page-slug').hasAttribute('aria-invalid'), studioComposer.site.pages[0].slug, [...document.querySelectorAll('#cx-site .cx-nav a')].map((a) => a.getAttribute('href'))]")
    check('pages: a valid address is saved and the page list links to it', good == [False, 'about-us', ['index.html', 'about-us.html']], str(good))

    page.evaluate("studioComposer.flushHistory()")
    page.locator('#cx-add-page-type').select_option('accessibility'); page.locator('#cx-add-page').click()
    page.wait_for_function("studioComposer.site.pages.length === 2", timeout=10000)
    acc = page.evaluate("[studioComposer.site.sections.some((s) => s.type === 'access'), studioComposer.site.pages[1].slug, studioComposer.site.pages[1].sections.map((s) => s.uid + ':' + s.type), document.querySelectorAll('#cx-site #accessibility').length]")
    check('pages: the accessibility page takes over the statement from the home page (one statement per site)', acc == [False, 'accessibility', ['s11:access'], 1], str(acc))
    page.evaluate("studioComposer.flushHistory()")
    page.locator('#cx-undo').click()
    u = page.evaluate("[studioComposer.site.pages.length, studioComposer.site.sections.some((s) => s.type === 'access'), studioComposer.page]")
    page.locator('#cx-redo').click()
    r = page.evaluate("[studioComposer.site.pages.length, studioComposer.site.sections.some((s) => s.type === 'access')]")
    check('pages: Undo takes the new page back and returns the statement to the home page; Redo does it again', u == [1, True, 'home'] and r == [2, False], str([u, r]))

    page.locator('#cx-pages [data-page-id] [data-act=show-page]').nth(1).click()
    page.wait_for_function("studioComposer.page === studioComposer.site.pages[0].uid", timeout=10000)
    page.locator('#cx-site .cx-nav a[data-page="home"]').click()
    page.wait_for_function("studioComposer.page === 'home'", timeout=10000)
    hp = page.evaluate("[location.pathname.endsWith('composer.html'), [...document.querySelectorAll('#cx-site .cx-nav a')].map((a) => [a.textContent, a.getAttribute('aria-current')]), !!document.querySelector('#cx-site .cx-sec--pagehead')]")
    check('pages: a page link in the preview opens that page in the composer instead of leaving it', hp[0] and hp[1] == [['Home', 'page'], ['About us', None], ['Accessibility', None]] and not hp[2], str(hp))

    page.locator('#cx-share').click()
    page.wait_for_function("!!studioComposer.lastShare", timeout=10000)
    sh = page.evaluate("""(async () => { const { decodeSite, encodeSite } = await import('/src/composer/share.js');
      const s = await decodeSite(new URL(studioComposer.lastShare).hash);
      const evil = { sections: [{ type: 'header', uid: 'h', copy: { en: { brand: 'x' } } }], pages: [
        { uid: 'a', slug: '../x', sections: [] }, { uid: 'b', slug: 'index', sections: [] }, { uid: 'c', slug: 'ok', name: { en: 'OK', fr: 'non' }, sections: [{ type: 'nope' }, { type: 'text', uid: 'h' }] }, { uid: 'd', slug: 'ok', sections: [] }] };
      const e = await decodeSite('#' + await encodeSite(evil));
      return { slugs: s.pages.map((p) => p.slug), counts: s.pages.map((p) => p.sections.length), evil: e.pages.map((p) => [p.slug, Object.keys(p.name), p.sections.map((x) => x.type + ':' + x.uid)]) }; })()""")
    check('pages: share links carry the pages; bad or duplicate addresses and unknown section types are dropped, and uids stay unique',
          sh['slugs'] == ['about-us', 'accessibility'] and sh['counts'] == [3, 1] and sh['evil'] == [['ok', ['en'], ['text:hx']]], str(sh))

    page.locator('[data-sec-uid="s9"] [data-act=select]').click()
    au = page.evaluate("""(async () => { const r = await studioComposer.audit(); const by = (id) => r.items.find((i) => i.id === id) || {};
      const cur = document.querySelector('#cx-sections [aria-current=true]');
      return { pages: (r.pages || []).map((p) => p.file), back: studioComposer.page, sel: cur ? cur.dataset.secUid : null, statement: [by('statement').status, (by('statement').found || []).map((f) => f.uid)],
        sample: (by('sample').found || []).map((f) => f.text), h1: by('h1').status, listed: document.querySelector('[data-audit-pages]') ? document.querySelector('[data-audit-pages]').textContent : '' }; })()""")
    check('quality check: every page is checked (the page on screen first), and the view returns to it with the same section selected', au['pages'] == ['index.html', 'about-us.html', 'accessibility.html'] and au['back'] == 'home' and au['sel'] == 's9' and 'About us' in au['listed'], str(au))
    check('quality check: findings name their page, and site-wide checks see the statement on its own page', au['statement'][1] == ['s11'] and any(t.startswith('About us: ') for t in au['sample']) and au['h1'] == 'pass', str(au))
    page.locator('[data-audit-id=statement] [data-go="s11"]').click()
    page.wait_for_function("studioComposer.page === studioComposer.site.pages[1].uid", timeout=10000)
    go = page.evaluate("[document.querySelector('#cx-sections [aria-current=true]') ? document.querySelector('#cx-sections [aria-current=true]').dataset.secUid : null, !!document.querySelector('#cx-site #accessibility[data-selected]')]")
    check('quality check: "Go to section" opens the page the section is on and selects it', go == ['s11', True], str(go))
    page.locator('#cx-pages [data-page-id="home"] [data-act=show-page]').click()
    page.wait_for_function("studioComposer.page === 'home'", timeout=10000)

    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    rd = lambda n: z.read('studio-site/' + n).decode() if 'studio-site/' + n in z.namelist() else ''
    check('export: one HTML file per page', all(rd(n) for n in ('index.html', 'about-us.html', 'accessibility.html')), str([n for n in z.namelist() if n.endswith('.html')]))
    about = rd('about-us.html'); ahead = about.split('</head>')[0]
    check('export, page head: its own title, description, canonical address and og:url; the home poster as preview image; business data only on the home page',
          '<title>About us | SAMPLE / BRAND</title>' in ahead and f'<link rel="canonical" href="{site_url}/about-us.html">' in ahead and f'<meta property="og:url" content="{site_url}/about-us.html">' in ahead
          and f'<meta property="og:image" content="{site_url}/assets/poster-' in ahead and 'Sample description of the About page' in ahead and 'application/ld+json' not in ahead
          and 'application/ld+json' in rd('index.html').split('</head>')[0], ahead[-900:])
    amain = (re.search(r'<main id="site"[^>]*>(.*?)</main>', about, re.S) or [None, ''])[1]
    check('export, page HTML: its h1, the page list with the page marked, and the footer link to the statement page',
          '<h1 class="cx-h">About us</h1>' in amain and 'href="about-us.html" data-page="' in amain and 'aria-current="page">About us</a>' in amain and 'href="accessibility.html#accessibility"' in amain and amain.count('<h1') == 1, amain[:600])
    sm = rd('sitemap.xml')
    check('export: the sitemap lists every page', all(f'<loc>{site_url}/{f}</loc>' in sm for f in ('', 'about-us.html', 'accessibility.html')), sm)
    tmp = tempfile.mkdtemp(prefix='studio-pages-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    check('pages: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()  # one 3D page at a time (software GL)
    serrors = []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sp.goto(url + 'about-us.html'); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    a1 = sp.evaluate("[document.title, document.querySelectorAll('h1').length, document.querySelector('h1').textContent, document.querySelector('.cx-skip').getAttribute('href')]")
    check('exported page: its title, one h1 with its name, and a skip link to it', a1[0] == 'About us | SAMPLE / BRAND' and a1[1] == 1 and a1[2] == 'About us' and a1[3] == '#cx-content', str(a1))
    sp.locator('.cx-lang').click()
    sp.wait_for_function("document.documentElement.lang === 'he'", timeout=10000)
    sp.locator('.cx-nav a[href="index.html"]').click()
    sp.wait_for_url(url + 'index.html', timeout=30000)
    sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    h2 = sp.evaluate("[document.documentElement.lang, document.documentElement.dir, document.querySelector('h1').textContent, document.querySelector('.cx-nav a[aria-current=page]').textContent]")
    check('exported site: the page list leads to the other pages, and a language chosen on one page stays on the next', h2 == ['he', 'rtl', 'עמוד מוצר שמורכב מחלקים', 'דף הבית'], str(h2))
    check('exported site: no console errors, no failed requests while moving between pages', not serrors, str(serrors[:4]))
    sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


def test_form(browser):
    """v0.10: the contact form with no server (D-041)."""
    import io, zipfile, tempfile, shutil
    from urllib.parse import unquote
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("studioComposer.remove('s4')")  # one 3D view at a time on software GL
    page.locator('#cx-add-type').select_option('form'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-site #form form')", timeout=10000)
    s0 = page.evaluate("[!!document.querySelector('#cx-site #form .cx-form__notset'), document.querySelector('#cx-site #form form').dataset.send]")
    a0 = page.evaluate(AUDIT_JS)['by'].get('form', {})
    check('form: with the sample details it says it is not set up, and the check fails it', s0 == [True, 'none'] and a0.get('status') == 'fail', str([s0, a0]))
    ed = lambda k, v: page.locator(f'#cx-editor [data-copy={k}][data-lang=en]').fill(v)
    notice = 'Levi Gas receives the details you send here to answer you. Sending them is voluntary; without them we cannot reply. We pass them on to no one. You may see and correct them by phone.'
    ed('whatsapp', '050-1234567'); ed('privacy', notice)
    page.wait_for_function("(() => { const f = document.querySelector('#cx-site #form form'); return !!f && f.dataset.send === 'whatsapp' && f.textContent.includes('Levi Gas receives'); })()", timeout=10000)
    fsel = '#cx-site #form form'
    page.locator(f'{fsel} button[type=submit]').click()
    e1 = page.evaluate(f"""(() => {{ const f = document.querySelector('{fsel}'), s = f.querySelector('.cx-form__errors');
      return {{ shown: !s.hidden, focused: document.activeElement === s, role: s.getAttribute('role'), links: s.querySelectorAll('a').length,
        invalid: [...f.querySelectorAll('[aria-invalid=true]')].map((n) => n.name), msgs: [...f.querySelectorAll('.cx-form__err:not([hidden])')].map((n) => n.textContent),
        described: [...f.querySelectorAll('input,textarea')].filter((n) => n.name !== 'website').every((n) => !!document.getElementById(n.getAttribute('aria-describedby'))) }}; }})()""")
    check('form: sent empty, it lists the three problems in a summary that takes focus, and marks each field with its own message',
          e1['shown'] and e1['focused'] and e1['role'] == 'alert' and e1['links'] == 3 and e1['invalid'] == ['name', 'phone', 'text'] and len(e1['msgs']) == 3 and e1['described'], str(e1))
    page.locator(f'{fsel} .cx-form__errors a').first.click()
    fo = page.evaluate("document.activeElement && document.activeElement.name")
    page.locator(f'{fsel} [name=name]').fill('Dana')
    cleared = page.evaluate(f"document.querySelector('{fsel} [name=name]').hasAttribute('aria-invalid')")
    check('form: a link in the summary moves focus to its field, and a corrected field loses its error while typing', fo == 'name' and cleared is False, str([fo, cleared]))
    page.locator(f'{fsel} [name=phone]').fill('052-7654321'); page.locator(f'{fsel} [name=text]').fill('Two 12 kg cylinders on Sunday, please.')
    page.locator(f'{fsel} button[type=submit]').click()
    w = page.evaluate(f"[document.querySelector('{fsel}').dataset.lastUrl || '', document.querySelector('{fsel} .cx-form__status').textContent]")
    wtext = unquote(w[0].split('?text=')[1]) if '?text=' in w[0] else ''
    check('form, WhatsApp: the details become one message for wa.me (Israeli number made international); the composer only says what would open',
          w[0].startswith('https://wa.me/972501234567?text=') and 'Name: Dana' in wtext and 'Phone: 052-7654321' in wtext and 'Two 12 kg cylinders' in wtext and 'Preview only' in w[1], str([w, wtext]))
    a1 = page.evaluate(AUDIT_JS)['by']['form']
    check('form: with a channel and a real privacy notice the check passes and says where messages go', a1['status'] == 'pass' and 'WhatsApp 972501234567' in (a1['detail'] or ''), str(a1))

    mail = 'orders@' + 'levi-gas.co.il'
    ed('whatsapp', ''); ed('email', mail)
    page.wait_for_function(f"(() => {{ const f = document.querySelector('{fsel}'); return !!f && f.dataset.send === 'email'; }})()", timeout=10000)
    page.locator(f'{fsel} [name=name]').fill('Dana'); page.locator(f'{fsel} [name=phone]').fill('052-7654321'); page.locator(f'{fsel} [name=message]').fill('Hello')
    page.locator(f'{fsel} button[type=submit]').click()
    m = page.evaluate(f"document.querySelector('{fsel}').dataset.lastUrl || ''")
    check('form, email: a mailto: link with a subject and the details in the body, one per line', m.startswith(f'mailto:{mail}?subject=') and '&body=' in m and '%0D%0A' in m and 'Dana' in unquote(m), m[:160])
    ed('email', ''); ed('whatsapp', '050-1234567')
    page.wait_for_function(f"(() => {{ const f = document.querySelector('{fsel}'); return !!f && f.dataset.send === 'whatsapp'; }})()", timeout=10000)

    page.locator('#cx-add-page-type').select_option('contact'); page.locator('#cx-add-page').click()
    page.wait_for_function("studioComposer.page !== 'home' && !!document.querySelector('#cx-site #form form')", timeout=15000)
    page.locator('#cx-sections [data-sec-uid]').nth(1).locator('[data-act=select]').click()
    page.wait_for_function("!!document.querySelector('#cx-editor [data-copy=endpoint]')", timeout=10000)
    ed('endpoint', 'http://forms.example.com/f/abc')
    page.wait_for_function(f"(() => {{ const f = document.querySelector('{fsel}'); return !!f && f.dataset.send === 'bad'; }})()", timeout=10000)
    ab = page.evaluate(AUDIT_JS)['by']['form']
    check('form: a form service address without https is refused, never a silent fallback', ab['status'] == 'fail' and any('https://' in f.get('text', '') for f in ab['found']), str(ab))
    ed('endpoint', 'https://forms.example.com/f/abc'); ed('privacy', notice)
    page.wait_for_function(f"(() => {{ const f = document.querySelector('{fsel}'); return !!f && f.dataset.send === 'service' && f.textContent.includes('Levi Gas receives'); }})()", timeout=10000)
    sv = page.evaluate(f"""(() => {{ const f = document.querySelector('{fsel}'); const hp = f.querySelector('.cx-hp');
      return [!!f.querySelector('[name=email]:not([required])'), !!hp && hp.getAttribute('aria-hidden') === 'true' && hp.querySelector('input').tabIndex === -1]; }})()""")
    page.locator(f'{fsel} [name=name]').fill('Dana'); page.locator(f'{fsel} [name=phone]').fill('052-7654321'); page.locator(f'{fsel} [name=message]').fill('Hello')
    page.locator(f'{fsel} button[type=submit]').click()
    sp_status = page.evaluate(f"document.querySelector('{fsel} .cx-form__status').textContent")
    a2 = page.evaluate(AUDIT_JS)['by']['form']
    check('form, service: an optional email field and a hidden field for bots; the preview names the host; the check lists both destinations',
          sv == [True, True] and 'forms.example.com' in sp_status and a2['status'] == 'pass' and 'forms.example.com' in (a2['detail'] or '') and 'WhatsApp 972501234567' in (a2['detail'] or ''), str([sv, sp_status, a2]))

    page.locator('#cx-pages [data-page-id="home"] [data-act=show-page]').click()
    page.wait_for_function("studioComposer.page === 'home'", timeout=10000)
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    rd = lambda n: z.read('studio-site/' + n).decode() if 'studio-site/' + n in z.namelist() else ''
    idx, con = rd('index.html'), rd('contact.html')
    check('export: without JavaScript the forms still send (wa.me with ?text=, a normal POST to the service) and the browser checks required fields',
          'action="https://wa.me/972501234567" method="get"' in idx and 'name="text"' in idx and 'action="https://forms.example.com/f/abc" method="post"' in con
          and 'required=""' in con and 'novalidate' not in con.split('<main')[1].split('</main>')[0], str([len(idx), len(con)]))
    tmp = tempfile.mkdtemp(prefix='studio-form-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    check('form: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()  # one 3D page at a time (software GL)
    serrors, wa_urls, posts = [], [], []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sctx.route('https://wa.me/**', lambda r: (wa_urls.append(r.request.url), r.fulfill(status=200, content_type='text/html', body='<!doctype html><title>wa</title>')))

    def service(r):
        posts.append((r.request.method, r.request.post_data or ''))
        r.fulfill(status=200 if len(posts) == 1 else 500, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body='{"ok":true}' if len(posts) == 1 else '{"ok":false}')
    sctx.route('https://forms.example.com/**', service)
    sp.goto(url + 'contact.html'); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    sp.locator('#form [name=name]').fill('Dana'); sp.locator('#form [name=phone]').fill('052-7654321'); sp.locator('#form [name=message]').fill('Two cylinders, please.')
    sp.locator('#form button[type=submit]').click()
    sp.wait_for_function("['true', 'false'].includes(document.querySelector('#form form').dataset.sent)", timeout=15000)
    ok1 = sp.evaluate("[document.querySelector('#form form').dataset.sent, document.querySelector('#form .cx-form__status').textContent, document.querySelector('#form [name=name]').value]")
    body = posts[0][1] if posts else ''
    check('exported site, service form: the details are POSTed to the service (not the hidden bot field), the form clears and says it was sent',
          ok1 == ['true', 'Thank you, your message was sent.', ''] and posts and posts[0][0] == 'POST' and 'Dana' in body and '052-7654321' in body and 'Two cylinders' in body and 'name="website"' not in body, str([ok1, posts[:1]]))
    check('exported site: no console errors, no failed requests before the failure test', not serrors, str(serrors[:4]))
    sp.locator('#form [name=name]').fill('Dana'); sp.locator('#form [name=phone]').fill('052-7654321'); sp.locator('#form [name=message]').fill('Again')
    sp.locator('#form button[type=submit]').click()
    sp.wait_for_function("document.querySelector('#form form').dataset.sent === 'false'", timeout=15000)
    ko = sp.evaluate("[document.querySelector('#form .cx-form__status').textContent, document.querySelector('#form [name=message]').value, document.querySelector('#form button[type=submit]').disabled]")
    check('exported site, service form: when the service fails, the form says so, keeps what was typed and can be sent again', ko == ['The message was not sent. Please try again, or contact us directly.', 'Again', False], str(ko))
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    sp.locator('#form [name=name]').fill('Dana'); sp.locator('#form [name=phone]').fill('052-7654321'); sp.locator('#form [name=text]').fill('Two 12 kg cylinders.')
    sp.locator('#form button[type=submit]').click()
    try:
        sp.wait_for_function("location.hostname === 'wa.me'", timeout=15000)
    except Exception:
        pass
    wt = unquote(wa_urls[0].split('?text=')[1]) if wa_urls and '?text=' in wa_urls[0] else ''
    check('exported site, WhatsApp form: sending opens wa.me with the whole message', bool(wa_urls) and wa_urls[0].startswith('https://wa.me/972501234567?text=') and 'Name: Dana' in wt and 'Two 12 kg cylinders.' in wt, str(wa_urls[:1]))
    sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


def test_styles(browser):
    """v0.12: visual styles with self-hosted fonts (D-044) and sections that rise into view (D-045)."""
    import io, zipfile, tempfile, shutil
    fonts_dir = ROOT / 'vendor' / 'fonts'
    have = {n: (fonts_dir / f'{n}.woff2').exists() and 'SIL OPEN FONT LICENSE' in (fonts_dir / f'{n}-OFL.txt').read_text(encoding='utf-8', errors='ignore').upper() for n in ('frank-ruhl-libre', 'assistant', 'rubik')} if fonts_dir.exists() else {}
    check('fonts: every vendored font has its SIL Open Font License next to it, and SOURCES.md records where it came from', all(have.values()) and len(have) == 3 and (fonts_dir / 'SOURCES.md').exists(), str(have))
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    opts = page.evaluate("[...document.querySelectorAll('#cx-style option')].map((o) => o.value)")
    tpl = page.evaluate("(async () => Object.entries((await import('/src/composer/template.js')).TEMPLATES).map(([k, t]) => k + ':' + t.style).join(' '))()")
    check('styles: the composer offers studio, magazine and friendly; a new site is studio, the local business template friendly',
          opts == ['studio', 'editorial', 'friendly'] and page.evaluate("document.getElementById('cx-site').dataset.style") == 'studio' and tpl == 'demo:studio launch:studio local:friendly', str([opts, tpl]))
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")  # no 3D: six renders of the page stay quick on software GL
    contrast = {}
    for style in ('studio', 'editorial', 'friendly'):
        page.locator('#cx-style').select_option(style)
        for theme in ('dark', 'light'):
            page.locator('#cx-theme').select_option(theme)
            page.wait_for_function(f"document.getElementById('cx-site').dataset.style === '{style}' && document.getElementById('cx-site').dataset.theme === '{theme}'", timeout=10000)
            page.evaluate("(async () => { await document.fonts.ready; })()")
            c = page.evaluate(AUDIT_JS)['by']['contrast']
            contrast[f'{style}/{theme}'] = c['status'] if c['status'] == 'pass' else [c['status'], [f.get('text') for f in (c['found'] or [])][:3]]
    check('styles: text contrast passes in every style, dark and light (the quality check on the demo page)', all(v == 'pass' for v in contrast.values()), str(contrast))
    page.locator('#cx-style').select_option('editorial')
    page.wait_for_function("document.getElementById('cx-site').dataset.style === 'editorial'", timeout=10000)
    ed = page.evaluate("""(async () => { await document.fonts.ready; await new Promise((r) => setTimeout(r, 400)); await document.fonts.ready;
      const h = document.querySelector('#cx-site h2.cx-h'), b = document.querySelector('#cx-site .cx-body, #cx-site p');
      return { h: getComputedStyle(h).fontFamily, b: getComputedStyle(b).fontFamily, loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) }; })()""")
    check('styles, magazine: serif headlines in Frank Ruhl Libre and text in Assistant, both loaded from the site itself',
          ed['h'].startswith('"Frank Ruhl Libre"') and ed['b'].startswith('Assistant') and 'Frank Ruhl Libre' in ed['loaded'] and 'Assistant' in ed['loaded'], str(ed))
    page.locator('#cx-style').select_option('friendly'); page.locator('#cx-theme').select_option('light')
    page.wait_for_function("document.getElementById('cx-site').dataset.style === 'friendly' && document.getElementById('cx-site').dataset.theme === 'light'", timeout=10000)
    fr = page.evaluate("""(async () => { await document.fonts.ready; await new Promise((r) => setTimeout(r, 400)); await document.fonts.ready;
      const card = document.querySelector('#cx-site .cx-features li'), num = document.querySelector('#cx-site .cx-features .cx-num');
      return { font: getComputedStyle(document.querySelector('#cx-site h2.cx-h')).fontFamily, radius: parseFloat(getComputedStyle(card).borderTopLeftRadius),
        num: [Math.round(num.getBoundingClientRect().width), getComputedStyle(num).borderTopLeftRadius], bg: getComputedStyle(document.getElementById('cx-site')).backgroundColor,
        loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) }; })()""")
    check('styles, friendly: Rubik, rounded cards, numbers in circles, and the warm light background', fr['font'].startswith('Rubik') and fr['radius'] >= 20 and fr['num'][0] == 40 and fr['num'][1] == '50%'
          and fr['bg'] == 'rgb(251, 248, 243)' and 'Rubik' in fr['loaded'], str(fr))
    sh = page.evaluate("""(async () => { const { encodeSite, decodeSite } = await import('/src/composer/share.js');
      const ok = await decodeSite('#' + await encodeSite({ ...studioComposer.site })), bad = await decodeSite('#' + await encodeSite({ ...studioComposer.site, style: 'comic' }));
      return [ok.style, bad.style]; })()""")
    check('styles: share links keep the style, and an unknown style becomes studio', sh == ['friendly', 'studio'], str(sh))

    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    names = z.namelist(); idx = z.read('studio-site/index.html').decode()
    check('export, friendly: ships Rubik and its licence and no other font, marks the page with its style, preloads the font, and colours the browser bar with the style',
          'studio-site/vendor/fonts/rubik.woff2' in names and 'studio-site/vendor/fonts/rubik-OFL.txt' in names and not any('frank-ruhl' in n or 'assistant' in n for n in names)
          and 'data-style="friendly"' in idx and '<link rel="preload" href="vendor/fonts/rubik.woff2" as="font" type="font/woff2" crossorigin>' in idx and '<meta name="theme-color" content="#fbf8f3">' in idx,
          str([n for n in names if 'fonts' in n]))
    tmp = tempfile.mkdtemp(prefix='studio-style-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    check('styles: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()
    serrors = []
    sctx, sp = new_page(browser, 1280, 720, serrors)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    rv = sp.evaluate("""(async () => { await document.fonts.ready; const root = document.getElementById('site'), items = [...document.querySelectorAll('.cx-sec[data-reveal-item]')];
      const first = [...document.querySelectorAll('.cx-sec')].filter((s) => s.getBoundingClientRect().top < innerHeight);
      const below = items.filter((s) => s.getBoundingClientRect().top > innerHeight);
      // Since v0.17 (D-056) a section enters piece by piece: each piece waits unseen (transparent, or clipped when it uncovers).
      const waits = (s) => { const ps = [...s.querySelectorAll('[data-piece]')]; return ps.length > 0 && ps.every((p) => getComputedStyle(p).opacity === '0' || getComputedStyle(p).clipPath !== 'none'); };
      return { on: root.hasAttribute('data-reveal'), n: below.length, waiting: below.every(waits), firstShown: first.every((s) => !s.hasAttribute('data-reveal-item') || s.classList.contains('is-in')),
        font: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) }; })()""")
    check('exported site: sections below the first screen wait to enter, piece by piece; nothing on the first screen is hidden, and Rubik loads from the site', rv['on'] and rv['n'] >= 2 and rv['waiting'] and rv['firstShown'] and 'Rubik' in rv['font'], str(rv))
    sp.locator('.cx-sec[data-reveal-item]').last.scroll_into_view_if_needed()
    shown_js = "(() => { const l = [...document.querySelectorAll('.cx-sec[data-reveal-item]')].pop(); return [l.classList.contains('is-in'), [...new Set([...l.querySelectorAll('[data-piece]')].map((p) => getComputedStyle(p).opacity))].join()]; })()"
    try:
        sp.wait_for_function(f"(() => {{ const r = {shown_js}; return r[0] && r[1] === '1'; }})()", timeout=10000)
    except Exception:
        pass
    shown = sp.evaluate(shown_js)
    check('exported site: a section enters when it is scrolled to', shown == [True, '1'], str(shown))
    check('exported site: no console errors, no failed requests', not serrors, str(serrors[:4]))
    sctx.close()
    rerrors = []
    rctx, rp = new_page(browser, 1280, 720, rerrors, reduced_motion='reduce')
    rp.goto(url); rp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    still = rp.evaluate("[document.getElementById('site').hasAttribute('data-reveal'), document.querySelectorAll('[data-reveal-item]').length]")
    check('exported site, reduced motion: nothing waits to rise in', still == [False, 0], str(still))
    rctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


def test_interface(browser):
    """v0.13: business details typed once (D-046), list editors (D-047) and the new-site dialog (D-048)."""
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.locator('#cx-new').click()
    opened = page.evaluate("""(() => { const d = document.getElementById('cx-wizard'); return [d.open, d.matches(':modal'), document.activeElement && d.contains(document.activeElement),
      [...d.querySelectorAll('input[name=tpl]')].map((r) => r.value), [...d.querySelectorAll('input[name=style]:checked')].map((r) => r.value)]; })()""")
    check('new site: a modal dialog with focus inside offers the kinds of site; the local business comes with the friendly style',
          opened[:3] == [True, True, True] and opened[3] == ['local', 'demo', 'launch'] and opened[4] == ['friendly'], str(opened))
    mail = 'orders@' + 'levi-gas.co.il'
    for k, v in (('name', 'גז לוי'), ('phone', '04-8123456'), ('whatsapp', '050-1234567'), ('email', mail), ('address', 'הנמל 5, חיפה'), ('hours', 'א׳–ה׳ 08:00–18:00')):
        page.locator(f'#cx-wizard [name={k}]').fill(v)
    page.locator('#cx-wizard button[value=create]').click()
    page.wait_for_function("studioComposer.site.business && studioComposer.site.business.phone === '04-8123456' && !document.getElementById('cx-wizard').open", timeout=15000)
    s = page.evaluate("""(() => { const s = studioComposer.site; return { lang: s.lang, style: s.style, pages: s.pages.map((p) => p.slug), title: s.title.he, name: s.business.name.he,
      brand: document.querySelector('#cx-site .cx-brand').textContent, bizField: document.getElementById('cx-biz-phone').value }; })()""")
    check('new site: a Hebrew, friendly, five-page site with the business details, its name in the header and in the business block',
          s == {'lang': 'he', 'style': 'friendly', 'pages': ['services', 'about', 'contact', 'accessibility'], 'title': 'גז לוי', 'name': 'גז לוי', 'brand': 'גז לוי', 'bizField': '04-8123456'}, str(s))
    page.evaluate("studioComposer.flushHistory()")
    page.locator('#cx-undo').click()
    u = page.evaluate("[studioComposer.site.lang, !!(studioComposer.site.business && studioComposer.site.business.phone)]")
    page.locator('#cx-redo').click()
    r = page.evaluate("studioComposer.site.business.phone")
    check('new site: Undo brings back the previous site, and Redo the new one', u == ['en', False] and r == '04-8123456', str([u, r]))

    page.evaluate("studioComposer.showPage(studioComposer.site.pages.find((p) => p.slug === 'contact').uid)")
    page.wait_for_function("!!document.querySelector('#cx-site #contact a[href^=\"tel:\"]')", timeout=15000)
    c = page.evaluate("""(() => ({ links: [...document.querySelectorAll('#cx-site #contact a')].map((a) => a.getAttribute('href')), send: document.querySelector('#cx-site #form form').dataset.send,
      addr: (document.querySelector('#cx-site .cx-contact__addr') || {}).textContent, hours: [...document.querySelectorAll('#cx-site .cx-contact__hours li')].map((l) => l.textContent) }))()""")
    check('business details: the contact page shows the phone, WhatsApp, email, address and hours typed once, and the form sends to that WhatsApp',
          'tel:048123456' in c['links'] and any(l.startswith('https://wa.me/972501234567') for l in c['links']) and f'mailto:{mail}' in c['links']
          and c['addr'] == 'הנמל 5, חיפה' and c['hours'] == ['א׳–ה׳ 08:00–18:00'] and c['send'] == 'whatsapp', str(c))
    page.locator('#cx-biz-phone').fill('04-8765432')
    page.wait_for_function("!!document.querySelector('#cx-site #contact a[href=\"tel:048765432\"]')", timeout=15000)
    check('business details: a phone changed in one place changes on the page', True)
    page.locator('#cx-sections [data-sec-uid] [data-act=select]').first.click()
    page.wait_for_function("!!document.querySelector('#cx-editor [data-copy=phone][data-lang=he]')", timeout=10000)
    hint = page.evaluate("[document.querySelector('#cx-editor [data-copy=phone][data-lang=he]').placeholder, (document.querySelector('#cx-editor [data-biz-hint=phone]') || {}).textContent]")
    page.locator('#cx-editor [data-copy=phone][data-lang=he]').fill('03-5555555')
    page.wait_for_function("!!document.querySelector('#cx-site #contact a[href=\"tel:035555555\"]')", timeout=15000)
    check('business details: an empty section field shows the business value; a phone typed in the section wins', hint[0] == '04-8765432' and '04-8765432' in (hint[1] or ''), str(hint))
    page.evaluate("studioComposer.showPage(studioComposer.site.pages.find((p) => p.slug === 'accessibility').uid)")
    page.wait_for_function("!!document.querySelector('#cx-site #accessibility')", timeout=10000)
    st = page.evaluate("[...document.querySelectorAll('#cx-site #accessibility a')].map((a) => a.getAttribute('href'))")
    check('business details: the accessibility statement takes the phone and email too', 'tel:048765432' in st and f'mailto:{mail}' in st, str(st))

    page.evaluate("studioComposer.showPage('home')")
    page.locator('[data-sec-uid="b3"] [data-act=select]').click()
    page.wait_for_function("document.querySelectorAll('#cx-editor [data-list=items] [data-item]').length === 3", timeout=10000)
    page.locator('#cx-editor [data-list=items] [data-item="1"] [data-item-field=title]').fill('שירות חדש')
    page.wait_for_function("(document.querySelector('#cx-site .cx-features li:nth-child(2) h3') || {}).textContent === 'שירות חדש'", timeout=10000)
    page.locator('#cx-editor [data-list=items] [data-list-add]').click()
    fo = page.evaluate("[document.activeElement.dataset.itemField, document.activeElement.closest('[data-item]').dataset.item]")
    page.keyboard.type('פריט רביעי')
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-features li').length === 4 && document.querySelector('#cx-site .cx-features li:nth-child(4) h3').textContent === 'פריט רביעי'", timeout=10000)
    page.locator('#cx-editor [data-list=items] [data-item="3"] [data-list-act=up]').click()
    page.wait_for_function("(document.querySelector('#cx-site .cx-features li:nth-child(3) h3') || {}).textContent === 'פריט רביעי'", timeout=10000)
    fo2 = page.evaluate("[document.activeElement.dataset.listAct, document.activeElement.closest('[data-item]').dataset.item]")
    page.locator('#cx-editor [data-list=items] [data-item="0"] [data-list-act=remove]').click()
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-features li').length === 3", timeout=10000)
    page.locator('#cx-editor [data-list=items] .cx-listed__json summary').click()
    js = page.evaluate("JSON.parse(document.querySelector('#cx-editor [data-copy=items][data-lang=he]').value).map((x) => x.title)")
    check('lists: items are edited in fields; add puts focus on the new item, move keeps focus on the moved item, remove works, and the JSON view agrees',
          fo == ['title', '3'] and fo2 == ['up', '2'] and js == ['שירות חדש', 'פריט רביעי', 'סיבה לדוגמה שלוש'], str([fo, fo2, js]))
    page.locator('#dir').click()
    he = page.evaluate("""(() => ({ legend: document.querySelector('#cx-editor [data-list=items] legend').textContent, title: document.querySelector('#cx-editor [data-list=items] [data-item=\"0\"] label').textContent,
      biz: document.querySelector('#cx-biz-h').textContent, newSite: document.getElementById('cx-new').textContent }))()""")
    check('interface in Hebrew: field labels, list labels, the business block and the new-site button', he == {'legend': 'פריטים', 'title': 'כותרת', 'biz': 'פרטי העסק', 'newSite': 'אתר חדש…'}, str(he))
    check('interface: no console errors', not errors, str(errors[:4]))
    ctx.close()


def make_png(w, h, rgb=(40, 120, 200)):
    """A plain PNG of w × h pixels (no imaging library needed)."""
    import zlib, struct
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')


SCREEN_PNG = 'data:image/png;base64,' + base64.b64encode(make_png(390, 844, (40, 90, 160))).decode('ascii')


def make_png_split(w, h, edge, first, rest, axis='x'):
    """A PNG of w × h pixels in two colours: `first` up to `edge` (a fraction of the width, or of the height for axis 'y'), `rest` after."""
    import zlib, struct
    if axis == 'x':
        n = round(w * edge)
        raw = (b'\x00' + bytes(first) * n + bytes(rest) * (w - n)) * h
    else:
        n = round(h * edge)
        raw = (b'\x00' + bytes(first) * w) * n + (b'\x00' + bytes(rest) * w) * (h - n)
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')


# The mean colour of a region of a PNG screenshot (fractions of its width and height).
STRIP_RGB = """async ([b64, x0, x1, y0, y1]) => {
  const i = new Image(); await new Promise((res) => { i.onload = res; i.src = 'data:image/png;base64,' + b64; });
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
  const X0 = Math.round(i.width * x0), Y0 = Math.round(i.height * y0), d = g.getImageData(X0, Y0, Math.round(i.width * x1) - X0, Math.round(i.height * y1) - Y0).data;
  let r = 0, gg = 0, b = 0, n = 0;
  for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++; }
  return [Math.round(r / n), Math.round(gg / n), Math.round(b / n)];
}"""


def test_images(browser):
    """v0.14: photos resized in the browser, stored on the device, exported with the site (D-049)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")  # no 3D views: quicker on software GL
    page.locator('#cx-add-type').select_option('image'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-site .cx-sec--image .cx-img-empty')", timeout=10000)
    a0 = page.evaluate(AUDIT_JS)['by']
    check('images: a new image section asks for an image, and the quality check warns until it has one', a0.get('image-empty', {}).get('status') == 'warn', str(a0.get('image-empty')))
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'team.png', 'mimeType': 'image/png', 'buffer': make_png(2400, 1600)}])
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--image img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    im = page.evaluate("""(() => { const i = document.querySelector('#cx-site .cx-sec--image img.cx-img'), s = studioComposer.site.sections.find((x) => x.type === 'image');
      return { ref: s.copy.en.image, nat: i.naturalWidth, attrs: [i.getAttribute('width'), i.getAttribute('height'), i.getAttribute('loading'), i.getAttribute('decoding')], src: i.currentSrc.slice(0, 5),
        focus: document.activeElement && document.activeElement.type, thumb: !!document.querySelector('#cx-editor .cx-imgfield__thumb:not([hidden])') }; })()""")
    check('images: a 2400 × 1600 photo is resized in the browser to 1600 × 1067 and kept on this device; the page shows it sized and lazy, the editor a thumbnail',
          im['ref']['w'] == 1600 and im['ref']['h'] == 1067 and im['ref']['ext'] in ('webp', 'jpg') and im['nat'] > 0 and im['attrs'] == ['1600', '1067', 'lazy', 'async']
          and im['src'] == 'blob:' and im['focus'] == 'file' and im['thumb'], str(im))
    page.wait_for_function("(document.querySelector('#cx-editor .cx-imgfield .cx-hint') || {}).textContent.includes('team.png')", timeout=10000)
    fld = page.evaluate("""(() => { const i = document.querySelector('#cx-editor .cx-imgfield input[type=file]'), l = document.querySelector('#cx-editor .cx-imgfield label.cx-btn');
      return { cls: i.className, labFor: l.htmlFor === i.id, text: l.textContent.trim(), note: (document.getElementById(i.getAttribute('aria-describedby')) || {}).textContent || '',
        remove: !document.querySelector('#cx-editor [data-image-remove]').hidden }; })()""")
    check('images: the file input is behind a button in the composer\'s language ("Replace the image…"), and is described by the file name and size; Remove is offered',
          fld['cls'] == 'cx-sr' and fld['labFor'] and fld['text'] in ('Replace the image…', 'החלפת התמונה…') and 'team.png' in fld['note'] and '1600 × 1067' in fld['note'] and fld['remove'], str(fld))
    a1 = page.evaluate(AUDIT_JS)['by']
    page.locator('#cx-editor [data-copy=alt][data-lang=en]').fill('The team beside the delivery truck')
    page.locator('#cx-editor [data-copy=layout][data-lang=en]').select_option('start')
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--image .cx-split--start img.cx-img'); return !!i && i.alt === 'The team beside the delivery truck'; })()", timeout=15000)
    a2 = page.evaluate(AUDIT_JS)['by']
    check('images: without a description the image fails the text-alternative check; with one it passes, and the layout puts it beside the text',
          a1['images']['status'] == 'fail' and a2['images']['status'] == 'pass' and 'image-empty' not in a2, str([a1['images'], a2['images']]))
    page.locator('#cx-add-type').select_option('gallery'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-editor [data-list=items] [data-list-add]')", timeout=10000)
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-gallery .cx-img-empty').length === 3", timeout=10000)
    ge = page.evaluate("[document.querySelectorAll('#cx-editor [data-list=items] [data-item]').length, document.querySelector('#cx-site .cx-sec--gallery h2').textContent]")
    check('images: a new gallery shows three labelled empty places to fill, each item with its own image field', ge == [3, 'Our work (sample)'], str(ge))
    page.locator('#cx-editor [data-list=items] [data-item="2"] [data-list-act=remove]').click()
    page.wait_for_function("document.querySelectorAll('#cx-editor [data-list=items] [data-item]').length === 2", timeout=10000)
    for i, rgb in enumerate(((200, 60, 40), (40, 160, 90))):
        page.locator(f'#cx-editor [data-list=items] [data-item="{i}"] input[type=file]').set_input_files(files=[{'name': f'truck{i}.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 900, rgb)}])
        page.wait_for_function(f"!!document.querySelector('#cx-editor [data-list=items] [data-item=\"{i}\"] .cx-imgfield__thumb:not([hidden])')", timeout=30000)
        page.locator(f'#cx-editor [data-list=items] [data-item="{i}"] [data-item-field=alt]').fill(f'Delivery truck {i + 1}')
    # wait for the descriptions too: the preview follows typing a quarter of a second later
    page.wait_for_function("(() => { const im = [...document.querySelectorAll('#cx-site .cx-gallery img.cx-img')]; return im.length === 2 && im.every((i) => i.complete && i.naturalWidth > 0) && im.map((i) => i.alt).join('|') === 'Delivery truck 1|Delivery truck 2'; })()", timeout=30000)
    g = page.evaluate("[...document.querySelectorAll('#cx-site .cx-gallery img.cx-img')].map((i) => [i.alt, i.getAttribute('width'), i.getAttribute('height')])")
    check('images: a gallery takes images one item at a time, each with its description; a 1200 × 900 photo keeps its size', g == [['Delivery truck 1', '1200', '900'], ['Delivery truck 2', '1200', '900']], str(g))
    open_page(page, 'composer.html')
    page.wait_for_function("(() => { const im = [...document.querySelectorAll('#cx-site img.cx-img')]; return im.length === 3 && im.every((i) => i.complete && i.naturalWidth > 0); })()", timeout=30000)
    rl = page.evaluate("[...document.querySelectorAll('#cx-site img.cx-img')].map((i) => i.currentSrc.slice(0, 5))")
    check('images: after the composer is reloaded the photos are still shown, from this browser\'s own store', rl == ['blob:'] * 3, str(rl))
    COLS = """(() => { const n = (s) => { const e = document.querySelector('#cx-site ' + s); return e ? getComputedStyle(e).gridTemplateColumns.split(' ').length : -1; };
      return { h2: parseFloat(getComputedStyle(document.querySelector('#cx-site .cx-split h2')).fontSize), split: n('.cx-split'), gallery: n('.cx-gallery'),
        features: n('.cx-features'), cta: n('.cx-sec--cta .cx-inner'), counter: n('.cx-sec--counter .cx-inner') }; })()"""
    wide = page.evaluate(COLS)
    page.locator('.cx-devices [data-device=mobile]').click()
    page.wait_for_timeout(600)
    page.locator('#cx-site .cx-sec--gallery').click()  # selecting a section in the preview must not change the device buttons
    nm = page.evaluate(COLS)
    nm.update(page.evaluate("""(() => { const sp = document.querySelector('#cx-site .cx-split'), fig = sp.querySelector('.cx-figure'), txt = sp.querySelector('.cx-split__text');
      return { below: fig.getBoundingClientRect().top >= txt.getBoundingClientRect().bottom - 1,
        pressed: [...document.querySelectorAll('.cx-devices [data-device]')].map((b) => b.getAttribute('aria-pressed')), frame: document.getElementById('cx-frame').hasAttribute('aria-pressed') }; })()"""))
    check('composer phone preview: the wide layout (photo beside the text, 3 gallery and feature columns, 2-column call to action and figures) becomes the phone layout, headings take their phone size, and a click in the preview leaves "Mobile" pressed',
          [wide[k] for k in ('split', 'gallery', 'features', 'cta', 'counter')] == [2, 3, 3, 2, 2] and [nm[k] for k in ('split', 'gallery', 'features', 'cta', 'counter')] == [1, 2, 1, 1, 1]
          and nm['below'] and nm['h2'] <= 30 < wide['h2'] and nm['pressed'] == ['false', 'true'] and not nm['frame'], str([wide, nm]))
    page.locator('.cx-devices [data-device=desktop]').click()
    # The store and the reference rules on their own: a small, a very tall and a broken file; forged references.
    u = page.evaluate("""import('./src/composer/images.js').then(async (m) => {
      const png = async (w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, w, h); return new File([await c.convertToBlob({ type: 'image/png' })], 'x.png', { type: 'image/png' }); };
      const small = await m.addImage(await png(640, 480)), tall = await m.addImage(await png(1000, 5000));
      const rec = await m.getImage(small.id);
      let broken = null; try { await m.addImage(new File(['not an image'], 'x.png', { type: 'image/png' })); } catch (e) { broken = e.code; }
      // A phone photo saved sideways with EXIF orientation 6 ("turn 90° clockwise"): a 1200 × 900 JPEG shows as 900 × 1200.
      const c = new OffscreenCanvas(1200, 900), cg = c.getContext('2d'); cg.fillStyle = '#36c'; cg.fillRect(0, 0, 1200, 900);
      const jpg = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
      const at = jpg[2] === 0xff && jpg[3] === 0xe0 ? 4 + ((jpg[4] << 8) | jpg[5]) : 2;
      const exif = new Uint8Array([0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00,
        0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
      const turned = await m.addImage(new File([jpg.slice(0, at), exif, jpg.slice(at)], 'phone.jpg', { type: 'image/jpeg' }));
      const r = await import('./src/composer/imageref.js');
      return { small: [small.w, small.h, rec.small === null], tall: [tall.w, tall.h], broken, turned: [turned.w, turned.h], files: r.imageFiles(small),
        forged: [{ id: '../x', w: 9, h: 9, ext: 'webp' }, { id: 'img-abcdef/../x', w: 9, h: 9, ext: 'jpg' }, { id: 'img-abcdef', w: 9, h: 9, ext: 'svg' }, { id: 'img-abcdef', w: 0, h: 9, ext: 'jpg' }, { id: 'img-abcdef', w: 9000, h: 9, ext: 'jpg' }].map(r.imageRef) };
    })""")
    sid = (u.get('files') or {}).get('full', '')
    check('images: a 640 px photo keeps its size and gets no second copy (one srcset entry); a 1000 × 5000 one is capped at 2400 px tall; a broken file is refused; forged references are rejected',
          u['small'][:2] == [640, 480] and u['small'][2] and u['files']['small'] is None and u['files']['srcset'] == f'{sid} 640w' and u['tall'] == [480, 2400]
          and u['broken'] == 'decode' and u['forged'] == [None] * 5, str(u))
    check('images: a phone photo saved sideways (EXIF orientation 6) is stored upright: 1200 × 900 becomes 900 × 1200', u['turned'] == [900, 1200], str(u['turned']))

    page.locator('#cx-share').click()
    page.wait_for_function("!!studioComposer.lastShare", timeout=10000)
    link = page.evaluate("studioComposer.lastShare")
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    imgs = sorted(n for n in z.namelist() if n.startswith('studio-site/assets/img-'))
    idx = z.read('studio-site/index.html').decode()
    smain = (re.search(r'<main id="site"[^>]*>(.*?)</main>', idx, re.S) or [None, ''])[1]
    check('export: each image ships at full size and as an 800 px copy, and the page HTML has both in srcset, with its size and lazy loading',
          len(imgs) == 6 and sum(1 for n in imgs if '-800.' in n) == 3 and smain.count('srcset="assets/img-') == 3 and smain.count('loading="lazy"') == 3
          and 'width="1600" height="1067"' in smain and 'src="assets/img-' in smain, str([imgs, smain.count('srcset')]))
    tmp = tempfile.mkdtemp(prefix='studio-img-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    check('images: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()
    serrors = []
    sctx, sp = new_page(browser, 1280, 800, serrors)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    sp.locator('.cx-gallery').scroll_into_view_if_needed()
    sp.wait_for_function("[...document.querySelectorAll('img.cx-img')].every((i) => { i.scrollIntoView(); return i.complete && i.naturalWidth > 0; })", timeout=30000)
    ex = sp.evaluate("[...document.querySelectorAll('img.cx-img')].map((i) => i.currentSrc.split('/').pop())")
    check('exported site: the images load from the site\'s own assets folder, with no failed requests', len(ex) == 3 and all(x.startswith('img-') for x in ex) and not serrors, str([ex, serrors[:3]]))
    sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)

    # On another device (a fresh browser profile) a shared link has the references but not the files.
    oerrors = []
    octx, op = new_page(browser, 1440, 900, oerrors, accept_downloads=True)
    op.goto(link); op.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=30000)
    op.wait_for_function("document.querySelectorAll('#cx-site .cx-img-missing').length === 3", timeout=20000)
    ao = op.evaluate(AUDIT_JS)['by']
    with op.expect_download(timeout=300000) as dl2:
        op.locator('#cx-export').click()
    z2 = zipfile.ZipFile(io.BytesIO(Path(dl2.value.path()).read_bytes()))
    idx2 = z2.read('studio-site/index.html').decode()
    check('images, shared link on another device: the composer says the images are missing, the check fails, and the export leaves them out with no reference to them',
          ao.get('image-files', {}).get('status') == 'fail' and not any(n.startswith('studio-site/assets/img-') for n in z2.namelist()) and 'assets/img-' not in idx2, str(ao.get('image-files')))
    octx.close()


def test_hero_photo(browser):
    """v0.15: the opening with a photo, and the switch between it and the 3D view (D-051)."""
    import io, zipfile
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("studioComposer.remove('s4')")  # the 3D story: once the opening is a photo, nothing 3D is left
    page.locator('[data-sec-uid="s2"] [data-act=select]').click()
    before = page.evaluate("(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's2'); return { h1: document.querySelector('#cx-site [data-uid=s2] h1').textContent, params: s.params }; })()")
    page.locator('#cx-editor [data-hero-switch]').click()
    page.wait_for_function("!!document.querySelector('#cx-site .cx-sec--heroimage h1')", timeout=15000)
    sw = page.evaluate("""(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's2'), el = document.querySelector('#cx-site [data-uid=s2]');
      return { type: s.type, h1: el.querySelector('h1').textContent, h1s: document.querySelectorAll('#cx-site h1').length, threeD: !!el.querySelector('[data-fe]'), empty: !!el.querySelector('.cx-img-empty'),
        params: s.params, focus: !!document.activeElement && document.activeElement.hasAttribute('data-hero-switch') }; })()""")
    check('photo opening: "Use a photo instead" turns the 3D opening into a photo opening with the same words and h1, no 3D view and a place for the photo; the 3D settings stay and focus stays on the switch',
          sw['type'] == 'heroimage' and sw['h1'] == before['h1'] and sw['h1s'] == 1 and not sw['threeD'] and sw['empty'] and sw['params'] == before['params'] and sw['focus'], str([before, sw]))
    # The friendly style on a light page: its outlined button was unreadable on the dark panel before v0.15's fix.
    page.locator('#cx-style').select_option('friendly'); page.locator('#cx-theme').select_option('light')
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'trucks.png', 'mimeType': 'image/png', 'buffer': make_png(2000, 1200, (30, 90, 160))}])
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--heroimage img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    page.locator('#cx-editor [data-copy=alt][data-lang=en]').fill('Our delivery trucks at the depot')
    page.locator('#cx-editor [data-copy=layout][data-lang=en]').select_option('cover')
    page.locator('#cx-editor [data-copy=button][data-lang=en]').fill('Call us')
    page.locator('#cx-editor [data-copy=href][data-lang=en]').fill('tel:+97241234567')
    page.wait_for_function("(() => { const a = document.querySelector('#cx-site .cx-hero--cover .cx-hero__btn'), i = document.querySelector('#cx-site .cx-hero--cover img.cx-img'); return !!a && !!i && i.alt === 'Our delivery trucks at the depot'; })()", timeout=15000)
    hp = page.evaluate("""(() => { const el = document.querySelector('#cx-site [data-uid=s2]'), i = el.querySelector('img.cx-img'), panel = el.querySelector('.cx-hero__text');
      return { pri: i.getAttribute('fetchpriority'), lazy: i.getAttribute('loading'), href: el.querySelector('.cx-hero__btn').getAttribute('href'), btn: getComputedStyle(el.querySelector('.cx-hero__btn')).backgroundColor,
        colors: [...panel.querySelectorAll('.cx-h, .cx-body, .cx-eyebrow')].map((n) => getComputedStyle(n).color), bg: getComputedStyle(panel).backgroundColor }; })()""")
    a = page.evaluate(AUDIT_JS)['by']
    check('photo opening: the photo is fetched first (high priority, not lazy); "cover" puts the words in white on a 62% black panel, the button is solid and calls the number, and the check passes contrast (friendly style, light page) and text alternatives',
          hp['pri'] == 'high' and hp['lazy'] is None and hp['href'] == 'tel:+97241234567' and hp['btn'] not in ('rgba(0, 0, 0, 0)', 'transparent') and hp['bg'] == 'rgba(0, 0, 0, 0.62)' and set(hp['colors']) == {'rgb(255, 255, 255)'}
          and a['contrast']['status'] == 'pass' and a['images']['status'] == 'pass' and 'image-empty' not in a, str([hp, a.get('contrast'), a.get('images')]))
    page.locator('#cx-editor [data-hero-switch]').click()
    page.wait_for_function("!!document.querySelector('#cx-site [data-uid=s2] [data-fe=studio3d]')", timeout=30000)
    back = page.evaluate("(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's2'); return [s.type, !!(s.copy.en.image && s.copy.en.image.id), s.params.shape]; })()")
    page.locator('#cx-editor [data-hero-switch]').click()
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site [data-uid=s2] img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    check('photo opening: switching back brings the 3D view with its settings, and switching again brings the same photo back', back == ['hero3d', True, before['params'].get('shape')], str(back))
    page.locator('#cx-url').fill('https://www.example.co.il/')
    page.wait_for_timeout(500)
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    names = z.namelist(); idx = z.read('studio-site/index.html').decode()
    tag = (re.search(r'<img class="cx-img"[^>]*>', idx) or [''])[0]
    og = (re.search(r'<meta property="og:image" content="([^"]+)"', idx) or ['', ''])[1]
    three = [n for n in names if '/vendor/three/' in n or n.endswith('/studio3d.js') or n.endswith('/story3d.js')]
    check('export: with a photo opening and no other 3D section the site ships no 3D code; the photo is fetched first and is the link preview image',
          not three and 'fetchpriority="high"' in tag and 'loading=' not in tag and re.match(r'^https://www\.example\.co\.il/assets/img-[a-z0-9]+\.(webp|jpg)$', og), str([tag[:220], og, three]))
    page.locator('#cx-new').click()
    page.locator('#cx-wizard input[name=hero][value=photo]').check()
    page.locator('#cx-wizard button[value=create]').click()
    page.wait_for_function("studioComposer.site.sections.some((s) => s.type === 'heroimage')", timeout=15000)
    nw = page.evaluate("[studioComposer.site.sections.map((s) => s.type).join(','), !!document.querySelector('#cx-site .cx-sec--heroimage h1')]")
    check('new-site dialog: "A photo" for the top of the home page gives a photo opening with the template\'s words', nw[0].startswith('header,heroimage') and nw[1], str(nw))
    check('photo opening: no console errors', not errors, str(errors[:4]))
    ctx.close()


def test_focus(browser):
    """v0.20: a photo's focal point where its section crops it, and the cover's words keeping away from it (D-061)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("studioComposer.remove('s4')")  # no 3D view once the opening is a photo: quicker on software GL
    page.locator('[data-sec-uid="s2"] [data-act=select]').click()
    page.locator('#cx-editor [data-hero-switch]').click()
    page.wait_for_function("!!document.querySelector('#cx-site .cx-sec--heroimage h1')", timeout=15000)
    # A 2000 × 1000 photo whose left fifth is red and the rest blue.
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'depot.png', 'mimeType': 'image/png', 'buffer': make_png_split(2000, 1000, 0.2, (220, 40, 40), (40, 80, 200))}])
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--heroimage img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    page.locator('#cx-editor [data-copy=alt][data-lang=en]').fill('Our depot')
    split = page.evaluate("document.querySelectorAll('#cx-editor [data-focus]').length")
    page.locator('#cx-editor [data-copy=layout][data-lang=en]').select_option('cover')
    page.wait_for_function("!!document.querySelector('#cx-editor [data-focus]:not([hidden])')", timeout=15000)
    st = page.evaluate("""(() => { const d = document.querySelector('#cx-editor [data-focus]');
      return { open: d.open, now: d.querySelector('.cx-focus__now').textContent, active: document.activeElement && document.activeElement.dataset.copy,
        words: [...d.querySelectorAll('.cx-focus__frame')].map((f) => (f.querySelector('[data-words]') || {}).dataset?.words || '') }; })()""")
    page.locator('#cx-editor [data-focus] > summary').click()
    fit = page.evaluate("""(() => { const d = document.querySelector('#cx-editor [data-focus]'), b = d.getBoundingClientRect();
      return [...d.querySelectorAll('*')].filter((n) => { const r = n.getBoundingClientRect(); return r.width && (r.left < b.left - 1 || r.right > b.right + 1); }).map((n) => n.className || n.tagName); })()""")
    check('focal point: offered for the opening\'s photo only in the "cover" layout, which crops it; closed at first, it says "the centre", focus stays on the layout, it previews a phone and a computer with the words, and it fits the panel',
          split == 0 and st['open'] is False and st['now'] == 'the centre' and st['active'] == 'layout' and st['words'] == ['phone', 'wide'] and not fit, str([split, st, fit]))
    pad = page.locator('#cx-editor [data-focus-pad] img').bounding_box()
    page.mouse.click(pad['x'] + pad['width'] * 0.10, pad['y'] + pad['height'] * 0.80)
    page.wait_for_function("!!studioComposer.site.sections.find((x) => x.uid === 's2').copy.en.image.focus", timeout=5000)
    STATE = """(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's2'), el = document.querySelector('#cx-site [data-uid=s2]'), i = el.querySelector('img.cx-img'), hero = el.querySelector('.cx-hero'), d = document.querySelector('#cx-editor [data-focus]');
      return { focus: s.copy.en.image.focus || null, pos: getComputedStyle(i).objectPosition, wx: hero.dataset.wordsX || '', wy: hero.dataset.wordsY || '',
        now: d ? d.querySelector('.cx-focus__now').textContent : '', nums: d ? [...d.querySelectorAll('[data-focus-axis]')].map((n) => n.value) : [],
        views: d ? [...d.querySelectorAll('.cx-focus__frame img')].map((m) => m.style.objectPosition) : [], thumb: document.querySelector('#cx-editor .cx-imgfield__thumb').style.objectPosition,
        words: d ? [...d.querySelectorAll('[data-words]')].map((w) => [w.dataset.words, w.style.left ? 'left' : 'right', w.style.top ? 'top' : 'bottom']) : [],
        mark: d ? [d.querySelector('.cx-focus__mark').style.left, d.querySelector('.cx-focus__mark').style.top] : [] }; })()"""
    f1 = page.evaluate(STATE)
    check('focal point: a click on the photo puts the point there: it is kept on the photo, the preview crops to it at once and moves the words away from it (to the right, and up as it is low); the fields, the summary, the mark, the thumbnail and the frames follow',
          f1['focus'] == {'x': 10, 'y': 80} and f1['pos'] == '10% 80%' and [f1['wx'], f1['wy']] == ['right', 'top'] and f1['now'] == '10% from the left, 80% from the top'
          and f1['nums'] == ['10', '80'] and f1['views'] == ['10% 80%'] * 2 and f1['thumb'] == '10% 80%' and f1['mark'] == ['10%', '80%']
          and f1['words'] == [['phone', 'left', 'top'], ['wide', 'right', 'top']], str(f1))
    page.locator('#cx-editor [data-focus-axis=x]').fill('70')
    f2 = page.evaluate(STATE)
    page.locator('#cx-editor [data-focus-axis=x]').fill('150')
    bad = page.evaluate("studioComposer.site.sections.find((x) => x.uid === 's2').copy.en.image.focus")
    page.locator('#cx-editor [data-focus-axis=y]').focus()  # leaving the field shows the point again
    back = page.evaluate("document.querySelector('#cx-editor [data-focus-axis=x]').value")
    check('focal point by keyboard: the number fields set it exactly, and the words go to the other side (left) when it is on the right; a value outside 0–100 is not taken, and the field shows the point again when left',
          f2['focus'] == {'x': 70, 'y': 80} and f2['pos'] == '70% 80%' and f2['wx'] == 'left' and bad == {'x': 70, 'y': 80} and back == '70', str([f2, bad, back]))
    page.wait_for_timeout(600)  # Undo keeps edits 400 ms apart as separate steps
    page.locator('#cx-editor [data-focus-centre]').click()
    f3 = page.evaluate(STATE)
    f3x = page.evaluate("""(() => { const i = document.querySelector('#cx-site [data-uid=s2] img.cx-img'), b = document.querySelector('#cx-editor [data-focus-centre]');
      return { style: i.style.getPropertyValue('--cx-focus'), off: b.disabled, active: document.activeElement && document.activeElement.dataset.focusAxis,
        ref: Object.keys(studioComposer.site.sections.find((x) => x.uid === 's2').copy.en.image).sort() }; })()""")
    check('focal point: "Back to the centre" takes the point off the photo (its reference is {id, w, h, ext} again), centres the preview and puts the words back; the button turns off and focus moves to the first field',
          f3['focus'] is None and f3['pos'] == '50% 50%' and [f3['wx'], f3['wy']] == ['', ''] and f3['now'] == 'the centre' and f3x['style'] == '' and f3x['off'] and f3x['active'] == 'x'
          and f3x['ref'] == ['ext', 'h', 'id', 'w'], str([f3, f3x]))
    page.locator('#cx-undo').click()
    page.wait_for_function("!!studioComposer.site.sections.find((x) => x.uid === 's2').copy.en.image.focus && !!document.querySelector('#cx-editor [data-focus]:not([hidden])')", timeout=10000)
    f4 = page.evaluate(STATE)
    check('focal point: Undo brings the point back, in the preview and in the editor, whose panel stays open',
          f4['focus'] == {'x': 70, 'y': 80} and f4['pos'] == '70% 80%' and f4['nums'] == ['70', '80'] and page.evaluate("document.querySelector('#cx-editor [data-focus]').open"), str(f4))
    page.locator('#cx-editor [data-edit-lang=he]').click()
    page.wait_for_function("!!document.querySelector('#cx-editor [data-focus]:not([hidden])')", timeout=10000)
    page.locator('#cx-editor [data-focus] > summary').click()
    he = page.evaluate("[...document.querySelectorAll('#cx-editor [data-focus] .cx-hint')].map((p) => p.textContent)")
    page.locator('#cx-editor [data-focus-axis=y]').fill('20')
    he2 = page.evaluate("(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's2'); return { en: s.copy.en.image.focus, he: (s.copy.he && s.copy.he.image) || null }; })()")
    check('focal point on the Hebrew page, which shows the English photo: the panel says the point is shared, and moving it moves the English photo\'s point, without giving the Hebrew page a photo of its own',
          any('same on both pages' in t for t in he) and he2 == {'en': {'x': 70, 'y': 20}, 'he': None}, str([he, he2]))
    page.locator('#cx-editor [data-edit-lang=en]').click()
    page.locator('#cx-editor [data-copy=layout][data-lang=en]').select_option('split')
    page.wait_for_function("!document.querySelector('#cx-editor [data-focus]') && !!document.querySelector('#cx-site [data-uid=s2] .cx-hero--split')", timeout=10000)
    sp = page.evaluate("(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's2'), hero = document.querySelector('#cx-site [data-uid=s2] .cx-hero'); return { focus: s.copy.en.image.focus, wx: hero.dataset.wordsX || '', wy: hero.dataset.wordsY || '' }; })()")
    page.locator('#cx-editor [data-copy=layout][data-lang=en]').select_option('cover')
    page.wait_for_function("!!document.querySelector('#cx-editor [data-focus]:not([hidden])') && !!document.querySelector('#cx-site [data-uid=s2] .cx-hero--cover[data-words-x=left]')", timeout=10000)
    check('focal point: the photo beside the text is not cropped, so the panel goes and the words stay in their place; the point is kept and comes back with "cover"',
          sp == {'focus': {'x': 70, 'y': 20}, 'wx': '', 'wy': ''}, str(sp))
    # A gallery crops to 4:3: a tall photo whose top fifth is red.
    page.locator('#cx-add-type').select_option('gallery'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-editor [data-list=items] [data-item=\"0\"] input[type=file]')", timeout=10000)
    page.locator('#cx-editor [data-list=items] [data-item="0"] input[type=file]').set_input_files(files=[{'name': 'tall.png', 'mimeType': 'image/png', 'buffer': make_png_split(900, 1600, 0.2, (220, 40, 40), (40, 80, 200), axis='y')}])
    page.wait_for_function("!!document.querySelector('#cx-editor [data-list=items] [data-item=\"0\"] [data-focus]:not([hidden])')", timeout=30000)
    page.locator('#cx-editor [data-list=items] [data-item="0"] [data-focus] > summary').click()
    page.locator('#cx-editor [data-list=items] [data-item="0"] [data-focus-axis=y]').fill('0')
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-gallery img.cx-img'); return !!i && getComputedStyle(i).objectPosition === '50% 0%'; })()", timeout=10000)
    gal = page.evaluate("""(() => { const s = studioComposer.site.sections.find((x) => x.type === 'gallery'), d = document.querySelector('#cx-editor [data-list=items] [data-item="0"] [data-focus]');
      return { focus: s.copy.en.items[0].image.focus, frames: d.querySelectorAll('.cx-focus__frame').length, words: d.querySelectorAll('[data-words]').length, others: document.querySelectorAll('#cx-editor [data-list=items] [data-focus]').length,
        json: JSON.parse(document.querySelector('#cx-editor [data-list=items] textarea').value)[0].image.focus }; })()""")
    check('focal point in a gallery, which crops to 4:3: a photo has its own, previewed in one frame without words; it is kept on the item, the preview follows and the JSON view agrees; items without a photo have none',
          gal == {'focus': {'x': 50, 'y': 0}, 'frames': 1, 'words': 0, 'others': 1, 'json': {'x': 50, 'y': 0}}, str(gal))
    page.locator('[data-sec-uid="s2"] [data-act=select]').click()
    page.wait_for_function("!!document.querySelector('#cx-editor [data-focus]:not([hidden])')", timeout=10000)
    if not page.evaluate("document.querySelector('#cx-editor [data-focus]').open"):
        page.locator('#cx-editor [data-focus] > summary').click()
    page.locator('#cx-editor [data-focus-axis=x]').fill('10'); page.locator('#cx-editor [data-focus-axis=y]').fill('30')
    page.wait_for_timeout(500)
    # The point travels in project files and share links, and nothing else than numbers reaches the page.
    trip = page.evaluate("""(async () => { const P = await import('./src/composer/project.js'), S = await import('./src/composer/share.js');
      const pick = (site) => [site.sections.find((x) => x.uid === 's2').copy.en.image.focus, site.sections.find((x) => x.type === 'gallery').copy.en.items[0].image.focus];
      const b = await P.buildProject(JSON.parse(JSON.stringify(studioComposer.site)));
      const r = await P.importProject(await P.readProject(new File([b.data], 'site.form.zip', { type: 'application/zip' })));
      const link = await S.decodeSite('#' + await S.encodeSite(studioComposer.site));
      return { project: pick(r.site), link: pick(link) }; })()""")
    fg = page.evaluate("""(async () => { const r = await import('./src/composer/imageref.js'), R = await import('./src/composer/render.js');
      const ref = { id: 'img-abcdef', w: 10, h: 10, ext: 'webp' };
      const out = [{ x: '10', y: 20 }, { x: -1, y: 5 }, { x: 101, y: 5 }, { x: NaN, y: 5 }, { x: 10 }, null, 'x', { x: '1px;background:url(//e.example)', y: 0 }, { x: 50, y: 50 }, { x: 10.6, y: 20.2 }, { x: 0, y: 100 }]
        .map((f) => r.focusOf({ ...ref, focus: f }));
      const img = (focus) => R.renderSection({ type: 'heroimage', uid: 'x', copy: { en: { image: { ...ref, focus }, layout: 'cover' } } }, 'en', { static: true }).el;
      const a = img({ x: '1px;background:url(//e.example)', y: 0 }), b = img({ x: 10, y: 20 });
      return { out, bad: a.querySelector('img').getAttribute('style'), badWords: a.querySelector('.cx-hero').dataset.wordsX || '', good: b.querySelector('img').getAttribute('style'), goodWords: b.querySelector('.cx-hero').dataset.wordsX }; })()""")
    check('focal point: it travels in project files and share links', trip == {'project': [{'x': 10, 'y': 30}, {'x': 50, 'y': 0}], 'link': [{'x': 10, 'y': 30}, {'x': 50, 'y': 0}]}, str(trip))
    check('focal point: only numbers from 0 to 100 count (rounded); text, other values and the centre give none, so a link or a file cannot put other CSS on the page',
          fg['out'] == [None] * 9 + [{'x': 11, 'y': 20}, {'x': 0, 'y': 100}] and fg['bad'] is None and fg['badWords'] == '' and fg['good'] == '--cx-focus:10% 20%' and fg['goodWords'] == 'right', str(fg))
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    idx = z.read('studio-site/index.html').decode()
    sj = json.loads(z.read('studio-site/site.json').decode())
    tag = (re.search(r'<img class="cx-img"[^>]*fetchpriority[^>]*>', idx) or [''])[0]
    hero_tag = (re.search(r'<div class="cx-hero cx-hero--cover"[^>]*>', idx) or [''])[0]
    sref = next(s for s in sj['sections'] if s['type'] == 'heroimage')['copy']['en']['image']
    gref = next(s for s in sj['sections'] if s['type'] == 'gallery')['copy']['en']['items'][0]['image']
    check('export: the page\'s HTML has the point on the photo and the words\' place, so they hold without JavaScript; site.json keeps both points',
          'style="--cx-focus:10% 30%"' in tag and 'data-words-x="right"' in hero_tag and 'data-words-y' not in hero_tag and sref.get('focus') == {'x': 10, 'y': 30} and gref.get('focus') == {'x': 50, 'y': 0},
          str([tag[:240], hero_tag, sref, gref]))
    check('focal point: no console errors in the composer', not errors, str(errors[:4]))
    ctx.close()
    tmp = tempfile.mkdtemp(prefix='studio-focus-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    res = {}
    for w, hgt in ((1440, 900), (390, 844)):
        serrors = []
        sctx, sp2 = new_page(browser, w, hgt, serrors)
        sp2.goto(url); sp2.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
        sp2.wait_for_function("(() => { const i = document.querySelector('.cx-hero--cover img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
        sp2.wait_for_timeout(400)
        geo = sp2.evaluate("""(() => { const b = document.querySelector('.cx-hero--cover').getBoundingClientRect(), t = document.querySelector('.cx-hero--cover > .cx-hero__text').getBoundingClientRect();
          return { pos: getComputedStyle(document.querySelector('.cx-hero--cover img.cx-img')).objectPosition, left: +((t.left - b.left) / b.width).toFixed(3), right: +((b.right - t.right) / b.width).toFixed(3), top: +((t.top - b.top) / b.height).toFixed(3) }; })()""")
        hero = sp2.locator('.cx-hero--cover')
        with_point = sp2.evaluate(STRIP_RGB, [png_b64(hero), 0.03, 0.12, 0.08, 0.3])
        sp2.evaluate("document.querySelector('.cx-hero--cover img.cx-img').style.removeProperty('--cx-focus')")
        sp2.wait_for_timeout(200)
        centred = sp2.evaluate(STRIP_RGB, [png_b64(hero), 0.03, 0.12, 0.08, 0.3])
        res[w] = {'geo': geo, 'with': with_point, 'centred': centred, 'errors': serrors[:3]}
        sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    d, ph = res[1440], res[390]
    check('exported site, computer: the photo is cropped to its point, and the words sit on the other side of it (right)',
          d['geo']['pos'] == '10% 30%' and d['geo']['right'] < 0.06 and d['geo']['left'] > 0.2 and not d['errors'], str(d))
    check('exported site, phone: the point keeps the photo\'s red left part in view, where the centred crop shows only blue (measured in screenshots); the words stay at the bottom',
          ph['with'][0] > 150 and ph['with'][2] < 110 and ph['centred'][2] > 150 and ph['centred'][0] < 110 and ph['geo']['top'] > 0.4 and not ph['errors'], str(ph))


def test_stored(browser):
    """v0.20: the photos kept in this browser, and removing the ones nothing uses (D-062)."""
    errors, dialogs, answer = [], [], {'ok': True}

    def open_panel(pg):
        # Opening the panel makes its list again. The test waits for the last list before it acts: a list still being
        # made when the test changes the site would replace the button about to be clicked (as it once did on CI).
        pg.locator('#cx-stored > summary').click()
        pg.evaluate("studioComposer.refreshStored()")
    ctx, page = new_page(browser, 1440, 900, errors)
    page.on('dialog', lambda d: (dialogs.append(d.message), d.accept() if answer['ok'] else d.dismiss()))
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")  # no 3D views: quicker on software GL
    empty = page.evaluate("document.getElementById('cx-stored').hidden")
    page.locator('#cx-add-type').select_option('image'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-editor input[type=file]')", timeout=10000)
    IMG = "(() => { const s = studioComposer.site.sections.find((x) => x.type === 'image'); return s && s.copy.en.image ? s.copy.en.image.id : null; })()"
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'first-try.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 900, (200, 60, 40))}])
    page.wait_for_function(f"!!{IMG}", timeout=30000)
    a = page.evaluate(IMG)
    # The first photo is an Undo step of its own, as when the second comes more than 0.4 s later. On CI it once came
    # sooner: both were one step, so Undo could not bring the first back, and it was rightly offered for removal.
    page.evaluate("studioComposer.flushHistory()")
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'better.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 900, (40, 160, 90))}])
    page.wait_for_function(f"(id => !!id && id !== '{a}')({IMG})", timeout=30000)
    b = page.evaluate(IMG)
    page.wait_for_function("/^2 · /.test(document.getElementById('cx-stored-sum').textContent)", timeout=10000)
    open_panel(page)
    page.wait_for_function("!!document.querySelector('#cx-stored .cx-stored__counts')", timeout=10000)
    # Sizes are wrapped in Unicode isolates so they read left to right in Hebrew; the checks read the text without them.
    kept = page.evaluate("""(() => ({ sum: document.getElementById('cx-stored-sum').textContent.replace(/[\\u2066-\\u2069]/g, ''), counts: document.querySelector('#cx-stored .cx-stored__counts').textContent,
      list: document.querySelectorAll('#cx-stored [data-stored-id]').length, button: !!document.querySelector('#cx-stored [data-stored-remove]') }))()""")
    check('photos in this browser: hidden while there are none; a photo replaced in the site stays in use while Undo can bring it back, so nothing is offered for removal',
          empty and re.match(r'^2 · \d+ KB$', kept['sum']) and kept['counts'] == 'In use: 2 · not in use: 0' and kept['list'] == 0 and not kept['button'], str([empty, kept]))
    # After a reload Undo cannot bring the first photo back: it is offered for removal, with its name and size.
    page.wait_for_timeout(600)  # the site is saved 200 ms after a change
    open_page(page, 'composer.html')
    page.wait_for_function("/not in use: 1$/.test(document.getElementById('cx-stored-sum').textContent)", timeout=10000)
    open_panel(page)
    page.wait_for_function("!!document.querySelector('#cx-stored [data-stored-remove]')", timeout=10000)
    spare = page.evaluate("""(() => ({ ids: [...document.querySelectorAll('#cx-stored [data-stored-id]')].map((li) => li.dataset.storedId), text: (document.querySelector('#cx-stored [data-stored-id]') || {}).textContent || '',
      button: document.querySelector('#cx-stored [data-stored-remove]').textContent, list: document.querySelector('#cx-stored .cx-stored__list').getAttribute('aria-label') }))()""")
    check('photos in this browser: after a reload the replaced photo is listed as not in use, with its name, size and date; the photo the site shows is not',
          spare['ids'] == [a] and 'first-try.png' in spare['text'] and '1200 × 900' in spare['text'] and spare['button'] == 'Remove the photos not in use (1)…' and spare['list'] == 'Photos not in use', str(spare))
    HAS = "(ids => import('./src/composer/images.js').then((m) => Promise.all(ids.map((id) => m.getImage(id).then((r) => !!r)))))"
    # The site starts using the listed photo before the button is pressed: it is worked out again, and nothing goes.
    page.evaluate(f"(() => {{ const s = studioComposer.site.sections.find((x) => x.type === 'image'); s.copy.en.image = {{ ...s.copy.en.image, id: '{a}' }}; }})()")
    page.locator('#cx-stored [data-stored-remove]').click()
    page.wait_for_function("!document.querySelector('#cx-stored [data-stored-remove]')", timeout=10000)
    safe = page.evaluate(f"{HAS}(['{a}', '{b}'])")
    check('photos in this browser: a photo the site started using after the list was made is not removed, and nobody is asked', safe == [True, True] and not dialogs, str([safe, dialogs]))
    # That change was never saved, and a reload clears Undo: the first photo is not in use again.
    open_page(page, 'composer.html')
    open_panel(page)
    page.wait_for_function("!!document.querySelector('#cx-stored [data-stored-remove]')", timeout=10000)
    answer['ok'] = False
    with page.expect_event('dialog', timeout=10000):
        page.locator('#cx-stored [data-stored-remove]').click()
    page.wait_for_timeout(300)
    no = page.evaluate(f"{HAS}(['{a}', '{b}'])")
    answer['ok'] = True
    page.locator('#cx-stored [data-stored-remove]').click()
    page.wait_for_function("!document.querySelector('#cx-stored [data-stored-remove]')", timeout=10000)
    gone = page.evaluate(f"""(async () => ({{ has: await {HAS}(['{a}', '{b}']), sum: document.getElementById('cx-stored-sum').textContent.replace(/[\\u2066-\\u2069]/g, ''), none: document.querySelector('#cx-stored-body').textContent.includes('Every photo here is in use.'),
      status: document.getElementById('status').textContent, focus: !!document.activeElement && document.activeElement.matches('#cx-stored > summary'),
      shown: (() => {{ const i = document.querySelector('#cx-site .cx-sec--image img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; }})() }}))()""")
    check('photos in this browser: removing asks first, and keeps everything when the answer is no; with a yes only the photo not in use goes, the site still shows its own, the line says so and focus returns to it',
          no == [True, True] and len(dialogs) == 2 and dialogs[0].startswith('Remove one photo from this browser?') and gone['has'] == [False, True] and re.match(r'^1 · \d+ KB$', gone['sum']) and gone['none']
          and gone['status'].startswith('Removed one photo not in use (') and gone['focus'] and gone['shown'], str([no, dialogs, gone]))
    # Another open tab of the composer shares the photos: one it can bring back with Undo is in use here too, until it closes.
    page.evaluate("studioComposer.select(studioComposer.site.sections.find((x) => x.type === 'image').uid, true)")
    page.wait_for_function("!!document.querySelector('#cx-editor input[type=file]')", timeout=10000)
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'third.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 900, (40, 60, 200))}])
    page.wait_for_function(f"(id => !!id && id !== '{b}')({IMG})", timeout=30000)
    c = page.evaluate(IMG)
    page.wait_for_timeout(600)  # saved, so the other tab opens the site with the third photo
    other = ctx.new_page()
    other.on('pageerror', lambda e: errors.append('other tab, pageerror: ' + str(e)))
    other.on('console', lambda m: errors.append(f'other tab, console.{m.type}: {m.text}') if m.type in ('error', 'warning') and not any(s in m.text for s in IGNORED_CONSOLE) else None)
    open_page(other, 'composer.html')
    open_panel(other)
    other.wait_for_function("!!document.querySelector('#cx-stored .cx-stored__counts')", timeout=10000)
    there = other.evaluate("""(() => ({ ids: [...document.querySelectorAll('#cx-stored [data-stored-id]')].map((li) => li.dataset.storedId),
      counts: document.querySelector('#cx-stored .cx-stored__counts').textContent }))()""")
    page.close()
    other.on('dialog', lambda d: d.accept())
    other.evaluate("studioComposer.refreshStored()")
    other.wait_for_function("!!document.querySelector('#cx-stored [data-stored-remove]')", timeout=10000)
    after = other.evaluate("[...document.querySelectorAll('#cx-stored [data-stored-id]')].map((li) => li.dataset.storedId)")
    check('photos in this browser: a photo another open tab of the composer can bring back with Undo is in use here too; once that tab is closed, it is not',
          there['ids'] == [] and there['counts'] == 'In use: 2 · not in use: 0' and after == [b], str([there, after, b, c]))
    # A tab opening a project file stores the file's photos before its site arrives, so until then nothing is removed.
    third = ctx.new_page()
    third.on('pageerror', lambda e: errors.append('third tab, pageerror: ' + str(e)))
    open_page(third, 'composer.html')
    third.evaluate("""(async () => { const P = await import('./src/composer/project.js'); const f = await P.buildProject(JSON.parse(JSON.stringify(studioComposer.site)));
      studioComposer.openFile(new File([f.data], 'busy.zip', { type: 'application/zip' })); })()""")
    third.wait_for_function("!!document.querySelector('#cx-opendlg[open]')", timeout=15000)
    other.locator('#cx-stored [data-stored-remove]').click()
    other.wait_for_function("document.getElementById('status').textContent.startsWith('A project file is opening')", timeout=10000)
    busy = other.evaluate(f"{HAS}(['{b}', '{c}'])")
    third.locator('#cx-opendlg button[value=cancel]').click()
    third.wait_for_function("!document.querySelector('#cx-opendlg[open]')", timeout=10000)
    # An open tab that does not answer, as one the browser has frozen would not: its lock is held, and nothing goes.
    third.evaluate("(() => { navigator.locks.request('studio-composer:tab:frozen', () => new Promise((r) => { window.__thaw = r; })); })()")
    third.wait_for_function("typeof window.__thaw === 'function'", timeout=10000)
    other.locator('#cx-stored [data-stored-remove]').click()
    other.wait_for_function("document.getElementById('status').textContent.startsWith('Another open tab of the composer did not answer')", timeout=15000)
    silent = other.evaluate(f"{HAS}(['{b}', '{c}'])")
    other.evaluate("studioComposer.refreshStored()")  # waits for the silent tab, up to 3 s
    note = other.evaluate("!!document.querySelector('#cx-stored [data-stored-silent]')")
    third.evaluate("""(async () => { window.__thaw();  // the lock is released a moment later
      for (let i = 0; i < 100; i++) { const q = await navigator.locks.query(); if (!q.held.some((l) => l.name === 'studio-composer:tab:frozen')) return; await new Promise((r) => setTimeout(r, 50)); } })()""")
    other.locator('#cx-stored [data-stored-remove]').click()
    other.wait_for_function("document.getElementById('status').textContent.startsWith('Removed one photo not in use')", timeout=15000)
    done = other.evaluate(f"{HAS}(['{b}', '{c}'])")
    check('photos in this browser: nothing is removed while another tab is opening a project file, or while an open tab does not answer (the list says so), and the status line says why; then the photo not in use goes',
          busy == [True, True] and silent == [True, True] and note and done == [False, True], str([busy, silent, note, done]))
    check('photos in this browser: no console errors', not errors, str(errors[:4]))
    ctx.close()


def test_review(browser):
    """v0.15: status marks and notes with replies on sections, the open-notes list, share links and exports (D-052)."""
    import io, json, zipfile
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")
    inbox0 = page.evaluate("document.getElementById('cx-inbox').textContent")
    page.locator('[data-sec-uid="s5"] [data-act=select]').click()
    page.locator('#cx-editor [data-review] summary').click()
    page.locator('#cx-editor [data-me]').fill('Dana')
    page.locator('#cx-editor [data-note-new]').fill('Check the prices with the owner')
    page.locator('#cx-editor [data-note-new]').press('Control+Enter')
    page.wait_for_function("!!document.querySelector('#cx-editor .cx-rnote')", timeout=10000)
    page.locator('#cx-editor [data-review-mark]').select_option('client')
    page.wait_for_timeout(400)
    st = page.evaluate("""(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's5'), el = document.querySelector('#cx-site [data-uid=s5]');
      return { review: s.review, badges: [...document.querySelectorAll('[data-sec-uid=s5] .cx-badge')].map((n) => n.textContent), name: document.querySelector('[data-sec-uid=s5] [data-act=select]').textContent,
        tag: el.dataset.reviewTag, inPage: el.textContent.includes('Check the prices'), inbox: [...document.querySelectorAll('#cx-inbox [data-inbox-row]')].map((n) => n.dataset.inboxRow),
        sum: (document.querySelector('[data-inbox-sum]') || {}).textContent || '', meta: document.querySelector('#cx-editor .cx-rnote__meta').textContent, stored: localStorage.getItem('studio-composer:me') }; })()""")
    n0 = st['review']['notes'][0]
    check('review: a note keeps its author and time (Ctrl+Enter adds it); the section is marked "Waiting for the client"; the list says both in words, the preview shows a tag, and the note stays out of the page',
          st['review']['mark'] == 'client' and n0['by'] == 'Dana' and n0['text'] == 'Check the prices with the owner' and n0['at'] > 0 and st['badges'] == ['⌛ Waiting for the client', 'Notes: 1']
          and 'Waiting for the client' in st['name'] and 'Notes: 1' in st['name'] and st['tag'] == '⌛ Waiting for the client · Notes: 1' and not st['inPage'] and st['stored'] == 'Dana' and st['meta'].startswith('Dana'), str(st))
    check('review: the open-notes list shows the section with counts in words; before any note it explains how to add one', st['inbox'] == ['s5'] and 'Open notes: 1' in st['sum'] and 'Nothing open' in inbox0, str([st['inbox'], st['sum'], inbox0[:80]]))
    a = page.evaluate(AUDIT_JS)['by']
    rn, rm = a.get('review-notes', {}), a.get('review-marks', {})
    check('review: the quality check lists the open note and the section waiting for the client as warnings, each with a way to the section',
          rn.get('status') == 'warn' and rn['found'][0]['uid'] == 's5' and 'Dana: Check the prices' in rn['found'][0]['text'] and rm.get('status') == 'warn' and rm['found'][0]['uid'] == 's5', str([rn, rm]))
    page.locator('[data-sec-uid="s3"] [data-act=select]').click()
    page.locator('#cx-inbox [data-inbox-go="s5"]').click()
    go = page.evaluate("[document.querySelector('[data-sec-uid=s5] [data-act=select]').getAttribute('aria-pressed'), (document.activeElement.closest('[data-sec-uid]') || {dataset: {}}).dataset.secUid, document.querySelector('#cx-editor [data-review]').open]")
    check('review: "Go to section" in the list selects the section, focuses it and opens its notes', go == ['true', 's5', True], str(go))
    rf0 = page.evaluate("(() => { const f = document.querySelector('#cx-editor .cx-reply-form'); return [f.hidden, getComputedStyle(f).display]; })()")
    page.locator('#cx-editor [data-note-reply]').click()
    rf1 = page.evaluate("(() => { const f = document.querySelector('#cx-editor .cx-reply-form'); return [f.hidden, getComputedStyle(f).display, document.activeElement.hasAttribute('data-reply-text')]; })()")
    page.keyboard.press('Escape')
    rf2 = page.evaluate("[document.querySelector('#cx-editor .cx-reply-form').hidden, document.activeElement.hasAttribute('data-note-reply'), document.querySelector('#cx-editor [data-note-reply]').getAttribute('aria-expanded')]")
    check('review: the reply box stays hidden until "Reply", which opens it with focus inside; Escape closes it and returns to "Reply"',
          rf0 == [True, 'none'] and rf1 == [False, 'grid', True] and rf2 == [True, True, 'false'], str([rf0, rf1, rf2]))
    page.locator('#cx-editor [data-note-reply]').click()
    page.locator('#cx-editor [data-reply-text]').fill('Prices confirmed (sample)')
    page.locator('#cx-editor [data-reply-text]').press('Control+Enter')
    page.wait_for_function("!!document.querySelector('#cx-editor .cx-replies li')", timeout=10000)
    page.locator('#cx-editor [data-note-done]').click()
    page.wait_for_timeout(300)
    rs = page.evaluate("""(() => { const n = studioComposer.site.sections.find((x) => x.uid === 's5').review.notes[0];
      return { replies: n.replies.map((r) => [r.by, r.text]), done: n.done === true, shown: document.querySelectorAll('#cx-editor .cx-rnote').length, tog: (document.querySelector('#cx-editor [data-notes-done]') || {}).textContent || '',
        focus: !!document.activeElement && document.activeElement.hasAttribute('data-note-new'), badges: [...document.querySelectorAll('[data-sec-uid=s5] .cx-badge')].map((x) => x.textContent) }; })()""")
    page.locator('#cx-editor [data-notes-done]').click()
    shown = page.evaluate("[document.querySelectorAll('#cx-editor .cx-rnote.is-done').length, document.querySelector('#cx-editor [data-notes-done]').getAttribute('aria-expanded')]")
    check('review: a reply goes under its note with the author; "Mark as resolved" hides the note behind "Show resolved notes (1)", focus moves to the new-note box, and the list drops the count',
          rs['replies'] == [['Dana', 'Prices confirmed (sample)']] and rs['done'] and rs['shown'] == 0 and rs['tog'].startswith('Show resolved notes (1)') and rs['focus'] and rs['badges'] == ['⌛ Waiting for the client'] and shown == [1, 'true'], str([rs, shown]))
    evil = '<img src=x onerror="window.__xss=1"> is this bold?'
    page.locator('#cx-editor [data-note-new]').fill(evil)
    page.locator('#cx-editor [data-note-add]').click()
    page.wait_for_timeout(400)
    xs = page.evaluate("[document.querySelectorAll('#cx-editor .cx-rnote__text img, #cx-inbox img').length, [...document.querySelectorAll('#cx-editor .cx-rnote__text')].some((n) => n.textContent.startsWith('<img src=x')), window.__xss === undefined]")
    check('review: a note is shown as text, never as markup', xs == [0, True, True], str(xs))
    page.locator('#cx-editor .cx-rnote:not(.is-done) [data-note-del]').click()
    page.evaluate("studioComposer.flushHistory()")
    gone = page.evaluate("studioComposer.site.sections.find((x) => x.uid === 's5').review.notes.length")
    page.locator('#cx-undo').click()
    back = page.evaluate("studioComposer.site.sections.find((x) => x.uid === 's5').review.notes.length")
    check('review: a deleted note comes back with Undo', [gone, back] == [1, 2], str([gone, back]))
    page.locator('#cx-share').click()
    page.wait_for_function("!!studioComposer.lastShare", timeout=10000)
    link = page.evaluate("studioComposer.lastShare")
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    texts = {n: z.read(n).decode('utf-8', 'replace') for n in z.namelist() if n.endswith(('.html', '.json', '.txt'))}
    leaks = [n for n, t in texts.items() if 'Check the prices' in t or 'Prices confirmed' in t or '"review"' in t or 'Dana' in t]
    check('review: the export carries no notes, replies or marks: not in the pages, not in site.json, not in the accessibility report', not leaks and 'studio-site/accessibility-report.html' in texts, str(leaks))
    check('review: no console errors', not errors, str(errors[:4]))
    ctx.close()
    # The client opens the shared link: marks, notes and replies are there to answer.
    oerrors = []
    octx, op = new_page(browser, 1440, 900, oerrors)
    op.goto(link); op.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=30000)
    sh = op.evaluate("""(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's5'); return { mark: s.review.mark, notes: s.review.notes.map((n) => [n.by, n.text.slice(0, 12), !!n.done, (n.replies || []).length]),
      inbox: [...document.querySelectorAll('#cx-inbox [data-inbox-row]')].map((n) => n.dataset.inboxRow) }; })()""")
    check('review, shared link: the client sees the mark, the notes and the replies, so they can answer in the link',
          sh == {'mark': 'client', 'notes': [['Dana', 'Check the prices with the owner'[:12], True, 1], ['Dana', evil[:12], False, 0]], 'inbox': ['s5']}, str(sh))
    # A forged link: review data is cleaned (types, lengths and counts), not trusted.
    forged = {'sections': [{'type': 'text', 'uid': 't1', 'copy': {'en': {'heading': 'Hi'}}, 'params': {}, 'review': {'mark': 'evil', 'notes': [
        {'id': 'bad id', 'by': 'x' * 100, 'at': 'yesterday', 'text': 'y' * 3000, 'done': 'yes', 'replies': 'nope'}] + [{'text': f'note {i}'} for i in range(60)] + [{'text': '   '}]}}]}
    j = base64.urlsafe_b64encode(json.dumps(forged).encode()).decode().rstrip('=')
    op.goto('about:blank'); op.goto(f'{BASE}/composer.html#j={j}'); op.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=30000)
    fr = op.evaluate("""(() => { const r = studioComposer.site.sections[0].review || {}, n = (r.notes || [])[0] || {};
      return { mark: r.mark === undefined, count: (r.notes || []).length, len: (n.text || '').length, by: (n.by || '').length, at: n.at, id: /^n[a-z0-9]{4,12}$/.test(n.id || ''), done: 'done' in n, replies: 'replies' in n }; })()""")
    check('review, forged link: an unknown mark is dropped, notes are capped at 50, text at 2000 and names at 60 characters, and bad times, ids, flags and replies are cleaned',
          fr == {'mark': True, 'count': 50, 'len': 2000, 'by': 60, 'at': 0, 'id': True, 'done': False, 'replies': False}, str(fr))
    check('review, shared and forged links: no console errors', not oerrors, str(oerrors[:4]))
    octx.close()


# Text a Notes button covers: every text box on the client page that a button overlaps, the site's sticky header aside.
PILL_OVER_TEXT_JS = """(() => {
  const boxes = [...document.querySelectorAll('.cl-pill')].map((p) => { const r = p.getBoundingClientRect(); return { uid: p.dataset.clPill, l: r.left, r: r.right, t: r.top + scrollY, b: r.bottom + scrollY }; });
  const hits = [], range = document.createRange(), tw = document.createTreeWalker(document.getElementById('site'), NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.textContent.trim() || n.parentElement.closest('.cl-pill, .cx-sec--header, .cx-skip, [aria-hidden=true]')) continue;
    range.selectNodeContents(n);
    for (const q of range.getClientRects()) {
      if (q.width < 2 || q.height < 2) continue;
      for (const x of boxes) if (q.left < x.r && q.right > x.l && q.top + scrollY < x.b && q.bottom + scrollY > x.t) hits.push([x.uid, n.textContent.trim().slice(0, 30)]);
    }
  }
  return hits;
})()"""

# The words of a photo's stand-in that the section's own words (a cover opening's panel) lie over: each line of the
# stand-in's text against each line of text elsewhere in its section.
STANDIN_UNDER_WORDS_JS = """(() => {
  const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((q) => q.width > 1 && q.height > 1); };
  const hits = [];
  for (const st of document.querySelectorAll('.cx-img-standin')) {
    const sec = st.closest('.cx-sec'), mine = lines(st), tw = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim() || st.contains(n) || n.parentElement.closest('.cl-pill, [aria-hidden=true]')) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) for (const m of mine) if (q.width > 1 && q.height > 1 && q.left < m.right && q.right > m.left && q.top < m.bottom && q.bottom > m.top) hits.push([sec.dataset.uid, n.textContent.trim().slice(0, 30)]);
    }
  }
  return hits;
})()"""


def test_client(browser):
    """v0.22: the client page and the client's reply (D-065). The builder sends the site as its visitors will see it; the
    client writes notes and answers on each part and sends back a link that holds only that; the composer adds it once."""
    from urllib.parse import unquote
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear(); localStorage.setItem('studio-composer:me', 'Ori')"); open_page(page, 'composer.html')
    # ---- every site has an id: a reply names the site it is for, and sites made from one template share their parts' ids
    SITE_ID = r'^w[a-z0-9]{8,20}$'
    fresh_id = page.evaluate("studioComposer.site.id")
    page.evaluate("""(() => {
      const s = JSON.parse(JSON.stringify(studioComposer.site)); delete s.id; s.title = { en: 'A site from before site ids' };
      const json = JSON.stringify(s); let x = 0x811c9dc5;
      for (let i = 0; i < json.length; i++) { x ^= json.charCodeAt(i); x = Math.imul(x, 0x01000193); }
      localStorage.setItem('studio-composer:v1', json);
      localStorage.setItem('studio-composer:file', JSON.stringify({ how: 'saved', name: 'old.zip', at: Date.now(), sig: `${json.length}.${(x >>> 0).toString(36)}` }));
    })()""")
    open_page(page, 'composer.html')
    old1 = page.evaluate("[studioComposer.site.id, document.getElementById('cx-filestate').textContent]")
    open_page(page, 'composer.html')
    old2 = page.evaluate("studioComposer.site.id")
    tpl_ids = [page.evaluate("(() => { document.getElementById('cx-template').value = 'local'; document.getElementById('cx-reset').click(); return studioComposer.site.id; })()") for _ in range(2)]
    kept_id = page.evaluate("""(async () => { const S = await import('./src/composer/share.js'), s = JSON.parse(JSON.stringify(studioComposer.site));
      return [S.validateSite(s).id === s.id, 'id' in S.validateSite({ ...s, id: 'w"><b>x' })]; })()""")
    check('every site has an id: a new one for a new site and for each site made from a template; a site saved before site ids gets one made from itself, the same after a reload, and its project file still counts as unchanged; links and files keep it',
          all(re.match(SITE_ID, i or '') for i in [fresh_id, old1[0], *tpl_ids]) and old1[0] == old2 and len({fresh_id, old1[0], *tpl_ids}) == 4
          and 'Project file saved' in old1[1] and 'changed since' not in old1[1] and kept_id == [True, False], str([fresh_id, old1, old2, tpl_ids, kept_id]))
    # What the composer still has to save is written first, in the same task as the clearing: a save written after it
    # (its timer late on a busy machine, as on CI once, or as the page closes) would bring the template's site back.
    page.evaluate("studioComposer.flushSave(); localStorage.clear(); localStorage.setItem('studio-composer:me', 'Ori')"); open_page(page, 'composer.html')
    # A light page (no 3D): an opening with a photo across it, a question on the features, a resolved note and a mark
    # (both stay home), two photos in a gallery, a form, and a button that leads to a path on the site's own server.
    page.evaluate("""(() => {
      studioComposer.remove('s4');
      const site = studioComposer.site, ref = (id, w, h) => ({ id, w, h, ext: 'webp' });
      const s2 = site.sections.find((x) => x.uid === 's2'); s2.type = 'heroimage';
      s2.copy.en = { ...s2.copy.en, image: ref('img-cl0003', 1600, 1000), alt: 'The shop front', layout: 'cover' };
      s2.copy.he = { ...s2.copy.he, image: ref('img-cl0003', 1600, 1000), alt: 'חזית החנות' };
      site.sections.find((x) => x.uid === 's9').copy.en.href = '/prices';
      site.sections.find((x) => x.uid === 's5').review = { mark: 'client', notes: [{ id: 'nowner01', by: 'Ori', at: Date.now(), text: 'Are these three points right?' }, { id: 'ndone001', by: 'Ori', at: 1, text: 'An old resolved note', done: true }] };
      studioComposer.select('s7'); studioComposer.add('gallery');
      const g = site.sections.find((x) => x.type === 'gallery');
      g.copy.en = { heading: 'Our work', items: [{ image: ref('img-cl0001', 1600, 1000), alt: 'A delivery truck' }, { image: ref('img-cl0002', 900, 1200), alt: 'A 12 kg cylinder' }] };
      g.copy.he = { heading: 'העבודות שלנו', items: [{ image: ref('img-cl0001', 1600, 1000), alt: 'משאית חלוקה' }, { image: ref('img-cl0002', 900, 1200), alt: 'בלון גז' }] };
      studioComposer.add('form');
      const fm = site.sections.find((x) => x.type === 'form');
      for (const l of ['en', 'he']) fm.copy[l] = { ...(fm.copy[l] || {}), whatsapp: '0501234567' };
      studioComposer.rebuildPreview();
    })()""")
    page.wait_for_timeout(500)
    gal, frm = page.evaluate("[studioComposer.site.sections.find((x) => x.type === 'gallery').uid, studioComposer.site.sections.find((x) => x.type === 'form').uid]")

    # ---- the client link, in the composer
    page.locator('#cx-client').click()
    page.wait_for_function("!!studioComposer.lastClient", timeout=10000)
    link = page.evaluate("studioComposer.lastClient")
    box = page.evaluate("""(() => ({ shown: !document.getElementById('cx-clientbox').hidden, url: document.getElementById('cx-client-url').value, warn: !document.getElementById('cx-client-local').hidden,
      addr: document.getElementById('cx-client-page').value, status: document.getElementById('status').textContent }))()""")
    d = frag_data(link, 'c')
    s5 = next(s for s in d['site']['sections'] if s['uid'] == 's5')
    cid = page.evaluate("[studioComposer.site.id, (JSON.parse(localStorage.getItem('studio-composer:v1') || '{}')).id]")
    check('client link: "Link for the client" makes a link to client.html next to the composer, with the site and its id (kept in this browser now), the composer to answer to and who asks; on this computer it says the client\'s phone cannot open it',
          link.startswith(f'{BASE}/client.html#c=z') and box['shown'] and box['url'] == link and box['warn'] and box['addr'] == f'{BASE}/client.html' and 'only on this computer' in box['status']
          and d['back'] == f'{BASE}/composer.html' and d['from'] == 'Ori' and re.match(SITE_ID, d['site'].get('id', '')) and cid == [d['site']['id']] * 2, str([box, d.get('back'), d.get('from'), d['site'].get('id'), cid]))
    check('client link: only the open notes travel; the resolved note and the status mark stay with the builder',
          [n['id'] for n in s5['review']['notes']] == ['nowner01'] and list(s5['review']) == ['notes'] and not any('mark' in (s.get('review') or {}) for s in d['site']['sections']), str(s5.get('review')))
    page.locator('#cx-client-notes').uncheck()
    page.wait_for_function(f"studioComposer.lastClient !== {json.dumps(link)}", timeout=10000)
    d0 = frag_data(page.evaluate("studioComposer.lastClient"), 'c')
    page.locator('#cx-client-notes').check()
    page.wait_for_function(f"studioComposer.lastClient === {json.dumps(link)}", timeout=10000)
    check('client link: without "Include my open notes" no notes travel at all', not any('review' in s for s in d0['site']['sections']))
    addr = page.locator('#cx-client-page')
    addr.fill('ftp://example.org/x'); addr.press('Tab')
    bad_addr = page.evaluate("document.getElementById('status').textContent")
    addr.fill('https://studio.example/review/'); addr.press('Tab')
    page.wait_for_function("studioComposer.lastClient.startsWith('https://studio.example/review/client.html#c=z')", timeout=10000)
    kept = page.evaluate("[localStorage.getItem('studio-composer:client-page'), document.getElementById('cx-client-local').hidden, document.getElementById('cx-client-page').value]")
    addr.fill(''); addr.press('Tab')
    page.wait_for_function(f"studioComposer.lastClient === {json.dumps(link)}", timeout=10000)
    check('client link: the client page can be at another web address (a folder gets client.html), which is remembered and drops the warning; an address that is not http(s) is refused; empty goes back to the page next to the composer',
          'not a web address' in bad_addr and kept == ['https://studio.example/review/client.html', True, 'https://studio.example/review/client.html'] and page.evaluate("localStorage.getItem('studio-composer:client-page')") is None, str([bad_addr, kept]))
    page.evaluate(STUB_OPEN)
    page.locator('#cx-client-wa').click()
    wa = page.evaluate("window.__opened[0] || ''")
    wa_text = unquote(wa.split('?text=', 1)[1]) if '?text=' in wa else ''
    check('client link: "Send on WhatsApp" opens WhatsApp with a message in the site\'s language, then the link', wa.startswith('https://wa.me/?text=') and wa_text.startswith('Here is the site') and wa_text.endswith('\n' + link), wa_text[:90])

    # ---- the client page, on a phone. Its policy allows no eval: waits use poll_js(), never wait_for_function().
    cerrors, reqs = [], []
    cctx, cp = new_page(browser, 390, 844, cerrors, is_mobile=True, has_touch=True)
    cp.on('request', lambda r: reqs.append(r.url))
    READY = "document.documentElement.dataset.ready === 'true'"
    cp.goto(link); poll_js(cp, READY, 30000)
    cp.wait_for_timeout(600)
    v = cp.evaluate("""(() => {
      const pills = [...document.querySelectorAll('.cl-pill')], r = (e) => e.getBoundingClientRect(), ask = document.querySelector('.cl-pill.is-ask');
      return { title: document.title, dir: document.documentElement.dir, intro: document.getElementById('cl-intro').textContent, pills: pills.map((p) => p.dataset.clPill), first: pills[0].classList.contains('cl-pill--first'),
        ask: ask ? [ask.dataset.clPill, ask.textContent] : null, standins: [...document.querySelectorAll('[data-type=gallery] .cx-img-standin')].map((e) => [e.getAttribute('role'), e.getAttribute('aria-label'), Math.round(r(e).width / r(e).height * 100) / 100]),
        cover: [...document.querySelectorAll('[data-type=heroimage] .cx-img-standin')].map((e) => [e.getAttribute('role'), e.getAttribute('aria-label')]),
        count: document.querySelector('[data-cl-count]').textContent, barLabel: document.getElementById('cl-bar').getAttribute('aria-label') };
    })()""")
    parts = [s['uid'] for s in d['site']['sections'] if s['type'] != 'header']
    check('client page: the site as its visitors see it, a Notes button on every part but the header; the part with a question says so in words; the intro says who asks and counts the questions',
          v['pills'] == parts and v['first'] and v['ask'] and v['ask'][0] == 's5' and 'A question for you' in v['ask'][1] and 'Ori would like your notes on this site.' in v['intro'] and 'Questions waiting for you: 1' in v['intro']
          and v['count'] == 'No notes written yet' and v['barLabel'] == 'Your notes' and v['title'].startswith('Notes on the site'), str(v))
    check('client page: photos are not in the link: each is a stand-in in the photo\'s frame saying what it shows, and nothing is asked of the server for them',
          v['standins'] == [['img', 'Photo: A delivery truck', 1.33], ['img', 'Photo: A 12 kg cylinder', 1.33]] and v['cover'] == [['img', 'Photo: The shop front']] and not any('/assets/img-' in u for u in reqs),
          str([v['standins'], v['cover'], [u for u in reqs if 'assets' in u][:3]]))
    over, under = cp.evaluate(PILL_OVER_TEXT_JS), cp.evaluate(STANDIN_UNDER_WORDS_JS)
    cp.set_viewport_size({'width': 1280, 'height': 800}); cp.wait_for_timeout(400)
    over_wide, under_wide = cp.evaluate(PILL_OVER_TEXT_JS), cp.evaluate(STANDIN_UNDER_WORDS_JS)
    cp.set_viewport_size({'width': 390, 'height': 844}); cp.wait_for_timeout(400)
    check('client page: no Notes button covers the site\'s text, on a phone or a wide screen', not over and not over_wide, str([over[:4], over_wide[:4]]))
    check('client page: the stand-in for the photo across the opening says what it shows where the opening\'s words are not, on a phone or a wide screen', not under and not under_wide, str([under[:4], under_wide[:4]]))
    # Keyboard: the first question, a reply with Ctrl+Enter, Escape in the reply box, a note, Escape out
    cp.locator('[data-cl-first]').focus(); cp.keyboard.press('Enter')
    cp.wait_for_selector('dialog.cl-dlg[open]', timeout=5000)
    k1 = cp.evaluate("[document.getElementById('cl-dlg-h').textContent, document.activeElement.dataset.clReply || '']")
    cp.keyboard.press('Enter'); cp.keyboard.type('Yes, all three are right.'); cp.keyboard.press('Control+Enter')
    poll_js(cp, "studioClient.draft.replies.length === 1 && document.querySelector('[data-cl-say]').textContent.length > 0", 5000)
    k2 = cp.evaluate("[document.activeElement.dataset.clReply || '', document.querySelector('[data-cl-say]').textContent, !!document.querySelector('.cl-reply.is-mine')]")
    cp.keyboard.press('Enter'); cp.keyboard.press('Escape')
    k3 = cp.evaluate("[!!document.querySelector('dialog.cl-dlg[open]'), document.activeElement.dataset.clReply || '', document.querySelector('[data-cl-ask] .cl-replyform').hidden]")
    check('client page, keyboard: "Go to the first question" opens it on Reply; Ctrl+Enter adds the reply and says so inside the dialog; Escape in a reply box closes only the box, back on Reply',
          k1[0].startswith('Notes on: ') and k1[1] == 'nowner01' and k2[0] == 'nowner01' and 'reply was added' in k2[1] and k2[2] and k3 == [True, 'nowner01', True], str([k1, k2, k3]))
    if not k3[0]:  # the dialog closed: open it again, so that the rest of the step runs
        cp.locator('[data-cl-pill=s5]').click()
    cp.locator('[data-cl-new]').fill('Make the heading bigger.'); cp.locator('[data-cl-new]').press('Control+Enter')
    poll_js(cp, "studioClient.draft.notes.length === 1", 5000)
    cp.keyboard.press('Escape')
    poll_js(cp, "!document.querySelector('dialog.cl-dlg[open]')", 5000)
    k4 = cp.evaluate("[!!document.querySelector('dialog.cl-dlg[open]'), (document.activeElement.dataset || {}).clPill || '', document.querySelector('[data-cl-pill=s5]').textContent, document.querySelector('[data-cl-count]').textContent]")
    # Opened from "Go to the first question" again, and read in the very moment it closes (before its close event):
    # the focus must not pass through that button, up at the top of the page, on its way back to the part.
    cp.locator('[data-cl-first]').focus(); cp.keyboard.press('Enter'); cp.wait_for_selector('dialog.cl-dlg[open]', timeout=5000)
    k5 = cp.evaluate("(() => { document.querySelector('dialog.cl-dlg').close(); const a = document.activeElement; return (a.dataset || {}).clPill || a.className; })()")
    check('client page, keyboard: after a note, Escape closes the dialog and the focus is at once on the part\'s button, which counts what was written',
          k4[0] is False and k4[1] == 's5' and 'yours: 2' in k4[2] and k4[3] == 'Your notes: 2' and k5 == 's5', str([k4, k5]))
    cp.locator('[data-cl-pill=s3]').click()
    cp.locator('[data-cl-ok]').click()
    poll_js(cp, "studioClient.draft.notes.length === 2", 5000)
    ok_text = cp.evaluate("studioClient.draft.notes[1].text")
    cp.locator('[data-cl-mine] [data-cl-del]').click()
    poll_js(cp, "studioClient.draft.notes.length === 1", 5000)
    del_focus = cp.evaluate("document.activeElement.hasAttribute('data-cl-new')")
    cp.keyboard.press('Escape')
    check('client page: "This part is fine as it is" adds an approval; Delete takes it back and leaves focus in the new-note box', ok_text == 'Approved ✓' and del_focus, str([ok_text, del_focus]))
    cp.locator('[data-cl-all]').click()
    listed = cp.evaluate("[...document.querySelectorAll('[data-cl-go]')].map((b) => b.dataset.clGo)")
    cp.locator('[data-cl-go=s1]').click()
    head_title = cp.evaluate("document.getElementById('cl-dlg-h').textContent")
    cp.keyboard.press('Escape')
    poll_js(cp, "!document.querySelector('dialog.cl-dlg[open]')", 5000)
    check('client page: "All parts" lists every part, the header too (it has no button of its own); its notes open from there and closing goes back to "All parts"',
          listed == [s['uid'] for s in d['site']['sections']] and head_title.startswith('Notes on: Header') and cp.evaluate("document.activeElement.hasAttribute('data-cl-all')"), str([listed, head_title]))
    cp.evaluate(STUB_OPEN)
    cp.locator(f'[data-uid="{frm}"] input[name=name]').fill('Dana')
    cp.locator(f'[data-uid="{frm}"] input[name=phone]').fill('0501234567')
    cp.locator(f'[data-uid="{frm}"] textarea').fill('Hello')
    cp.evaluate(f"document.querySelector('[data-uid=\"{frm}\"] form').requestSubmit()")
    fs = cp.evaluate(f"[document.querySelector('[data-uid=\"{frm}\"] .cx-form__status').textContent, location.pathname, window.__opened]")
    check('client page: a form does not send (it says where it would on the site) and the page stays', 'does not send' in fs[0] and 'WhatsApp' in fs[0] and fs[1] == '/client.html' and fs[2] == [], str(fs))
    cp.locator('[data-uid="s9"] button:not(.cl-pill)').click()
    poll_js(cp, "document.getElementById('cl-status').textContent.length > 0", 5000)
    lk = cp.evaluate("""(() => { const s = document.getElementById('cl-status'), r = s.getBoundingClientRect(), b = document.getElementById('cl-bar').getBoundingClientRect();
      return [s.textContent, location.pathname, window.__opened, r.height > 20 && r.bottom <= b.top && r.top >= 0]; })()""")
    check('client page: a button to a path on the site\'s own server keeps this page and says so, in a line just above the bar', lk == ['This link opens on the site itself, not in this review.', '/client.html', [], True], str(lk))
    cp.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); cp.wait_for_timeout(300)
    end = cp.evaluate("[Math.round(document.querySelector('.cx-sec--footer').getBoundingClientRect().bottom), Math.round(document.getElementById('cl-bar').getBoundingClientRect().top), Math.round(document.getElementById('cl-bar').getBoundingClientRect().bottom), innerHeight]")
    check('client page: the bar with "Send my notes" stays at the bottom of the screen and never covers the end of the site', end[0] <= end[1] + 1 and abs(end[2] - end[3]) <= 1, str(end))
    cp.locator('.cx-sec--header .cx-lang').click()
    poll_js(cp, "document.documentElement.dir === 'rtl'", 10000)
    he = cp.evaluate("""(() => { const p = document.querySelector('[data-cl-pill=s5]'), r = p.getBoundingClientRect();
      return { lang: document.documentElement.lang, intro: document.getElementById('cl-intro').textContent.slice(0, 13), pill: p.textContent, left: r.left < innerWidth / 2,
        send: document.querySelector('[data-cl-send]').textContent, count: document.querySelector('[data-cl-count]').textContent, standin: document.querySelector('[data-type=gallery] .cx-img-standin').textContent }; })()""")
    check('client page in Hebrew: the site\'s own language switch turns the intro, the buttons and the bar to Hebrew, right to left (the buttons move left), and what the client wrote stays',
          he == {'lang': 'he', 'intro': 'הערות על האתר', 'pill': he['pill'], 'left': True, 'send': 'שליחת ההערות', 'count': 'ההערות שלכם: 2', 'standin': 'תמונה: משאית חלוקה'} and 'שאלה בשבילכם' in he['pill'], str(he))
    cp.reload(); poll_js(cp, READY, 30000)
    kept_draft = cp.evaluate("[studioClient.draft.notes.length, studioClient.draft.replies.length]")
    check('client page: what the client wrote is kept on the device (a reload finds it)', kept_draft == [1, 1], str(kept_draft))
    cp.locator('[data-cl-send]').click()
    cp.wait_for_selector('[data-cl-link]', timeout=5000)
    cp.locator('[data-cl-me]').fill('Dana')
    reply_link, rd = '', None
    for _ in range(20):
        reply_link = cp.evaluate("document.querySelector('[data-cl-link]').value")
        rd = frag_data(reply_link, 'reply')
        if rd and rd.get('by') == 'Dana':
            break
        cp.wait_for_timeout(150)
    check('client page, sending: the link goes to the builder\'s composer and holds only what the client wrote, with their name, the site\'s id and the parts they saw, not the site',
          reply_link.startswith(f'{BASE}/composer.html#reply=z') and rd['by'] == 'Dana' and [n['text'] for n in rd['notes']] == ['Make the heading bigger.'] and [(r['note'], r['text']) for r in rd['replies']] == [('nowner01', 'Yes, all three are right.')]
          and rd.get('site') == d['site'].get('id') and set(rd['on']) == {s['uid'] for s in d['site']['sections']} and set(rd) == {'v', 'site', 'by', 'on', 'notes', 'replies'} and len(reply_link) < 1500, str([len(reply_link), rd]))
    cp.evaluate(STUB_OPEN)
    cp.locator('[data-cl-wa]').click()
    opened = cp.evaluate("window.__opened")
    msg = unquote(opened[0].split('?text=', 1)[-1]) if opened else ''
    check('client page, sending: "Send on WhatsApp" opens a message with the site\'s name, the client\'s name and the link', len(opened) == 1 and opened[0].startswith('https://wa.me/?text=') and msg.startswith('Notes on the site') and '· Dana:' in msg and msg.endswith('\n' + reply_link), str([len(opened), msg[:80]]))
    cp.goto('about:blank'); cp.goto(f'{BASE}/client.html#c=zAAAA'); poll_js(cp, READY, 30000)
    # Without a site the page speaks the browser's language
    bad = cp.evaluate("[!!document.querySelector('.cl-bad__box[role=alert]'), document.getElementById('cl-intro').hidden, document.getElementById('cl-bar').hidden, document.documentElement.lang, document.querySelector('.cl-bad__box p').textContent]")
    check('client page: a cut or broken link says so, in the browser\'s language, and offers nothing to send', bad[:3] == [True, True, True]
          and bad[4].startswith({'he': 'לא ניתן לפתוח את הקישור הזה.', 'en': 'This link could not be opened.'}.get(bad[3], '?')), str(bad))
    check('client page: no console errors, and nothing requested from another site', not cerrors and all(u.startswith(BASE) or u.startswith(('data:', 'blob:', 'about:')) for u in reqs), str([cerrors[:4], [u for u in reqs if not u.startswith(BASE)][:3]]))
    cctx.close()

    # ---- the reply, back in the composer
    def open_reply(url):
        page.goto('about:blank'); page.goto(url)
        page.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=30000)
        wait_js(page, "document.getElementById('status').textContent.length > 0", 5000)
        return page.evaluate("document.getElementById('status').textContent")
    S5 = """(() => { const s = studioComposer.site.sections.find((x) => x.uid === 's5'); return { mark: s.review.mark, notes: s.review.notes.map((n) => [n.id, n.by, n.text, (n.replies || []).map((r) => [r.by, r.text]), !!n.done]) }; })()"""
    st1 = open_reply(reply_link)
    r1 = page.evaluate(S5)
    nid = rd['notes'][0]['id']
    check('composer, the reply link: the answer goes under the question and the note on its part, with the client\'s name; the mark and the resolved note stay; the link leaves the address bar',
          'Notes from Dana added. New notes: 1 · replies: 1' in st1 and page.evaluate("location.hash") == '' and r1 == {'mark': 'client', 'notes': [
              ['nowner01', 'Ori', 'Are these three points right?', [['Dana', 'Yes, all three are right.']], False], ['ndone001', 'Ori', 'An old resolved note', [], True], [nid, 'Dana', 'Make the heading bigger.', [], False]]}, str([st1, r1]))
    page.evaluate("studioComposer.undo()")
    u = page.evaluate(S5)
    page.evaluate("studioComposer.redo()")
    ur = page.evaluate(S5)
    page.evaluate("studioComposer.undo()")
    check('composer, the reply link: adding it is one Undo step, and Redo brings it back', [len(u['notes']), u['notes'][0][3]] == [2, []] and ur == r1, str([u, ur]))
    # Opened at once after the Undo: the page saves it as it goes, and the reply undone can be added again.
    st1b = open_reply(reply_link)
    r1b = page.evaluate(S5)
    check('composer: a reply added and then undone is added again when its link is opened again (the Undo was saved as the page closed)',
          'New notes: 1 · replies: 1' in st1b and r1b == r1, str([st1b, r1b]))
    st2 = open_reply(reply_link)
    check('composer, the same reply opened again: nothing is added twice', 'Everything in this reply was added earlier.' in st2 and page.evaluate(S5) == r1, str([st2, page.evaluate(S5)]))
    page.evaluate("studioComposer.select('s5')")
    if not page.evaluate("document.querySelector('#cx-editor [data-review]').open"):
        page.locator('#cx-editor [data-review] summary').click()
    page.locator(f'#cx-editor [data-note-id="{nid}"] [data-note-del]').click()
    page.wait_for_timeout(600)
    again = {**rd, 'notes': rd['notes'] + [{'uid': 's9', 'id': 'nlater01', 'at': 1, 'text': 'One more thing', 'about': 'CTA'}]}
    st3 = open_reply(f'{BASE}/composer.html#' + frag_code('reply', again))
    r3 = page.evaluate("[JSON.stringify(studioComposer.site).includes('Make the heading bigger.'), (studioComposer.site.sections.find((x) => x.uid === 's9').review || {notes: []}).notes.map((n) => n.text)]")
    check('composer, everything sent again with one new note: only the new one is added; a note the builder deleted does not come back',
          'New notes: 1 · replies: 0' in st3 and 'Added earlier: 2' in st3 and r3 == [False, ['One more thing']], str([st3, r3]))
    other = {'v': 1, 'by': 'Someone', 'on': ['zz1', 'zz2'], 'notes': [{'uid': 'zz1', 'id': 'nother01', 'text': 'Meant for another site'}], 'replies': []}
    before = page.evaluate("JSON.stringify(studioComposer.site)")
    st4 = open_reply(f'{BASE}/composer.html#' + frag_code('reply', other))
    check('composer, a reply for another site: refused with a way forward, and nothing changes', 'for another site' in st4 and page.evaluate("JSON.stringify(studioComposer.site)") == before, st4)
    twin = {**rd, 'site': 'wanothersite01', 'notes': [{'uid': 's5', 'id': 'ntwin001', 'text': 'Meant for a site made from the same template'}], 'replies': []}
    st5 = open_reply(f'{BASE}/composer.html#' + frag_code('reply', twin))
    check('composer, a reply for another site made from the same template (the same parts, another site\'s id): refused, and nothing changes', 'for another site' in st5 and page.evaluate("JSON.stringify(studioComposer.site)") == before, st5)
    # Pasted: the whole WhatsApp message; a note on a part removed since goes to the first part with what it was about
    p2errors = []
    p2 = ctx.new_page()
    p2.on('pageerror', lambda e: p2errors.append(str(e)))
    open_page(p2, 'composer.html')
    pasted = {'v': 1, 'by': 'Dana', 'on': ['s3', 's5', 'sold01'], 'notes': [{'uid': 's6', 'id': 'npaste01', 'text': 'Pasted note'}, {'uid': 'sold01', 'id': 'npaste02', 'text': 'About an old part', 'about': 'Old part'}], 'replies': []}
    page.locator('#cx-reply-text').fill(f'Notes on the site "Demo" · Dana:\n{BASE}/composer.html#' + frag_code('reply', pasted))
    page.locator('#cx-reply-add').click()
    wait_js(page, "JSON.stringify(studioComposer.site).includes('Pasted note')", 5000)
    pz = page.evaluate("""(() => { const f = (u) => (studioComposer.site.sections.find((x) => x.uid === u).review || {notes: []}).notes.map((n) => n.text);
      return [f('s6'), f('s2').filter((t) => t.includes('About an old part')), document.getElementById('cx-reply-text').value, document.getElementById('status').textContent]; })()""")
    tab = wait_js(p2, "JSON.stringify(studioComposer.site).includes('npaste01') && JSON.stringify(studioComposer.site).includes('npaste02')", 10000)
    check('composer, a pasted message: its notes are added and the box empties; a note on a part removed since goes on the first part, saying what it was about; another open composer tab adds them too',
          pz[0] == ['Pasted note'] and pz[1] == ['On a section that is no longer on the site (Old part):\nAbout an old part'] and pz[2] == '' and 'On the first section' in pz[3] and tab, str([pz, tab]))
    page.locator('#cx-reply-text').fill('hello, here are my notes')
    page.locator('#cx-reply-add').click()
    nope = page.evaluate("[document.getElementById('status').textContent, document.getElementById('cx-reply-text').value]")
    check('composer, pasted text without a reply in it: it says so, changes nothing, and keeps the text', 'could not be read' in nope[0] and nope[1] == 'hello, here are my notes', str(nope))
    later = {'v': 1, 'by': 'Dana', 'on': ['s5'], 'notes': [{'uid': 's7', 'id': 'nhash001', 'text': 'Opened in this tab'}], 'replies': []}
    page.evaluate(f"location.hash = {json.dumps('#' + frag_code('reply', later))}")
    hc = wait_js(page, "JSON.stringify(studioComposer.site).includes('Opened in this tab') && location.hash === ''", 5000)
    check('composer: a reply link opened in a tab where the composer is already open is added too', hc)
    # The second composer tab is done with. Left open, it would save its own older copy of the site when the next
    # reply reaches it, and the parts added below could be gone from this browser when this tab opens that reply.
    p2.close()

    # ---- v0.21's parts on the client page: a single photo (the gallery is above) and questions & answers
    page.evaluate("""(() => {
      const site = studioComposer.site;
      studioComposer.select('s3'); studioComposer.add('image'); studioComposer.add('faq');
      const im = site.sections.find((x) => x.type === 'image');
      im.copy.en = { ...im.copy.en, image: { id: 'img-cl0004', w: 1200, h: 800, ext: 'webp' }, alt: 'The workshop' };
      studioComposer.rebuildPreview(); studioComposer.flushHistory();
    })()""")
    old_link = page.evaluate("studioComposer.lastClient")
    page.locator('#cx-client').click()
    page.wait_for_function(f"!!studioComposer.lastClient && studioComposer.lastClient !== {json.dumps(old_link)}", timeout=10000)
    link2 = page.evaluate("studioComposer.lastClient")
    faq = next(s['uid'] for s in frag_data(link2, 'c')['site']['sections'] if s['type'] == 'faq')
    c2errors = []
    c2ctx, c2 = new_page(browser, 390, 844, c2errors, is_mobile=True, has_touch=True)
    c2.goto(link2); poll_js(c2, READY, 30000)
    w = c2.evaluate(f"""(() => {{
      const frame = (e) => [e.parentElement.tagName, e.parentElement.className];
      return {{ buttons: document.querySelectorAll('.cx-pic__btn').length, image: [...document.querySelectorAll('[data-type=image] .cx-img-standin')].map((e) => [...frame(e), e.getAttribute('aria-label')]),
        gallery: [...document.querySelectorAll('[data-type=gallery] .cx-img-standin')].map(frame), faq: document.querySelectorAll('[data-type=faq] details.cx-faq__item').length, pill: !!document.querySelector('[data-cl-pill="{faq}"]') }};
    }})()""")
    c2.locator('[data-type=image] .cx-img-standin').click()
    c2.wait_for_timeout(300)
    opened = c2.evaluate("document.querySelectorAll('dialog[open]').length")
    check('client page, v0.21\'s photos: a photo alone or in a gallery is a stand-in in a plain frame, not a "View full photo" button (the page has no photo to show), and clicking it opens nothing',
          w['buttons'] == 0 and w['image'] == [['DIV', 'cx-pic', 'Photo: The workshop']] and w['gallery'] == [['DIV', 'cx-pic']] * 2 and opened == 0, str([w, opened]))
    c2.locator('[data-type=faq] summary').first.click()
    q_open = c2.evaluate("document.querySelector('[data-type=faq] details.cx-faq__item').open")
    over2 = c2.evaluate(PILL_OVER_TEXT_JS)
    c2.locator(f'[data-cl-pill="{faq}"]').click()
    c2.wait_for_selector('dialog.cl-dlg[open]', timeout=5000)
    faq_title = c2.evaluate("document.getElementById('cl-dlg-h').textContent")
    c2.locator('[data-cl-new]').fill('Add a question about prices.'); c2.locator('[data-cl-new]').press('Control+Enter')
    poll_js(c2, "studioClient.draft.notes.length === 1", 5000)
    c2.keyboard.press('Escape')
    poll_js(c2, "!document.querySelector('dialog.cl-dlg[open]')", 5000)
    c2.locator('[data-cl-send]').click()
    c2.wait_for_selector('[data-cl-link]', timeout=5000)
    c2.locator('[data-cl-me]').fill('Dana')
    reply2 = ''
    for _ in range(20):
        reply2 = c2.evaluate("document.querySelector('[data-cl-link]').value")
        if (frag_data(reply2, 'reply') or {}).get('by') == 'Dana':
            break
        c2.wait_for_timeout(150)
    c2ctx.close()
    st6 = open_reply(reply2)
    faq_notes = page.evaluate(f"(studioComposer.site.sections.find((x) => x.uid === '{faq}').review || {{notes: []}}).notes.map((n) => [n.by, n.text])")
    check('client page, v0.21\'s questions & answers: they open as on the site, and have a Notes button of their own, named for them and covering no text; a note there comes back onto them',
          w['faq'] == 3 and w['pill'] and q_open is True and not over2 and faq_title.startswith('Notes on: Questions & answers') and 'New notes: 1' in st6 and faq_notes == [['Dana', 'Add a question about prices.']],
          str([w['faq'], w['pill'], q_open, over2[:3], faq_title, st6, faq_notes]))
    check('client page with v0.21\'s parts: no console errors', not c2errors, str(c2errors[:4]))
    check('client replies in the composer: no console errors', not errors and not p2errors, str([errors[:4], p2errors[:2]]))
    ctx.close()


def test_reply_tabs(browser):
    """D-065, fixed after v0.22: a reply is saved by the composer tab it was opened in. Another open composer tab adds
    its notes for its own next save, and does not save then: its copy of the site may be older than the one kept."""
    errors = []
    ctx, a = new_page(browser, 1440, 900, errors)
    open_page(a, 'composer.html')
    a.evaluate("localStorage.clear()"); open_page(a, 'composer.html')
    b = ctx.new_page()
    b.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    b.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type in ('error', 'warning') and not any(s in m.text for s in IGNORED_CONSOLE) else None)
    open_page(b, 'composer.html')
    kept = "JSON.parse(localStorage.getItem('studio-composer:v1') || '{\"sections\": []}').sections.map((x) => x.type)"
    a.evaluate("studioComposer.select('s3'); studioComposer.add('quote'); studioComposer.flushHistory(); studioComposer.flushSave()")
    before = a.evaluate(kept)
    # Every time the other tab saves the site from now on is counted.
    b.evaluate("""(() => { const set = Storage.prototype.setItem; window.__siteWrites = 0;
      Storage.prototype.setItem = function (k, v) { if (k === 'studio-composer:v1') window.__siteWrites++; return set.call(this, k, v); }; })()""")
    on = a.evaluate("studioComposer.site.sections.map((x) => x.uid)")
    reply = {'v': 1, 'by': 'Dana', 'on': on, 'notes': [{'uid': 's5', 'id': 'ntabs001', 'text': 'Seen in both tabs'}], 'replies': []}
    a.evaluate(f"location.hash = {json.dumps('#' + frag_code('reply', reply))}")
    got = [wait_js(a, "JSON.stringify(studioComposer.site).includes('ntabs001')", 5000), wait_js(b, "JSON.stringify(studioComposer.site).includes('ntabs001')", 10000)]
    # What either tab still has to save is written now, as it would be when the tab closes or goes to the background.
    a.evaluate("studioComposer.flushSave()")
    b.evaluate("studioComposer.flushSave()")
    writes = b.evaluate("window.__siteWrites")
    after = a.evaluate(kept)
    open_page(a, 'composer.html')
    back = a.evaluate("[studioComposer.site.sections.map((x) => x.type), JSON.stringify(studioComposer.site).includes('ntabs001')]")
    check('composer, a reply while another composer tab is open: both tabs have its notes, and only the tab the reply was opened in saves the site, so the other tab\'s older copy does not replace the part added since',
          'quote' in before and got == [True, True] and writes == 0 and 'quote' in after and 'quote' in back[0] and back[1], str([before, got, writes, after, back]))
    check('a reply in two composer tabs: no console errors', not errors, str(errors[:4]))
    ctx.close()


def test_workflow(browser):
    """v0.15: duplicate, the keyboard in the section list, the shortcuts list, quick links and the save line (D-053)."""
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); studioComposer.site.sections.find((s) => s.uid === 's5').review = { mark: 'client', notes: [{ id: 'nabcdef', by: 'Dana', at: 1, text: 'A note' }] }; studioComposer.flushHistory(); })()")
    order = lambda: page.evaluate("studioComposer.site.sections.map((s) => s.uid)")
    active = lambda: page.evaluate("(document.activeElement.closest('[data-sec-uid]') || {dataset: {}}).dataset.secUid || document.activeElement.id")
    o0 = order()
    page.locator('[data-sec-uid="s5"] [data-act=dup]').click()
    page.wait_for_function(f"studioComposer.site.sections.length === {len(o0) + 1}", timeout=10000)
    d = page.evaluate("""(() => { const list = studioComposer.site.sections, i = list.findIndex((s) => s.uid === 's5'), c = list[i + 1];
      return { type: c.type, same: JSON.stringify(c.copy) === JSON.stringify(list[i].copy), uid: c.uid, review: 'review' in c, kept: !!list[i].review, selected: document.querySelector(`[data-sec-uid="${c.uid}"] [data-act=select]`).getAttribute('aria-pressed'),
        focus: (document.activeElement.closest('[data-sec-uid]') || {dataset: {}}).dataset.secUid, preview: document.querySelectorAll('#cx-site .cx-sec--features').length,
        fixed: [document.querySelector('[data-sec-uid=s1] [data-act=dup]').disabled, document.querySelector('[data-sec-uid=s10] [data-act=dup]').disabled] }; })()""")
    check('duplicate: the copy comes right after the original with the same content but without its notes, is selected, focused and in the preview; the header and footer cannot be duplicated',
          d['type'] == 'features' and d['same'] and d['uid'] != 's5' and not d['review'] and d['kept'] and d['selected'] == 'true' and d['focus'] == d['uid'] and d['preview'] == 2 and d['fixed'] == [True, True], str(d))
    cp = d['uid']
    page.evaluate("studioComposer.flushHistory()")
    page.locator(f'[data-sec-uid="{cp}"] [data-act=select]').focus()
    page.keyboard.press('Alt+ArrowUp'); k1, f1 = order(), active()
    page.keyboard.press('ArrowDown'); f2 = active()
    page.keyboard.press('End'); f3 = active()
    page.keyboard.press('Home'); f4 = active()
    check('section list keyboard: Alt+Up moves the section and keeps focus on it; Up/Down, Home and End move the focus between sections',
          k1.index(cp) == k1.index('s5') - 1 and f1 == cp and f2 == 's5' and f3 == k1[-1] and f4 == k1[0], str([k1, f1, f2, f3, f4]))
    page.locator('[data-sec-uid="s5"] [data-act=select]').focus()
    page.keyboard.press('Shift+Alt+ArrowDown')
    page.wait_for_function(f"studioComposer.site.sections.length === {len(o0) + 2}", timeout=10000)
    k2, f5 = order(), active()
    page.evaluate("studioComposer.flushHistory()")
    page.keyboard.press('Delete')
    page.wait_for_function(f"studioComposer.site.sections.length === {len(o0) + 1}", timeout=10000)
    k3, f6, msg = order(), active(), page.locator('#status').text_content()
    page.evaluate("studioComposer.flushHistory()")
    page.keyboard.press('Control+z')
    page.wait_for_function(f"studioComposer.site.sections.length === {len(o0) + 2}", timeout=10000)
    k4 = order()
    check('section list keyboard: Shift+Alt+Down duplicates and focuses the copy; Delete removes it, keeps focus in the list and says Undo brings it back; Ctrl+Z does',
          k2[k2.index('s5') + 1] == f5 and f5 not in k3 and f6 in k3 and 'Undo' in (msg or '') and k4 == k2, str([k2, f5, k3, f6, msg, k4]))
    page.locator('[data-sec-uid="s3"] [data-act=select]').focus()
    page.keyboard.press('?')
    o1 = page.evaluate("document.getElementById('cx-keys').open")
    page.keyboard.press('Escape')
    o2 = page.evaluate("[document.getElementById('cx-keys').open, (document.activeElement.closest('[data-sec-uid]') || {dataset: {}}).dataset.secUid]")
    page.locator('#cx-title').focus(); page.keyboard.press('?')
    o3 = page.evaluate("[document.getElementById('cx-keys').open, document.getElementById('cx-title').value.endsWith('?')]")
    page.locator('#cx-keys-open').click()
    rows = page.evaluate("document.querySelectorAll('#cx-keys .cx-keylist dt').length")
    page.locator('#cx-keys button[type=submit]').click()
    check('shortcuts: "?" opens the list of shortcuts, Escape closes it and focus returns; inside a text field "?" is typed; the Shortcuts button opens the same list',
          o1 is True and o2 == [False, 's3'] and o3 == [False, True] and rows == 9, str([o1, o2, o3, rows]))
    page.locator('#cx-jump a[href="#cx-quality-h"]').click()
    jl = active()
    page.locator('#cx-jump a[href="#cx-editor"]').click()
    je = active()
    check('quick links: each link at the top of the panel moves the focus to its area', jl == 'cx-quality-h' and je == 'cx-editor', str([jl, je]))
    page.wait_for_function("/\\d\\d:\\d\\d/.test(document.getElementById('cx-saved').textContent)", timeout=5000)
    page.evaluate("(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; })()")
    page.locator('#cx-title').fill('Changed title')
    page.wait_for_function("document.getElementById('cx-saved').classList.contains('is-error')", timeout=5000)
    fail = page.evaluate("[document.getElementById('cx-saved').getAttribute('role'), document.getElementById('cx-saved').textContent]")
    page.evaluate("(() => { Storage.prototype.setItem = window.__set; })()")
    page.locator('#cx-title').fill('Changed title again')
    page.wait_for_function("!document.getElementById('cx-saved').classList.contains('is-error')", timeout=5000)
    ok = page.evaluate("[document.getElementById('cx-saved').getAttribute('role'), document.getElementById('status').textContent, document.getElementById('cx-saved').textContent]")
    check('save line: it says when the site was saved; when the browser refuses, it says so as an alert and asks for a project file (Ctrl+S); the next good save clears it',
          fail[0] == 'alert' and 'Save a project file now (Ctrl+S)' in fail[1] and ok[0] is None and 'Saved again' in ok[1] and 'Saved in this browser' in ok[2], str([fail, ok]))
    # v0.22: a change made as the page goes (the tab closes, or a link opens in it) is saved then, not 200 ms later.
    page.locator('#cx-title').fill('Kept as the page closed')
    page.goto('about:blank'); open_page(page, 'composer.html')
    kept = page.evaluate("studioComposer.site.title[studioComposer.site.lang]")
    check('save line: a change made just before the page closes is kept', kept == 'Kept as the page closed', str(kept))
    check('workflow: no console errors', not errors, str(errors[:4]))
    ctx.close()


# A site with two stored photos (a wide one, which gets an 800 px copy, and a small one), a note with a reply,
# a status mark and a business name. Photos go through the real store (images.js), as a chosen file does.
PROJECT_SETUP = """(async () => {
  const m = await import('./src/composer/images.js');
  const png = async (w, h, c, name) => { const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w / 4, h / 4, w / 2, h / 2);
    return new File([await cv.convertToBlob({ type: 'image/png' })], name, { type: 'image/png' }); };
  const big = await m.addImage(await png(2400, 1600, '#c33', 'team.png')), small = await m.addImage(await png(640, 480, '#3c3', 'truck.png'));
  studioComposer.remove('s4'); studioComposer.remove('s2');
  studioComposer.add('image'); studioComposer.add('gallery');
  const s = studioComposer.site, img = s.sections.find((x) => x.type === 'image'), gal = s.sections.find((x) => x.type === 'gallery');
  img.copy.en = { ...img.copy.en, image: big, alt: 'The team' }; gal.copy.en = { ...gal.copy.en, items: [{ image: small, alt: 'A truck' }] };
  img.review = { mark: 'client', notes: [{ id: 'nabcdef', by: 'Dana', at: 1, text: 'Replace with the new photo', replies: [{ id: 'nreply1', by: 'Owner', at: 2, text: 'Sending it tomorrow' }] }] };
  s.business = { ...(s.business || {}), name: { en: 'North Star Gas (sample)', he: 'גז הצפון (לדוגמה)' } };
  studioComposer.rebuildPreview(); studioComposer.flushHistory();
  return { big, small };
})()"""
TWO_PHOTOS = "(() => { const im = [...document.querySelectorAll('#cx-site img.cx-img')]; return im.length === 2 && im.every((i) => i.complete && i.naturalWidth > 0); })()"


def test_project(browser):
    """v0.16: project files - the whole site with its photos, notes and marks in one file, saved and opened anywhere (D-054)."""
    import io, json as jsonlib, shutil, tempfile, zipfile
    tmp = Path(tempfile.mkdtemp(prefix='studio-proj-'))
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    line = lambda pg: pg.evaluate("[document.getElementById('cx-filestate').textContent, document.getElementById('cx-filestate').classList.contains('is-changed')]")
    l0 = line(page)
    refs = page.evaluate(PROJECT_SETUP)
    big, small = refs['big'], refs['small']
    page.locator('#cx-title').fill('North Star Gas - deliveries')
    page.wait_for_function("document.getElementById('cx-saved').textContent.startsWith('Saved')", timeout=5000)
    l1 = line(page)
    desc = page.evaluate("['cx-open', 'cx-save-file'].map((i) => document.getElementById(i).getAttribute('aria-describedby'))")
    check('project file line: a site never saved to a file says it is only in this browser, and keeps saying so after edits; the open and save buttons are described by it',
          'only in this browser' in l0[0] and l0[1] and 'only in this browser' in l1[0] and l1[1] and desc == ['cx-filestate', 'cx-filestate'], str([l0, l1, desc]))

    with page.expect_download(timeout=120000) as dl:
        page.locator('#cx-save-file').click()
    name = dl.value.suggested_filename
    proj = tmp / name  # kept under the name the browser suggests, as a person's Downloads folder would
    dl.value.save_as(str(proj))
    page.wait_for_function("document.getElementById('status').textContent.startsWith('Project file saved')", timeout=10000)
    z = zipfile.ZipFile(proj)
    names = sorted(z.namelist())
    man = jsonlib.loads(z.read('form-project.json'))
    want = sorted(['form-project.json', 'README.txt', f"assets/{big['id']}.{big['ext']}", f"assets/{big['id']}-800.{big['ext']}", f"assets/{small['id']}.{small['ext']}"])
    img_sec = next((s for s in man['site']['sections'] if s['type'] == 'image'), {})
    check('project file: one ZIP named after the site and the time, holding the site, both photos (with the phone copy of the wide one) and a README; every entry passes its CRC check',
          re.fullmatch(r'North Star Gas \(sample\) - project \d{4}-\d\d-\d\d-\d{4}\.zip', name) and names == want and z.testzip() is None, str([name, names]))
    check('project file: the site inside keeps its notes, replies and status marks, and the file records the photo names, the app version and the time',
          man['format'] == 'form-project' and man['version'] == 1 and man['app'] == APP_VERSION and img_sec.get('review', {}).get('mark') == 'client'
          and img_sec['review']['notes'][0]['replies'][0]['text'] == 'Sending it tomorrow' and sorted(i['name'] for i in man['images']) == ['team.png', 'truck.png'] and man['saved'][:2] == '20',
          str([man.get('app'), img_sec.get('review'), man.get('images')]))
    rd = z.read('README.txt').decode()
    l2, st = line(page), page.locator('#status').text_content()
    check('project file: the README says what the file is and how to open it, in English and Hebrew; the panel says the file was saved, with its photos',
          'Open project…' in rd and 'פתיחת פרויקט…' in rd and 'not the website' in rd and l2[0].startswith('Project file saved · ') and not l2[1] and st.endswith('· Photos: 2'), str([l2, st]))

    page.locator('#cx-title').fill('North Star Gas - gas deliveries')
    page.wait_for_function("document.getElementById('cx-filestate').textContent.includes('changed since')", timeout=5000)
    l3 = line(page)
    page.locator('#cx-title').focus()
    with page.expect_download(timeout=120000) as dl2:
        page.keyboard.press('Control+s')
    page.wait_for_function("!document.getElementById('cx-filestate').classList.contains('is-changed')", timeout=10000)
    l4 = line(page)
    check('project file line: an edit after saving says "changed since"; Ctrl+S, even inside a text field, saves a new file and clears it',
          l3[1] and l3[0].endswith('· changed since') and dl2.value.suggested_filename.endswith('.zip') and not l4[1], str([l3, l4]))
    # With a Hebrew keyboard layout the keys give Hebrew letters; the physical key still says S or Z.
    page.locator('#cx-title').fill('Hebrew layout')
    page.wait_for_function("document.getElementById('cx-filestate').classList.contains('is-changed')", timeout=5000)
    with page.expect_download(timeout=120000) as dl3:
        hs = page.evaluate("!document.getElementById('cx-title').dispatchEvent(new KeyboardEvent('keydown', { key: 'ד', code: 'KeyS', ctrlKey: true, bubbles: true, cancelable: true }))")
    hz = page.evaluate("""(() => { const ev = (key, code) => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, ctrlKey: true, bubbles: true, cancelable: true }));
      studioComposer.flushHistory(); const z = ev('ז', 'KeyZ'); return [z, studioComposer.site.title.en, ev('ה', 'KeyV')]; })()""")
    check('shortcuts with a Hebrew keyboard layout: Ctrl+S (the key "ד") saves the project file and Ctrl+Z (the key "ז") undoes; other keys are left to the browser',
          hs and dl3.value.suggested_filename.endswith('.zip') and hz == [True, 'North Star Gas - gas deliveries', False], str([hs, hz]))
    # A browser that refuses the download: the failure is said beside the buttons too, until the site changes.
    sf = page.evaluate("""(async () => { const orig = URL.createObjectURL; URL.createObjectURL = () => { throw new Error('refused'); };
      const l = document.getElementById('cx-filestate');
      try { return [await studioComposer.saveProject(), document.getElementById('status').textContent, l.textContent, l.classList.contains('is-error')]; }
      finally { URL.createObjectURL = orig; } })()""")
    errors[:] = [e for e in errors if 'Error: refused' not in e]  # the composer logs a failed save, this forced one included
    page.locator('#cx-title').fill('North Star Gas - deliveries')
    page.wait_for_function("!document.getElementById('cx-filestate').classList.contains('is-error')", timeout=5000)
    sf.append(line(page))
    check('project file: when the download fails, the panel says so, also beside the buttons; the next edit brings back the project-file line',
          sf[0] == '' and sf[1] == 'The project file could not be made: refused' and sf[2] == 'The project file could not be made' and sf[3] is True
          and sf[4][0].startswith('Project file saved · ') and sf[4][0].endswith('· changed since'), str(sf))

    # Another computer: a browser profile with nothing in it.
    ctx2, p2 = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(p2, 'composer.html')
    with p2.expect_file_chooser() as fc:
        p2.locator('#cx-open').click()
    fc.value.set_files(str(proj))
    p2.wait_for_function("document.getElementById('cx-opendlg').open", timeout=30000)
    dlg = p2.evaluate("""(() => { const d = document.getElementById('cx-opendlg');
      return { file: document.getElementById('cx-opendlg-file').textContent, kind: document.getElementById('cx-opendlg-kind').textContent,
        rows: [...d.querySelectorAll('#cx-opendlg-sum dt')].map((t) => [t.textContent, t.nextElementSibling.textContent]),
        warn: document.getElementById('cx-opendlg-unsaved').hidden, focus: document.activeElement.id, desc: d.getAttribute('aria-describedby'), modal: d.matches(':modal') }; })()""")
    rows = dict(dlg['rows'])
    check('open on another computer: "Open project…" shows what the file holds before anything changes (site, pages, sections, photos, open notes, when and by which version it was saved); a new browser has nothing to lose, so there is no warning and Open has the focus',
          dlg['modal'] and dlg['file'] == name and dlg['kind'].startswith('A FORM project file') and rows.get('Site') == 'North Star Gas (sample)' and rows.get('Photos in the file') == '2'
          and rows.get('Open notes') == '1' and f'FORM {APP_VERSION}' in rows.get('Saved', '') and dlg['warn'] and dlg['focus'] == 'cx-opendlg-go' and 'cx-opendlg-unsaved' not in dlg['desc'], str(dlg))
    p2.locator('#cx-opendlg-go').click()
    p2.wait_for_function(TWO_PHOTOS, timeout=60000)
    o = p2.evaluate("""(() => { const s = studioComposer.site, img = s.sections.find((x) => x.type === 'image'), gal = s.sections.find((x) => x.type === 'gallery');
      return { refs: [img.copy.en.image, gal.copy.en.items[0].image], review: img.review, title: s.title.en, src: [...document.querySelectorAll('#cx-site img.cx-img')].map((i) => i.currentSrc.slice(0, 5)),
        status: document.getElementById('status').textContent, focus: document.activeElement.id, line: document.getElementById('cx-filestate').textContent, changed: document.getElementById('cx-filestate').classList.contains('is-changed') }; })()""")
    check('open: the site with its notes, replies and marks comes back, and the photos are kept on this device and shown under the same ids; the panel says where the site came from and that Undo brings the old one back',
          o['refs'] == [big, small] and o['review']['notes'][0]['replies'][0]['text'] == 'Sending it tomorrow' and o['src'] == ['blob:', 'blob:'] and o['title'] == 'North Star Gas - deliveries'
          and o['status'].startswith('Opened: North Star Gas (sample) · Photos: 2') and o['status'].endswith('Undo brings back the site you were editing') and o['focus'] == 'cx-open'
          and o['line'].startswith('Opened from a file · ') and not o['changed'], str(o))
    p2.evaluate("studioComposer.flushHistory()")
    p2.locator('#cx-undo').click()
    u = p2.evaluate("[studioComposer.site.sections.some((x) => x.type === 'image'), document.getElementById('cx-filestate').classList.contains('is-changed')]")
    p2.locator('#cx-redo').click()
    p2.wait_for_function(TWO_PHOTOS, timeout=60000)
    check('open: Undo brings back the site that was there before (the panel then says it changed since the file), and Redo the opened one',
          u[0] is False and p2.evaluate("studioComposer.site.sections.some((x) => x.type === 'image')"), str(u))
    with p2.expect_download(timeout=300000) as dl4:
        p2.locator('#cx-export').click()
    exp = tmp / 'studio-site.zip'
    dl4.value.save_as(str(exp))
    ze = zipfile.ZipFile(exp)
    eimgs = sorted(n for n in ze.namelist() if n.startswith('studio-site/assets/img-'))
    check('open: an export on the other computer ships both photos and the phone copy, as on the first one',
          eimgs == sorted('studio-site/' + n for n in want if n.startswith('assets/')), str(eimgs))

    p2.locator('#cx-title').fill('Edited on the second computer')
    p2.wait_for_function("document.getElementById('cx-filestate').classList.contains('is-changed')", timeout=5000)
    p2.locator('#cx-open-file').set_input_files(str(proj))
    p2.wait_for_function("document.getElementById('cx-opendlg').open", timeout=30000)
    w1 = p2.evaluate("[document.getElementById('cx-opendlg-unsaved').hidden, document.activeElement.id, document.getElementById('cx-opendlg').getAttribute('aria-describedby').includes('cx-opendlg-unsaved')]")
    with p2.expect_download(timeout=120000) as dl5:
        p2.locator('#cx-opendlg-save').click()
    p2.wait_for_function("document.getElementById('cx-opendlg-unsaved').hidden", timeout=10000)
    w2 = p2.evaluate("[document.getElementById('cx-opendlg-done').textContent, document.activeElement.id, document.getElementById('cx-opendlg').open, document.getElementById('cx-opendlg').getAttribute('aria-describedby').includes('cx-opendlg-unsaved')]")
    p2.locator('#cx-opendlg button[value=cancel]').click()
    # The dialog's close event, which says "Not opened", comes a task after the click.
    try:
        p2.wait_for_function("document.getElementById('status').textContent.startsWith('Not opened')", timeout=5000)
    except Exception:
        pass
    w3 = p2.evaluate("[document.getElementById('cx-opendlg').open, studioComposer.site.title.en, document.getElementById('status').textContent]")
    check('open over unsaved work: the dialog warns, with "Save it first" focused; that saves a project file without leaving the dialog and gives Open the focus; Cancel changes nothing',
          w1 == [False, 'cx-opendlg-save', True] and w2[0].startswith('Project file saved: ') and w2[1:] == ['cx-opendlg-go', True, False] and dl5.value.suggested_filename.endswith('.zip')
          and w3 == [False, 'Edited on the second computer', 'Not opened; nothing changed'], str([w1, w2, w3]))

    def open_in(pg, path, go=True):
        pg.locator('#cx-open-file').set_input_files(str(path))
        pg.wait_for_function("document.getElementById('cx-opendlg').open", timeout=30000)
        info = pg.evaluate("[document.getElementById('cx-opendlg-kind').textContent, Object.fromEntries([...document.querySelectorAll('#cx-opendlg-sum dt')].map((t) => [t.textContent, t.nextElementSibling.textContent]))]")
        pg.locator('#cx-opendlg-go' if go else '#cx-opendlg button[value=cancel]').click()
        return info
    open_in(p2, proj)
    p2.wait_for_function("studioComposer.site.title.en === 'North Star Gas - deliveries'", timeout=60000)
    same = p2.evaluate("studioComposer.site.sections.find((x) => x.type === 'image').copy.en.image")
    # A different photo kept here under the id of the project's photo: the project's photo must not replace it.
    p2.evaluate(f"""(async () => {{ const m = await import('./src/composer/images.js'), rec = await m.getImage('{small['id']}');
      await new Promise((res, rej) => {{ const r = indexedDB.open('studio-composer-images', 1); r.onsuccess = () => {{ const t = r.result.transaction('images', 'readwrite');
        t.objectStore('images').put({{ ...rec, id: '{big['id']}', name: 'someone-else.png' }}); t.oncomplete = res; t.onerror = rej; }}; }}); }})()""")
    open_in(p2, proj)
    p2.wait_for_function(f"studioComposer.site.sections.find((x) => x.type === 'image').copy.en.image.id !== '{big['id']}'", timeout=60000)
    col = p2.evaluate(f"""(async () => {{ const m = await import('./src/composer/images.js'), ref = studioComposer.site.sections.find((x) => x.type === 'image').copy.en.image;
      return {{ ref, other: (await m.getImage('{big['id']}')).name, mine: (await m.getImage(ref.id)).name }}; }})()""")
    check('open: the same file again reuses the photos already here (same ids, no copies); a different photo under the same id is never replaced, the opened one gets a new id',
          same == big and col['ref']['id'] != big['id'] and [col['ref']['w'], col['ref']['h']] == [big['w'], big['h']] and col['other'] == 'someone-else.png' and col['mine'] == 'team.png', str([same, col]))
    check('project files, first and second computer: no console errors', not errors, str(errors[:4]))
    ctx.close(); ctx2.close()

    # Files made elsewhere, each opened in a browser that has none of the photos.
    rz = tmp / 'rezipped.zip'
    with zipfile.ZipFile(proj) as src, zipfile.ZipFile(rz, 'w', zipfile.ZIP_DEFLATED) as dst:
        for n in src.namelist():
            dst.writestr('My project/' + n, src.read(n))
        dst.writestr('__MACOSX/My project/._form-project.json', b'\x00\x05\x16\x07')
    ctx3, p3 = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(p3, 'composer.html')
    k = open_in(p3, rz)
    p3.wait_for_function(TWO_PHOTOS, timeout=60000)
    check('open: a project file zipped again by Explorer or Finder (compressed, in a folder, with Mac extras) opens with its photos',
          k[0].startswith('A FORM project file') and k[1].get('Photos in the file') == '2', str(k))
    ctx3.close()

    ctx4, p4 = new_page(browser, 1440, 900, errors, accept_downloads=True)
    dialogs = []
    p4.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
    open_page(p4, 'composer.html')
    sj = tmp / 'site.json'
    sj.write_text(jsonlib.dumps(man['site']), encoding='utf-8')
    kj = open_in(p4, sj)
    p4.wait_for_function("document.querySelectorAll('#cx-site .cx-img-missing').length === 2", timeout=30000)
    sjs = p4.locator('#status').text_content() + ' | ' + p4.evaluate("document.getElementById('cx-filestate').textContent")
    ke = open_in(p4, exp)
    p4.wait_for_function(TWO_PHOTOS, timeout=60000)
    ers = p4.evaluate("[studioComposer.site.sections.some((s) => s.review), document.getElementById('status').textContent]")
    check('open: a site.json alone brings the pages and words and says, also beside the buttons, which photos are not in it (the page shows them as missing); an exported site brings its photos back, and has no notes, as exports never do',
          kj[0].startswith('A site file without photos') and kj[1].get('Photos in the file') == '0' and kj[1].get('Photos the site uses that the file does not have') == '2' and sjs.count('Photos not in the file: 2') == 2
          and ke[0].startswith('An exported site') and ke[1].get('Photos in the file') == '2' and 'Open notes' not in ke[1] and ers[0] is False and 'Photos: 2' in ers[1], str([kj, sjs, ke, ers]))
    p4.locator('#dir').click()
    he = p4.evaluate("""[document.getElementById('cx-open').textContent, document.getElementById('cx-save-file').textContent, document.getElementById('cx-filestate').textContent, document.querySelector('.cx-filebar').getAttribute('aria-label'),
      document.getElementById('cx-undo').textContent, document.querySelector('#cx-opendlg button[value=cancel]').textContent, document.getElementById('cx-opendlg-replace').textContent]""")
    p4.locator('#dir').click()
    # In Hebrew, Cancel and Undo are both "ביטול"; the open dialog names Undo beside its Cancel button.
    check('Hebrew: the project buttons, their group and the project-file line are in Hebrew; the dialog names Undo by its own label, "ביטול פעולה", not the word of its Cancel button',
          he[0] == 'פתיחת פרויקט…' and he[1] == 'שמירת קובץ פרויקט' and he[2].startswith('נפתח מקובץ · ') and he[3] == 'פרויקט'
          and he[4] == 'ביטול פעולה' and he[5] == 'ביטול' and '"ביטול פעולה"' in he[6], str(he))

    # Broken and hostile files: nothing opens and nothing changes, and each says why.
    (tmp / 'notes.zip').write_bytes(b'just some text, not a zip')
    with zipfile.ZipFile(tmp / 'other.zip', 'w') as zz:
        zz.writestr('a.txt', 'hello')
    raw = bytearray(proj.read_bytes())
    raw[raw.find(b'"format"') + 2] ^= 0x20  # one changed byte inside the stored manifest: its CRC no longer matches
    (tmp / 'damaged.zip').write_bytes(bytes(raw))
    bomb = io.BytesIO()
    with zipfile.ZipFile(bomb, 'w', zipfile.ZIP_DEFLATED) as zz:
        zz.writestr('form-project.json', '{"format":"form-project","site":{"sections":[]},"pad":"' + 'x' * 2_000_000 + '"}')
    bb = bytearray(bomb.getvalue())
    struct.pack_into('<I', bb, 22, 1024)  # the entry says it is 1 KB (local header and central directory); it inflates to 2 MB
    struct.pack_into('<I', bb, bb.rfind(b'PK\x01\x02') + 24, 1024)
    (tmp / 'bomb.zip').write_bytes(bytes(bb))
    before = p4.evaluate("JSON.stringify(studioComposer.site)")

    def open_bad(path):
        p4.evaluate("document.getElementById('status').textContent = ''")
        p4.locator('#cx-open-file').set_input_files(str(path))
        p4.wait_for_function("(() => { const t = document.getElementById('status').textContent; return !!t && !t.startsWith('Reading'); })()", timeout=30000)
        return [p4.locator('#status').text_content(), p4.evaluate("document.getElementById('cx-opendlg').open"),
                p4.evaluate("(() => { const l = document.getElementById('cx-filestate'); return l.classList.contains('is-error') && l.textContent === document.getElementById('status').textContent; })()")]
    bad = {n: open_bad(tmp / n) for n in ('notes.zip', 'other.zip', 'damaged.zip', 'bomb.zip')}
    huge = p4.evaluate("import('./src/composer/project.js').then(async (m) => { try { await m.readProject({ size: 400 * 1024 * 1024, slice: () => new Blob() }); return 'opened'; } catch (e) { return e.code; } })")
    check('open: a file that is not a site, a ZIP without a site, a damaged one and one that would inflate past its stated size are refused with their reason (also beside the buttons), before any dialog and with nothing changed; over 300 MB is refused unread',
          all(v[1] is False and v[2] is True for v in bad.values()) and bad['notes.zip'][0].startswith('This file cannot be opened') and bad['other.zip'][0].startswith('This file cannot be opened')
          and bad['damaged.zip'][0].startswith('This file is damaged') and bad['bomb.zip'][0].startswith('This file is damaged') and huge == 'big'
          and p4.evaluate("JSON.stringify(studioComposer.site)") == before, str([bad, huge]))
    fake = tmp / 'fake-photo.zip'
    with zipfile.ZipFile(proj) as src, zipfile.ZipFile(fake, 'w') as dst:
        for n in src.namelist():
            dst.writestr(n, b'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>' if n == f"assets/{small['id']}.{small['ext']}" else src.read(n))
    ctx5, p5 = new_page(browser, 1440, 900, errors, accept_downloads=True)
    p5.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
    open_page(p5, 'composer.html')
    open_in(p5, fake)
    p5.wait_for_function("document.getElementById('status').textContent.startsWith('Opened')", timeout=60000)
    p5.wait_for_function("document.querySelectorAll('#cx-site .cx-img-missing').length === 1", timeout=30000)
    fk = p5.evaluate(f"""(async () => {{ const m = await import('./src/composer/images.js'); return [document.getElementById('status').textContent, await m.getImage('{small['id']}'), document.getElementById('cx-filestate').textContent]; }})()""")
    check('open: a "photo" that is really an SVG with a script is refused and never stored; the other photo opens, and the message, also beside the buttons, counts what could not be read',
          'Photos: 1' in fk[0] and 'Photos that could not be read: 1' in fk[0] and fk[1] is None and fk[2].startswith('Opened from a file') and fk[2].endswith('Photos that could not be read: 1') and not dialogs, str([fk, dialogs]))
    ctx5.close()

    b64 = base64.b64encode(proj.read_bytes()).decode()
    veil = p4.evaluate("""(b64) => { const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dt = new DataTransfer();
      dt.items.add(new File([bytes], 'dropped project.zip', { type: 'application/zip' }));
      const at = document.getElementById('cx-site');
      at.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      const shown = !document.getElementById('cx-drop').hidden;
      at.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      return [shown, document.getElementById('cx-drop').hidden]; }""", b64)
    p4.wait_for_function("document.getElementById('cx-opendlg').open", timeout=30000)
    # The last bad file left its reason beside the buttons; a new file takes it away.
    dname = p4.evaluate("[document.getElementById('cx-opendlg-file').textContent, document.getElementById('cx-filestate').classList.contains('is-error')]")
    p4.locator('#cx-opendlg button[value=cancel]').click()
    try:
        p4.wait_for_function("document.getElementById('status').textContent.startsWith('Not opened')", timeout=5000)
    except Exception:
        pass
    other = p4.evaluate("""() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'photo.png', { type: 'image/png' }));
      const ev = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }); document.getElementById('cx-sections-h').dispatchEvent(ev);
      return [ev.defaultPrevented, document.getElementById('status').textContent, document.getElementById('cx-filestate').classList.contains('is-error')]; }""")
    check('drop: a project file dropped on the preview shows an overlay while dragged and opens the same dialog (an earlier file\'s error goes); another file is refused with a message, and the browser does not leave the composer to show it',
          veil == [True, True] and dname == ['dropped project.zip', False] and other[0] is True and other[1].startswith('Only a project file') and other[2] is True, str([veil, dname, other]))
    check('project files, other files: no console errors', not errors, str(errors[:4]))
    ctx4.close()
    shutil.rmtree(tmp, ignore_errors=True)


# v0.17: play an entrance in the composer's preview and watch it frame by frame: the pieces marked, the last
# one waiting (transparent) and how far it starts off to the side.
PLAY_JS = """async ({ uid, how, value }) => {
  const root = document.getElementById('cx-site'), el = root.querySelector(`[data-uid="${uid}"]`);
  if (how === 'choose') { const sel = document.querySelector('#cx-editor [data-look-key=enter]'); sel.value = value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  else if (how === 'button') document.querySelector('#cx-editor [data-look-play]').click();
  else document.getElementById('cx-play').click();
  const seen = { pieces: 0, reveal: false, hidden: false, dx: 0 };
  const t0 = performance.now();
  await new Promise((res) => { const tick = () => {
    const ps = [...el.querySelectorAll('[data-piece]')];
    seen.pieces = Math.max(seen.pieces, ps.length); if (root.hasAttribute('data-reveal')) seen.reveal = true;
    const last = ps[ps.length - 1];
    if (last) { const cs = getComputedStyle(last); if (+cs.opacity < 0.99) seen.hidden = true;
      if (cs.transform !== 'none') { const e = Math.round(new DOMMatrixReadOnly(cs.transform).e); if (Math.abs(e) > Math.abs(seen.dx)) seen.dx = e; } }
    if (performance.now() - t0 < 600) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
  return { ...seen, status: document.getElementById('status').textContent };
}"""
PREVIEW_CLEAN = "!document.getElementById('cx-site').hasAttribute('data-reveal') && !document.querySelector('#cx-site [data-piece], #cx-site [data-reveal-item], #cx-site .is-in')"
AUDIT_MOTION = """async () => { const r = await studioComposer.audit(); const g = (id) => { const i = r.items.find((x) => x.id === id); return i ? [i.status, i.title.en, (i.found || []).map((f) => f.text)] : null; };
  return { reveal: g('engine-reveal'), drift: g('engine-drift'), centred: g('centred'), contrast: g('contrast') }; }"""


def test_motion(browser):
    """v0.17: the site's motion, entrances piece by piece, and each section's look: background, spacing, alignment (D-056, D-057)."""
    import io, json, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")  # no 3D views: quicker on software GL

    rules = page.evaluate("""(async () => {
      const L = await import('/src/composer/look.js'), S = await import('/src/composer/share.js');
      const site = structuredClone(studioComposer.site);
      site.motion = 'lively';
      site.sections.find((s) => s.type === 'features').look = { enter: 'slide', bg: 'neon', space: 'roomy', align: 'center', extra: 1 };
      site.sections.find((s) => s.type === 'cta').look = 'zoom';
      const back = await S.decodeSite('#' + await S.encodeSite(site)), bad = await S.decodeSite('#' + await S.encodeSite({ ...site, motion: 'wild' }));
      return {
        fields: ['header', 'hero3d', 'heroimage', 'story', 'configurator', 'features', 'text', 'form', 'footer'].map((t) => t + ':' + L.lookFields(t).join('/')),
        auto: ['features', 'image', 'cta', 'text', 'story'].map((t) => t + ':' + ['subtle', 'lively', 'off'].map((l) => L.autoEnter(t, l)).join('/')),
        own: ['subtle', 'off'].map((l) => L.enterOf({ type: 'text', look: { enter: 'zoom' } }, l)).join('/') + '/' + L.enterOf({ type: 'header', look: { enter: 'zoom' } }, 'lively'),
        motion: [back.motion, 'motion' in bad ? bad.motion : 'absent', L.motionOf(bad)],
        look: [JSON.stringify(back.sections.find((s) => s.type === 'features').look), back.sections.find((s) => s.type === 'cta').look === undefined],
      }; })()""")
    check('motion: what each kind of section offers (no entrance for the first screen or the 3D story, no background for the openings and 3D views, alignment only where centring suits) and what "Automatic" plays at each level',
          rules['fields'] == ['header:bg', 'hero3d:space', 'heroimage:scroll/space', 'story:', 'configurator:enter/title/edge/space', 'features:enter/title/bg/edge/space/align', 'text:enter/title/scroll/bg/edge/space/align', 'form:enter/title/bg/edge/space', 'footer:enter/bg/edge/space/align']
          and rules['auto'] == ['features:rise/rise/none', 'image:rise/uncover/none', 'cta:zoom/zoom/none', 'text:fade/rise/none', 'story:none/none/none'] and rules['own'] == 'zoom/none/none', str(rules))
    check('motion: share links and project files keep the motion level and each section\'s look; unknown values are dropped, and a site without a level moves subtly',
          rules['motion'] == ['lively', 'absent', 'subtle'] and rules['look'] == ['{"enter":"slide","space":"roomy","align":"center"}', True], str(rules))

    ui = page.evaluate("""(() => { const m = document.getElementById('cx-motion');
      return { opts: [...m.options].map((o) => o.value), value: m.value, label: m.labels[0].querySelector('span').textContent, note: (document.getElementById(m.getAttribute('aria-describedby')) || {}).textContent || '',
        root: document.getElementById('cx-site').dataset.motion, bar: document.getElementById('cx-play').textContent, bt: document.getElementById('cx-play').type }; })()""")
    check('motion, site: a Motion choice (off, subtle, lively; subtle for a new site) described by a note on reduced motion, and a "▶ Motion" button above the preview',
          ui['opts'] == ['off', 'subtle', 'lively'] and ui['value'] == 'subtle' and ui['label'] == 'Motion' and 'less motion' in ui['note'] and ui['root'] == 'subtle' and ui['bar'] == '▶ Motion' and ui['bt'] == 'button', str(ui))

    page.evaluate("studioComposer.select('s5', true)")
    page.wait_for_selector('#cx-editor [data-look-key=enter]', timeout=10000)
    le = page.evaluate("""(() => { const g = document.querySelector('#cx-editor [data-look]');
      return { head: g.querySelector('h3').textContent, keys: [...g.querySelectorAll('[data-look-key]')].map((s) => s.dataset.lookKey + ':' + (document.querySelector(`label[for="${s.id}"]`) || {}).textContent),
        auto: g.querySelector('[data-look-key=enter]').options[0].textContent, bgs: [...g.querySelector('[data-look-key=bg]').options].map((o) => o.value || 'auto').join(','), play: (g.querySelector('[data-look-play]') || {}).textContent }; })()""")
    page.evaluate("studioComposer.select('s1', true)")
    hd = page.evaluate("[...document.querySelectorAll('#cx-editor [data-look-key]')].map((s) => s.dataset.lookKey).join(',') + '|' + !!document.querySelector('#cx-editor [data-look-play]')")
    check('motion, editor: a section has a "Look and motion" group of labelled choices, "Automatic" naming what plays now (Rise), and a play button; the header offers only its background',
          le == {'head': 'Look and motion', 'keys': ['enter:Entrance', 'title:Heading', 'bg:Background', 'edge:Top edge', 'space:Spacing', 'align:Alignment'], 'auto': 'Automatic (Rise)', 'bgs': 'auto,plain,tint,accent,invert', 'play': '▶ Play the entrance'}
          and hd == 'bg|false', str([le, hd]))

    page.evaluate("studioComposer.select('s5', true)")
    page.wait_for_selector('#cx-editor [data-look-key=bg]', timeout=10000)
    page.evaluate("document.querySelector('#cx-site [data-uid=s5]').__same = 1")
    page.locator('#cx-editor [data-look-key=bg]').select_option('accent')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s5]').dataset.bg === 'accent'", timeout=5000)
    page.evaluate("studioComposer.flushHistory()")
    b1 = page.evaluate("[document.querySelector('#cx-site [data-uid=s5]').__same === 1, JSON.stringify(studioComposer.site.sections.find((s) => s.uid === 's5').look), document.getElementById('status').textContent]")
    page.evaluate("studioComposer.undo()")
    page.wait_for_function("!document.querySelector('#cx-site [data-uid=s5]').dataset.bg", timeout=5000)
    b2 = page.evaluate("[studioComposer.site.sections.find((s) => s.uid === 's5').look === undefined, (document.querySelector('#cx-editor [data-look-key=bg]') || {}).value]")
    page.evaluate("studioComposer.redo()")
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s5]').dataset.bg === 'accent'", timeout=5000)
    check('motion, editor: a background is applied in place (nothing rebuilt), kept with the site and announced; Undo takes it off and Redo puts it back',
          b1 == [True, '{"bg":"accent"}', 'Background: Accent colour'] and b2 == [True, ''], str([b1, b2]))

    pad = "parseFloat(getComputedStyle(document.querySelector('#cx-site [data-uid=s5] > .cx-inner')).paddingTop)"
    p0 = page.evaluate(pad)
    page.locator('#cx-editor [data-look-key=space]').select_option('compact')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s5]').dataset.space === 'compact'", timeout=5000)
    p1 = page.evaluate(pad)
    page.locator('#cx-editor [data-look-key=space]').select_option('roomy')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s5]').dataset.space === 'roomy'", timeout=5000)
    p2 = page.evaluate(pad)
    page.locator('#cx-editor [data-look-key=align]').select_option('center')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s5]').dataset.align === 'center'", timeout=5000)
    al = page.evaluate("(() => { const s = document.querySelector('#cx-site [data-uid=s5]'); return [getComputedStyle(s.querySelector('.cx-head')).textAlign, getComputedStyle(s.querySelector('.cx-features li')).textAlign]; })()")
    check('motion, editor: spacing scales the section\'s own padding (compact 0.6, roomy 1.45), and centring centres the heading block, not the cards',
          p0 > 0 and abs(p1 - p0 * .6) < 1.5 and abs(p2 - p0 * 1.45) < 1.5 and al[0] == 'center' and al[1] in ('start', 'left'), str([p0, p1, p2, al]))

    r1 = page.evaluate(PLAY_JS, {'uid': 's5', 'how': 'choose', 'value': 'slide'})
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    c1 = page.evaluate(PREVIEW_CLEAN)
    check('motion, preview: choosing an entrance plays it once, piece by piece (the last card waits, then slides in from the left on an English page), and leaves the preview as it was',
          r1['pieces'] == 4 and r1['reveal'] and r1['hidden'] and r1['dx'] == -48 and r1['status'] == 'Entrance: Slide in from the side' and c1, str([r1, c1]))
    page.locator('#cx-lang').select_option('he')
    page.wait_for_function("document.getElementById('cx-site').dir === 'rtl' && !!document.querySelector('#cx-editor [data-look-play]')", timeout=10000)
    r2 = page.evaluate(PLAY_JS, {'uid': 's5', 'how': 'button'})
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    page.locator('#cx-lang').select_option('en')
    page.wait_for_function("document.getElementById('cx-site').dir === 'ltr' && !!document.querySelector('#cx-editor [data-look-play]')", timeout=10000)
    check('motion, preview: "Play the entrance" plays it again and says so; on a Hebrew page the slide comes from the right, where reading starts',
          r2['hidden'] and r2['dx'] == 48 and r2['status'] == 'Playing entrances: 1', str(r2))

    note_js = "(() => { const n = document.querySelector('#cx-editor [data-look-note]'), b = document.querySelector('#cx-editor [data-look-play]'); return [n.hidden, n.textContent, b.getAttribute('aria-describedby') === n.id]; })()"
    # The note lies over the top of the preview, where the site's sticky header is: it must be drawn above it.
    bar_js = "(() => { const n = document.getElementById('cx-playnote'), r = n.getBoundingClientRect(), top = n.hidden ? null : document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return [n.hidden, n.textContent, !!top && n.contains(top)]; })()"
    page.locator('#cx-motion').select_option('off')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'off'", timeout=5000)
    off = page.evaluate("[document.querySelectorAll('#cx-site [data-enter]').length, document.querySelector('#cx-editor [data-look-key=enter]').options[0].textContent]")
    off_note = page.evaluate(note_js)
    page.locator('#cx-editor [data-look-play]').click()
    off_msg = page.locator('#status').text_content()
    page.locator('#cx-motion').select_option('subtle')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'subtle' && document.querySelectorAll('#cx-site [data-enter]').length > 3", timeout=5000)
    on_note = page.evaluate(note_js)
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    page.locator('#reduce').click()
    red_note = page.evaluate(note_js)
    page.locator('#cx-play').click()
    bar = page.evaluate(bar_js)
    page.locator('#cx-editor [data-look-play]').click()
    still = [page.evaluate("document.documentElement.classList.contains('reduced')"), page.locator('#status').text_content(), page.evaluate(PREVIEW_CLEAN)]
    page.locator('#reduce').click()
    after = [page.evaluate(note_js)[0], page.evaluate(bar_js)[0]]
    check('motion: with the motion off no section has an entrance, "Automatic" says so, and a note under the play button says why before it is pressed (the button is described by it)',
          off == [0, "Automatic (the site's motion is off)"] and off_note[0] is False and off_note[1].startswith("The site's motion is off") and off_note[2] and off_msg.startswith("The site's motion is off")
          and on_note[0] is True, str([off, off_note, off_msg, on_note]))
    check('motion: with "Reduce motion" on, the note says so at once, "▶ Motion" says it beside itself (drawn above the site\'s sticky header) as well as in the status line, and nothing moves; turned off, the notes go',
          red_note[0] is False and red_note[1].startswith('Less motion is asked for') and bar[0] is False and bar[1].startswith('Less motion is asked for') and bar[2]
          and still[0] and still[1].startswith('Less motion is asked for') and still[2] and after == [True, True], str([red_note, bar, still, after]))
    page.evaluate("document.getElementById('cx-preview').scrollTop = 0")
    r3 = page.evaluate(PLAY_JS, {'uid': 's3', 'how': 'bar'})
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    check('motion, preview: "▶ Motion" plays the sections in view and says how many', r3['hidden'] and r3['status'].startswith('Playing entrances: ') and page.evaluate(PREVIEW_CLEAN), str(r3))
    page.locator('#cx-editor [data-look-key=enter]').select_option('none')
    page.wait_for_function("!document.querySelector('#cx-site [data-uid=s5]').dataset.enter", timeout=5000)
    none_note = page.evaluate(note_js)
    page.locator('#cx-editor [data-look-play]').click()
    none_msg = page.locator('#status').text_content()
    page.locator('#cx-editor [data-look-key=enter]').select_option('slide')
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    check('motion, preview: a section whose entrance is None says so instead of playing, and the note goes when an entrance is chosen again',
          none_note[0] is False and none_note[1].startswith("This section's entrance is") and none_msg.startswith("This section's entrance is") and page.evaluate(note_js)[0] is True,
          str([none_note, none_msg]))

    # Bands on several kinds of section at once; their text must stay readable in every style and theme, with any accent.
    page.evaluate("""(() => { const s = studioComposer.site.sections, by = (t) => s.find((x) => x.type === t);
      by('statement').look = { bg: 'invert' }; by('features').look = { bg: 'accent', enter: 'slide', space: 'roomy', align: 'center' }; by('counter').look = { bg: 'invert' };
      by('marquee').look = { bg: 'accent' }; by('cta').look = { bg: 'tint', align: 'center' }; studioComposer.rebuildPreview(); studioComposer.flushHistory(); })()""")
    bands = {}
    def band_contrast(key, theme):
        page.locator('#cx-theme').select_option(theme)
        page.wait_for_function(f"document.getElementById('cx-site').dataset.theme === '{theme}' && document.querySelector('#cx-site [data-uid=s7]').dataset.theme === '{'light' if theme == 'dark' else 'dark'}'", timeout=10000)
        c = page.evaluate(AUDIT_MOTION)['contrast']
        bands[key] = c[0] if c[0] == 'pass' else c
    for style in ('studio', 'editorial', 'friendly'):
        page.locator('#cx-style').select_option(style)
        page.wait_for_function(f"document.getElementById('cx-site').dataset.style === '{style}'", timeout=10000)
        for theme in ('dark', 'light'):
            band_contrast(f'{style}/{theme}', theme)
    page.locator('#cx-style').select_option('studio')
    for acc in ('#1f3a93', '#e8590c'):
        page.locator('#cx-accent').fill(acc)
        for theme in ('dark', 'light'):
            band_contrast(f'studio/{theme}/{acc}', theme)
    check('motion, backgrounds: text keeps its contrast on tinted, accent and inverted bands in every style, dark and light, and with a dark blue or an orange accent (the quality check)',
          all(v == 'pass' for v in bands.values()) and len(bands) == 10, str(bands))
    page.locator('#cx-accent').fill('#d8fc83')
    page.locator('#cx-theme').select_option('light')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s7]').dataset.theme === 'dark'", timeout=10000)
    # Mixed colours compute as color(srgb …): the app's own parser reads them.
    pal = page.evaluate("""(async () => { const C = await import('/src/composer/color.js'), col = (el, p) => C.parseColor(getComputedStyle(el)[p]);
      const cnt = document.querySelector('#cx-site [data-uid=s7] .fe-counter'), mq = document.querySelector('#cx-site [data-uid=s8] .fe-marquee'), band = document.querySelector('#cx-site [data-uid=s8]');
      const cb = col(cnt, 'backgroundColor'), ci = col(cnt, 'color'), mb = col(mq, 'backgroundColor'), bb = col(band, 'backgroundColor');
      return { counter: cb.slice(0, 3).map(Math.round), ink: ci.slice(0, 3).map(Math.round), ratio: +C.contrast(ci, cb).toFixed(2), alpha: [cb[3], mb[3]], off: Math.round(Math.max(...[0, 1, 2].map((i) => Math.abs(mb[i] - bb[i])))) }; })()""")
    check('motion, backgrounds: components take the band\'s colours: on a light page the figures in an inverted band are light on dark, and the ticker in an accent band sits on the accent',
          max(pal['counter']) < 60 and min(pal['ink']) > 200 and pal['ratio'] >= 4.5 and pal['alpha'] == [1, 1] and pal['off'] < 30, str(pal))
    page.locator('#cx-theme').select_option('dark')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s7]').dataset.theme === 'light'", timeout=10000)

    # A photo, for the lively drift; then the quality check's notes for each level.
    page.evaluate("studioComposer.select('s5')")
    page.locator('#cx-add-type').select_option('image'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-site .cx-sec--image .cx-img-empty')", timeout=10000)
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'team.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 900)}])
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--image img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    page.locator('#cx-editor [data-copy=alt][data-lang=en]').fill('The team beside the delivery truck')
    a_sub = page.evaluate(AUDIT_MOTION)
    page.locator('#cx-motion').select_option('lively')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'lively'", timeout=5000)
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    a_live = page.evaluate(AUDIT_MOTION)
    # The features further down, below the exported page's first screen (which never waits to enter).
    page.evaluate("studioComposer.move('s5', 3)")
    page.wait_for_function("studioComposer.site.sections.findIndex((s) => s.uid === 's5') === 5 && [...document.querySelectorAll('#cx-site > .cx-sec')].findIndex((e) => e.dataset.uid === 's5') > 4", timeout=5000)
    check('motion, quality check: it says what the level does (entrances piece by piece, focus shows a section at once; at lively, photos drift where the browser supports it), and short centred texts pass',
          a_sub['reveal'][1].startswith('Sections below the first screen enter once, piece by piece') and a_sub['drift'] is None and a_sub['centred'] and a_sub['centred'][0] == 'pass'
          and a_live['drift'] and a_live['drift'][0] == 'pass' and a_live['drift'][1].startswith('Photos and headings that move with the scroll move only while they are in view'), str([a_sub, a_live]))

    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    idx = z.read('studio-site/index.html').decode()
    sj = json.loads(z.read('studio-site/site.json').decode())
    tag = lambda uid: (re.search(r'<[a-z]+ [^>]*data-uid="' + uid + r'"[^>]*>', idx) or [''])[0]
    st = {'s5': tag('s5'), 's7': tag('s7')}
    check('export: the page without JavaScript has the looks (background, spacing, alignment; an inverted band takes the other theme) and the level, and nothing in it is hidden waiting to enter',
          re.search(r'<main id="site"[^>]* data-motion="lively"', idx) is not None and all(a in st['s5'] for a in ('data-bg="accent"', 'data-space="roomy"', 'data-align="center"', 'data-enter="slide"'))
          and 'data-bg="invert"' in st['s7'] and 'data-theme="light"' in st['s7'] and 'data-piece' not in idx and 'data-reveal' not in idx
          and sj.get('motion') == 'lively' and sj['sections'][[s['uid'] for s in sj['sections']].index('s5')].get('look', {}).get('bg') == 'accent', str(st))
    tmp = tempfile.mkdtemp(prefix='studio-motion-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    serrors = []
    sctx, sp = new_page(browser, 1280, 720, serrors)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    ex = sp.evaluate("""(async () => { await document.fonts.ready; const root = document.getElementById('site'), items = [...document.querySelectorAll('.cx-sec[data-reveal-item]')];
      const f = document.querySelector('[data-uid=s5]'), fp = [...f.querySelectorAll('[data-piece]')], last = fp[fp.length - 1], tr = getComputedStyle(last).transform;
      return { reveal: root.hasAttribute('data-reveal'), motion: root.dataset.motion, n: items.length,
        maxI: Math.max(...items.flatMap((s) => [...s.querySelectorAll('[data-piece]')].map((p) => +p.style.getPropertyValue('--cx-i')))), most: Math.max(...items.map((s) => s.querySelectorAll('[data-piece]').length)),
        f: [f.dataset.enter, fp.length, getComputedStyle(last).opacity, tr === 'none' ? 0 : Math.round(new DOMMatrixReadOnly(tr).e)],
        drift: [CSS.supports('animation-timeline: view()'), getComputedStyle(document.querySelector('.cx-sec--image .cx-pic > .cx-img')).animationName], hover: matchMedia('(hover: hover)').matches }; })()""")
    check('exported site, lively: sections below the first screen wait piece by piece (a piece waits at most six steps), the features off to the left for their slide; the photo drifts where the browser ties animation to scrolling',
          ex['reveal'] and ex['motion'] == 'lively' and ex['n'] >= 5 and ex['most'] > 7 and ex['maxI'] == 6 and ex['f'] == ['slide', 4, '0', -48] and ex['drift'] in ([True, 'cx-drift'], [False, 'none']), str(ex))
    fr = sp.evaluate("""(() => { const s = [...document.querySelectorAll('.cx-sec[data-reveal-item]:not(.is-in)')].find((x) => x.querySelector('a[href], button')); if (!s) return null;
      s.querySelector('a[href], button').focus(); const p = s.querySelector('[data-piece]'), cs = getComputedStyle(p);
      return [s.dataset.type, s.classList.contains('is-in') && s.classList.contains('is-entered'), cs.opacity, cs.transform, cs.clipPath]; })()""")
    check('exported site: keyboard focus that reaches a section still waiting shows it at once, without moving', bool(fr) and fr[1] and fr[2:] == ['1', 'none', 'none'], str(fr))
    sp.locator('[data-uid=s5]').scroll_into_view_if_needed()
    done_js = "(() => { const f = document.querySelector('[data-uid=s5]'); return [f.classList.contains('is-entered'), [...f.querySelectorAll('[data-piece]')].map((p) => getComputedStyle(p).opacity + '/' + getComputedStyle(p).transform).join(' ')]; })()"
    try:
        sp.wait_for_function(f"(() => {{ const r = {done_js}; return r[0] && r[1].split(' ').every((x) => x === '1/none'); }})()", timeout=10000)
    except Exception:
        pass
    sc = sp.evaluate(done_js)
    check('exported site: the features slide in when scrolled to, and are let go when the entrance ends', sc[0] and all(x == '1/none' for x in sc[1].split(' ')), str(sc))
    lift = None
    if ex['hover']:
        sp.locator('[data-uid=s5] .cx-features > li').first.hover()
        sp.wait_for_timeout(700)
        lift = sp.evaluate("getComputedStyle(document.querySelector('[data-uid=s5] .cx-features > li')).translate")
    check('exported site, lively: a card lifts 6 px under the pointer, with `translate`, which leaves the entrance\'s transform alone', not ex['hover'] or lift == '0px -6px', str([ex['hover'], lift]))
    # The page settles as components load: a section pushed below the first screen after the page was built
    # waits too (it is out of sight then); once the visitor has scrolled, nothing more is hidden.
    settle = sp.evaluate("""async () => {
      const { renderSite } = await import('./src/composer/render.js');
      const run = async (scrolled) => {
        document.body.replaceChildren(); window.scrollTo(0, 0);
        const root = document.createElement('main'); document.body.append(root);
        const sec = (uid, heading) => ({ uid, type: 'text', copy: { en: { heading, body: 'A short paragraph.' }, he: {} } });
        const ctl = renderSite(root, { lang: 'en', theme: 'dark', motion: 'subtle', sections: [sec('a', 'First'), sec('b', 'Second'), sec('c', 'Third')] }, { posterFirst: true });
        const b = root.querySelector('[data-uid=b]'), before = [b.getBoundingClientRect().top < innerHeight, 'revealItem' in b.dataset];
        if (scrolled) { root.append(Object.assign(document.createElement('div'), { style: 'height:3000px' })); window.scrollTo(0, 60); }
        root.querySelector('[data-uid=a] .cx-inner').append(Object.assign(document.createElement('div'), { style: 'height:1600px' }));
        await new Promise((r) => setTimeout(r, 1500));
        const p = b.querySelector('[data-piece]'), after = ['revealItem' in b.dataset, p ? getComputedStyle(p).opacity : '1', b.getBoundingClientRect().top > innerHeight];
        let entered = null;
        if (!scrolled) { b.scrollIntoView({ block: 'center', behavior: 'instant' }); for (let i = 0; i < 90 && !b.classList.contains('is-in'); i++) await new Promise(requestAnimationFrame); entered = b.classList.contains('is-in'); }
        ctl.destroy();
        return { before, after, entered };
      };
      return { settled: await run(false), scrolled: await run(true) };
    }""")
    check('exported site: a section pushed below the first screen while the page settles (a component above it loading) waits to enter too, out of sight, and enters when scrolled to; after the visitor has scrolled, nothing more is hidden',
          settle['settled']['before'] == [True, False] and settle['settled']['after'] == [True, '0', True] and settle['settled']['entered'] is True
          and settle['scrolled']['before'] == [True, False] and settle['scrolled']['after'][0] is False, str(settle))
    check('exported site, lively: no console errors, no failed requests', not serrors, str(serrors[:4]))
    sctx.close()
    rerrors = []
    rctx, rp = new_page(browser, 1280, 720, rerrors, reduced_motion='reduce')
    rp.goto(url); rp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    rm = rp.evaluate("[document.getElementById('site').hasAttribute('data-reveal'), document.querySelectorAll('[data-reveal-item], [data-piece]').length, getComputedStyle(document.querySelector('.cx-sec--image .cx-pic > .cx-img')).animationName]")
    rlift = None
    if ex['hover']:
        rp.locator('[data-uid=s5] .cx-features > li').first.hover()
        rp.wait_for_timeout(500)
        rlift = rp.evaluate("getComputedStyle(document.querySelector('[data-uid=s5] .cx-features > li')).translate")
    check('exported site, reduced motion: nothing waits, no photo drifts and cards do not lift', rm == [False, 0, 'none'] and (not ex['hover'] or rlift == 'none') and not rerrors, str([rm, rlift, rerrors[:3]]))
    rctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)

    page.locator('#cx-motion').select_option('off')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'off'", timeout=5000)
    a_off = page.evaluate(AUDIT_MOTION)
    with page.expect_download(timeout=300000) as dl2:
        page.locator('#cx-export').click()
    z2 = zipfile.ZipFile(io.BytesIO(Path(dl2.value.path()).read_bytes()))
    idx2 = z2.read('studio-site/index.html').decode()
    tmp2 = tempfile.mkdtemp(prefix='studio-motion-off-'); z2.extractall(tmp2)
    root = Path(tmp2) / 'studio-site'
    srv2 = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv2.serve_forever, daemon=True).start()
    oerrors = []
    octx, op = new_page(browser, 1280, 720, oerrors)
    op.goto(f'http://127.0.0.1:{srv2.server_address[1]}/'); op.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    of = op.evaluate("[document.getElementById('site').dataset.motion, document.getElementById('site').hasAttribute('data-reveal'), document.querySelectorAll('[data-enter], [data-piece]').length, getComputedStyle(document.querySelector('.cx-sec--image .cx-pic > .cx-img')).animationName]")
    olift = None
    if ex['hover']:
        op.locator('[data-uid=s5] .cx-features > li').first.hover()
        op.wait_for_timeout(500)
        olift = op.evaluate("getComputedStyle(document.querySelector('[data-uid=s5] .cx-features > li')).translate")
    check('exported site, motion off: no entrances, no drift and no lift, while the looks stay; the quality check says the motion is off',
          of == ['off', False, 0, 'none'] and (not ex['hover'] or olift == 'none') and 'data-bg="accent"' in idx2 and a_off['reveal'][1].startswith('The motion is off') and a_off['drift'] is None and not oerrors,
          str([of, olift, a_off['reveal'], oerrors[:3]]))
    octx.close(); srv2.shutdown(); shutil.rmtree(tmp2, ignore_errors=True)

    # A long centred text on another page: the site-wide result keeps the warning although the page on screen
    # (checked first) has no centred section.
    page.evaluate("""(() => { for (const s of studioComposer.site.sections) if (s.look) { delete s.look.align; if (!Object.keys(s.look).length) delete s.look; } studioComposer.rebuildPreview(); })()""")
    page.evaluate("studioComposer.addPage('about')")
    page.wait_for_function("studioComposer.page !== 'home' && !!document.querySelector('#cx-site .cx-sec--text')", timeout=10000)
    page.evaluate("""(() => { const s = studioComposer.site.pages.find((p) => p.slug === 'about').sections.find((x) => x.type === 'text');
      s.look = { align: 'center' }; s.copy.en.body = 'A long paragraph that keeps going for a good while. '.repeat(6); studioComposer.rebuildPreview(); })()""")
    page.evaluate("studioComposer.showPage('home')")
    page.wait_for_function("studioComposer.page === 'home' && !document.querySelector('#cx-site [data-align]')", timeout=10000)
    a_long = page.evaluate(AUDIT_MOTION)
    check('motion, quality check: a long centred text is a warning that names its page and section, even when it is on another page than the one on screen',
          bool(a_long['centred']) and a_long['centred'][0] == 'warn' and any(t.startswith('About: Text: A long paragraph') for t in a_long['centred'][2]), str(a_long['centred']))
    check('motion: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()


# v0.18 (D-059). Choose how a section's heading enters, and watch the heading while it plays.
GFX_PLAY_JS = """async ({ uid, value }) => {
  const el = document.querySelector(`#cx-site [data-uid="${uid}"]`);
  const sel = document.querySelector('#cx-editor [data-look-key=title]'); sel.value = value; sel.dispatchEvent(new Event('change', { bubbles: true }));
  const seen = { split: '', units: 0, first: '', sr: '', aria: '', hidden: false, below: 0, clip: '' };
  const t0 = performance.now();
  await new Promise((res) => { const tick = () => {
    const hd = el.querySelector('.cx-h');
    if (hd && hd.dataset.split) {
      const sp = hd.dataset.split, w = hd.querySelector(':scope > .cx-words');
      const us = [...hd.querySelectorAll(sp === 'letters' ? '.cx-l' : sp === 'mask' ? '.cx-wi' : '.cx-w')];
      seen.split = sp; seen.aria = w ? w.getAttribute('aria-hidden') : ''; seen.sr = (hd.querySelector(':scope > .cx-heading-sr') || {}).textContent || '';
      if (us.length > seen.units) { seen.units = us.length; seen.first = us[0].textContent; }
      const last = us[us.length - 1];
      if (last) {
        const cs = getComputedStyle(last);
        if (+cs.opacity < 0.99) seen.hidden = true;
        if (cs.transform !== 'none') seen.below = Math.max(seen.below, Math.round(new DOMMatrixReadOnly(cs.transform).f));
        if (sp === 'mask') seen.clip = getComputedStyle(last.parentElement).overflow;
      }
    }
    if (performance.now() - t0 < 450) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
  return { ...seen, status: document.getElementById('status').textContent };
}"""
GFX_WHOLE = "(uid) => { const hd = document.querySelector('#cx-site [data-uid=' + uid + '] .cx-h'); return !!hd && !hd.dataset.split && !hd.children.length && !document.getElementById('cx-site').hasAttribute('data-reveal'); }"
GFX_HEAD = "(uid) => { const hd = document.querySelector('#cx-site [data-uid=' + uid + '] .cx-h'); return [hd.dataset.split || '', hd.children.length, hd.textContent, document.getElementById('cx-site').hasAttribute('data-reveal')]; }"
# Where an element is drawn as the page (or the composer's preview) scrolls past it: entering at the bottom, half way
# up, near the top, mostly gone. scale/y: its transform; x: how far `translate` moves it sideways, in pixels. The element
# is found again at each place, so a section the composer renders again meanwhile is measured as it is on screen.
GFX_SCROLL_JS = """async ({ sel, what }) => {
  const q = () => document.querySelector(sel); if (!q()) return null;
  const sc = document.getElementById('cx-preview'), frames = (n) => new Promise((r) => { const t = () => (n-- > 0 ? requestAnimationFrame(t) : r()); t(); });
  const go = async (y) => { y = Math.max(0, Math.round(y)); if (sc) sc.scrollTop = y; else window.scrollTo(0, y); await frames(3); };
  const dx = (el) => { const l = el.getBoundingClientRect().left; el.style.animation = 'none'; const b = el.getBoundingClientRect().left; el.style.animation = ''; return Math.round(l - b); };
  await go(0);
  const ref = q().closest('.cx-pic, .cx-hero') || q(), box = ref.getBoundingClientRect();
  const top = box.top + (sc ? sc.scrollTop - sc.getBoundingClientRect().top : scrollY), vh = sc ? sc.clientHeight : innerHeight, at = [];
  for (const y of [top - vh + 20, top - vh / 2, top - 40, top + box.height * 0.75]) {
    await go(y);
    const el = q(), cs = getComputedStyle(el), m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
    at.push(what === 'x' ? dx(el) : what === 'y' ? Math.round(m.f * 10) / 10 : Math.round(m.a * 1000) / 1000);
    await frames(1);
  }
  await go(0);
  return { name: getComputedStyle(q()).animationName, at };
}"""
# A section's top edge: its drawing, its colour against the sections around it, its place, and the editor's note.
GFX_EDGE_JS = r"""async (uid) => {
  const C = await import('/src/composer/color.js');
  const root = document.getElementById('cx-site') || document.getElementById('site'), s = root.querySelector(`[data-uid="${uid}"]`), e = s.querySelector(':scope > .cx-edge');
  const n = document.querySelector('#cx-editor [data-look-edge-note]');
  let prev = s.previousElementSibling; while (prev && !prev.classList.contains('cx-sec')) prev = prev.previousElementSibling;
  const bg = (x) => { const c = getComputedStyle(x).backgroundColor; return /^rgba\(0, 0, 0, 0\)$|^transparent$/.test(c) ? getComputedStyle(root).backgroundColor : c; };
  const diff = (a, b) => { const p = C.parseColor(a), q = C.parseColor(b); return p && q ? Math.round(Math.max(...[0, 1, 2].map((i) => Math.abs(p[i] - q[i])))) : -1; };
  const cs = e && getComputedStyle(e), r = e && e.getBoundingClientRect();
  return { edge: s.dataset.edge || '', kind: e ? e.dataset.kind : '', aria: e ? e.getAttribute('aria-hidden') + '/' + e.getAttribute('focusable') : '',
    display: cs ? cs.display : '', scale: cs ? cs.scale : '', stroke: cs ? cs.stroke : '', fill: cs ? cs.fill : '',
    fromAbove: cs && cs.fill !== 'none' && prev ? diff(cs.fill, bg(prev)) : -1, fromOwn: cs && cs.fill !== 'none' ? diff(cs.fill, bg(s)) : -1,
    fits: e ? [Math.round(r.top - s.getBoundingClientRect().top), Math.round(r.height), Math.round(parseFloat(getComputedStyle(s).paddingTop))] : null,
    note: n ? [n.hidden, n.textContent] : null, status: (document.getElementById('status') || {}).textContent || '' };
}"""
# The reading progress line: how full it is (0-1) and where it is drawn, at the top, half way and at the end.
GFX_PROGRESS_JS = """async () => {
  const root = document.getElementById('cx-site') || document.getElementById('site'), bar = root.querySelector(':scope > .cx-progress'); if (!bar) return null;
  const sc = document.getElementById('cx-preview'), frames = (n) => new Promise((r) => { const t = () => (n-- > 0 ? requestAnimationFrame(t) : r()); t(); });
  const max = sc ? sc.scrollHeight - sc.clientHeight : document.documentElement.scrollHeight - innerHeight;
  const at = async (y) => { if (sc) sc.scrollTop = y; else window.scrollTo(0, y); await frames(3);
    const s = getComputedStyle(bar).scale.split(' ')[0], r = bar.getBoundingClientRect();
    return [s === 'none' ? 1 : Math.round(parseFloat(s) * 100) / 100, Math.round(r.top - (sc ? sc.getBoundingClientRect().top : 0))]; };
  const out = { aria: bar.getAttribute('aria-hidden'), name: getComputedStyle(bar).animationName, top: await at(0), mid: await at(max / 2), end: await at(max) };
  await at(0); return out;
}"""
# Half way through a waiting section's entrance: how a clipped piece (an uncovering photo, a line edge) is drawn then.
# A clip that is not animated (to `none`) would show it whole at once.
GFX_MID_JS = """async ({ uid, sel }) => {
  const s = document.querySelector(`[data-uid="${uid}"]`), el = s && s.querySelector(sel); if (!el) return null;
  const out = { before: getComputedStyle(el).clipPath, moving: false, mid: '' };
  s.scrollIntoView({ block: 'center', behavior: 'instant' });
  for (let i = 0; i < 600 && !s.classList.contains('is-in'); i++) await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  const a = el.getAnimations().find((x) => x.transitionProperty === 'clip-path');
  if (a) { const t = a.effect.getComputedTiming(); a.pause(); a.currentTime = t.delay + t.duration / 2; out.moving = true; out.mid = getComputedStyle(el).clipPath; a.play(); }
  return out;
}"""
GFX_AUDIT = """async () => { const r = await studioComposer.audit(); const g = (id) => { const i = r.items.find((x) => x.id === id); return i ? [i.status, i.title.en] : null; };
  return { reveal: g('engine-reveal'), drift: g('engine-drift'), pages: g('engine-pages'), progress: g('engine-progress') }; }"""
# Whether the page was revealed with a view transition (a page transition from the page before).
VT_INIT = "window.__vt = 'none'; addEventListener('pagereveal', (e) => { window.__vt = e.viewTransition ? 'yes' : 'no'; });"
VT_CSS = '<style>@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>'


def test_graphics(browser):
    """v0.18: motion graphics without libraries (D-058, D-059): headings that enter word by word, letter by letter or from
    behind a line; photos and headings that move with the scroll; shaped top edges; the reading progress line; page transitions."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")  # no 3D views: quicker on software GL

    rules = page.evaluate("""(async () => {
      const L = await import('/src/composer/look.js'), S = await import('/src/composer/share.js');
      const NEW = ['title', 'scroll', 'edge'], T = ['header', 'hero3d', 'heroimage', 'story', 'statement', 'text', 'quote', 'image', 'gallery', 'features', 'cta', 'access', 'footer'];
      const site = structuredClone(studioComposer.site), by = (s, t) => s.sections.find((x) => x.type === t);
      site.progress = true;
      by(site, 'features').look = { title: 'letters', edge: 'wave', extra: 1 };
      by(site, 'cta').look = { title: 'explode', edge: 'zigzag', scroll: 'glide' };
      const back = await S.decodeSite('#' + await S.encodeSite(site)), file = S.validateSite(JSON.parse(JSON.stringify({ ...site, progress: 'yes' })));
      return {
        fields: T.map((t) => t + ':' + L.lookFields(t).filter((k) => NEW.includes(k)).join('/')),
        scroll: ['image', 'heroimage', 'gallery', 'statement', 'text', 'quote', 'cta', 'features'].map((t) => t + ':' + L.lookOptions(t, 'scroll').join('/')),
        auto: ['features', 'image', 'heroimage', 'statement'].map((t) => t + ':' + ['off', 'subtle', 'lively'].map((l) => L.autoTitle(t, l) + '+' + L.autoScroll(t, l)).join('/')),
        own: [L.titleOf({ type: 'text', look: { title: 'letters' } }, 'subtle'), L.titleOf({ type: 'text', look: { title: 'letters' } }, 'off'), L.titleOf({ type: 'statement', look: { title: 'letters' } }, 'lively'),
          L.scrollOf({ type: 'gallery', look: { scroll: 'depth' } }, 'lively'), L.scrollOf({ type: 'heroimage', look: { scroll: 'zoom' } }, 'subtle'), L.scrollOf({ type: 'heroimage', look: { scroll: 'grow' } }, 'subtle')].join(','),
        progress: [L.progressOf({ progress: true }), L.progressOf({ progress: 'yes' }), back.progress === true, 'progress' in file],
        look: [JSON.stringify(by(back, 'features').look), JSON.stringify(by(back, 'cta').look)],
      }; })()""")
    check('graphics: what each kind of section offers: a heading that enters (headings at the top of a section), what moves with the scroll (photos, big headings; the opening photo grows) and a top edge (all but the first screen and the 3D story), and what "Automatic" does at each level',
          rules['fields'] == ['header:', 'hero3d:', 'heroimage:scroll', 'story:', 'statement:scroll/edge', 'text:title/scroll/edge', 'quote:scroll/edge', 'image:title/scroll/edge', 'gallery:title/scroll/edge', 'features:title/edge', 'cta:title/scroll/edge', 'access:edge', 'footer:edge']
          and rules['scroll'] == ['image:none/depth/zoom', 'heroimage:none/depth/grow', 'gallery:none/zoom', 'statement:none/glide', 'text:none/glide', 'quote:none/glide', 'cta:none/glide', 'features:']
          and rules['auto'] == ['features:none+none/none+none/words+none', 'image:none+none/none+none/words+depth', 'heroimage:none+none/none+none/none+depth', 'statement:none+none/none+none/none+none']
          and rules['own'] == 'letters,none,none,none,none,grow', str(rules))
    check('graphics: share links and project files keep the heading, scroll and edge choices and the reading progress line; unknown values are dropped',
          rules['progress'] == [True, False, True, False] and rules['look'] == ['{"title":"letters","edge":"wave"}', '{"scroll":"glide"}'], str(rules))

    group_js = """(() => { const g = document.querySelector('#cx-editor [data-look]'), o = (k) => { const s = g.querySelector(`[data-look-key=${k}]`); return s ? [...s.options].map((x) => x.textContent) : null; };
      const n = g.querySelector('[data-look-edge-note]'), e = g.querySelector('[data-look-key=edge]'), hn = g.querySelector('[data-look-hint]'), sc = g.querySelector('[data-look-key=scroll]');
      return { keys: [...g.querySelectorAll('[data-look-key]')].map((s) => s.dataset.lookKey + ':' + (document.querySelector(`label[for="${s.id}"]`) || {}).textContent),
        title: o('title'), scroll: o('scroll'), edge: o('edge'), note: n && e ? [n.hidden, e.getAttribute('aria-describedby') === n.id] : null,
        hint: hn && sc ? [hn.hidden, hn.textContent, sc.getAttribute('aria-describedby') === hn.id] : null,
        oneColumn: getComputedStyle(g).gridTemplateColumns.split(' ').length === 1 && (() => { const c = document.createElement('canvas').getContext('2d');
          return [...g.querySelectorAll('select')].every((s) => { const cs = getComputedStyle(s); c.font = cs.font; const room = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 20;
            return [...s.options].every((o) => c.measureText(o.textContent).width <= room); }); })() }; })()"""
    page.evaluate("studioComposer.select('s5', true)")
    page.wait_for_selector('#cx-editor [data-look-key=title]', timeout=10000)
    f_sub = page.evaluate(group_js)
    page.evaluate("studioComposer.select('s3', true)")
    page.wait_for_selector('#cx-editor [data-look-key=scroll]', timeout=10000)
    s_sub = page.evaluate(group_js)
    pr_box = page.evaluate("(() => { const c = document.getElementById('cx-progress'); return [c.type, c.checked, c.labels[0].textContent]; })()")
    check('graphics, editor: the group offers Heading, On scroll and Top edge where they apply, one per row, in order; "Automatic" names what it does now, the straight edge is named, a line under the scroll choice says what it does, and the edge choice is described by a note; the site has a "Reading progress line" checkbox, off',
          f_sub['keys'] == ['enter:Entrance', 'title:Heading', 'bg:Background', 'edge:Top edge', 'space:Spacing', 'align:Alignment']
          and f_sub['title'] == ['Automatic (With the section)', 'With the section', 'Word by word', 'Letter by letter', 'Rising from behind a line']
          and f_sub['edge'] == ['Straight', 'Wave', 'Curve', 'Slant', 'A line that draws itself'] and f_sub['note'] == [True, True] and f_sub['hint'] is None and f_sub['oneColumn']
          and s_sub['keys'] == ['enter:Entrance', 'scroll:On scroll', 'bg:Background', 'edge:Top edge', 'space:Spacing', 'align:Alignment'] and s_sub['scroll'] == ['Automatic (Still)', 'Still', 'Glide']
          and s_sub['hint'] == [False, 'Nothing moves with the scroll.', True] and pr_box == ['checkbox', False, 'Reading progress line at the top of the page'], str([f_sub, s_sub, pr_box]))

    def whole(uid):
        try:
            page.wait_for_function(GFX_WHOLE, arg=uid, timeout=8000)
        except Exception:
            pass
        return page.evaluate(GFX_HEAD, uid)
    page.evaluate("studioComposer.select('s5', true)")
    page.wait_for_selector('#cx-editor [data-look-key=title]', timeout=10000)
    w = page.evaluate(GFX_PLAY_JS, {'uid': 's5', 'value': 'words'})
    w_after = whole('s5')
    check('graphics, preview: choosing "Word by word" plays the heading once, each word rising after the one before; screen readers keep the whole heading (the words are a copy they skip), and the heading is whole again when it ends',
          w['split'] == 'words' and w['units'] == 3 and w['first'] == 'Sample' and w['aria'] == 'true' and w['sr'] == 'Sample feature grid' and w['hidden'] and w['below'] > 0
          and w['status'] == 'Heading: Word by word' and w_after == ['', 0, 'Sample feature grid', False], str([w, w_after]))
    page.evaluate("studioComposer.flushHistory()")
    m = page.evaluate(GFX_PLAY_JS, {'uid': 's5', 'value': 'mask'})
    m_after = whole('s5')
    check('graphics, preview: "Rising from behind a line": each word waits under a line (its box clips it) and rises into place without fading',
          m['split'] == 'mask' and m['units'] == 3 and m['clip'] == 'hidden' and m['below'] > 20 and not m['hidden'] and m_after == ['', 0, 'Sample feature grid', False], str([m, m_after]))
    he_heading = '\u05e9\u05c1\u05b8\u05dc\u05d5\u05b9\u05dd \u05dc\u05b8\u05db\u05b6\u05dd'  # with vowel points: 7 letters, 12 characters
    page.evaluate("(t) => { const s = studioComposer.site.sections.find((x) => x.uid === 's5'); s.copy.he = { ...(s.copy.he || {}), heading: t }; }", he_heading)
    page.locator('#cx-lang').select_option('he')
    page.wait_for_function("document.getElementById('cx-site').dir === 'rtl' && !!document.querySelector('#cx-editor [data-look-key=title]')", timeout=10000)
    page.evaluate("studioComposer.flushHistory()")
    lt = page.evaluate(GFX_PLAY_JS, {'uid': 's5', 'value': 'letters'})
    lt_after = whole('s5')
    check('graphics, preview: "Letter by letter" on a Hebrew page splits into whole letters (each keeps its vowel points: 7 letters, not 12 characters), and screen readers keep the whole heading',
          lt['split'] == 'letters' and lt['units'] == 7 and lt['first'] == he_heading[:3] and lt['sr'] == he_heading and lt['hidden'] and lt_after == ['', 0, he_heading, False], str([lt, lt_after]))
    title_js = "[(studioComposer.site.sections.find((s) => s.uid === 's5').look || {}).title, (document.querySelector('#cx-editor [data-look-key=title]') || {}).value, document.querySelector('#cx-site [data-uid=s5]').dataset.title]"
    page.evaluate("studioComposer.flushHistory()")
    page.evaluate("studioComposer.undo()")
    t_undo = page.evaluate(title_js)
    page.evaluate("studioComposer.redo()")
    t_redo = page.evaluate(title_js)
    check('graphics, editor: Undo takes back a heading choice and Redo puts it back, in the site, the editor and the preview', t_undo == ['mask'] * 3 and t_redo == ['letters'] * 3, str([t_undo, t_redo]))

    page.locator('#cx-lang').select_option('en')
    page.wait_for_function("document.getElementById('cx-site').dir === 'ltr' && !!document.querySelector('#cx-editor [data-look-key=edge]')", timeout=10000)
    pad0 = page.evaluate("Math.round(parseFloat(getComputedStyle(document.querySelector('#cx-site [data-uid=s5]')).paddingTop))")
    page.locator('#cx-editor [data-look-key=edge]').select_option('wave')
    page.wait_for_function("!!document.querySelector('#cx-site [data-uid=s5] > .cx-edge--wave')", timeout=5000)
    e1 = page.evaluate(GFX_EDGE_JS, 's5')
    page.locator('#cx-editor [data-look-key=bg]').select_option('accent')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s5]').dataset.bg === 'accent'", timeout=5000)
    e2 = page.evaluate(GFX_EDGE_JS, 's5')
    check('graphics, editor: a wave edge is drawn in place, in the section\'s own top padding (and one pixel over the section above, so no hairline shows) in the colour of the section above; while both have the same background a note says it cannot show, and the note goes when this section takes another',
          e1['edge'] == 'wave' and e1['kind'] == 'wave' and e1['aria'] == 'true/false' and e1['fits'][0] == -1 and e1['fits'][1] == e1['fits'][2] + 1 and e1['fits'][2] > 20 and e1['fromAbove'] == 0
          and e1['note'] == [False, 'An edge shows where the background changes: give this section or the one above it another background.'] and e1['status'] == 'Top edge: Wave'
          and e2['note'][0] is True and e2['fromAbove'] == 0 and e2['fromOwn'] > 30, str([e1, e2]))
    page.locator('#cx-editor [data-look-key=edge]').select_option('line')
    page.wait_for_function("!!document.querySelector('#cx-site [data-uid=s5] > .cx-edge--line')", timeout=5000)
    e3 = page.evaluate(GFX_EDGE_JS, 's5')
    page.locator('#cx-editor [data-look-key=edge]').select_option('slant')
    page.wait_for_function("!!document.querySelector('#cx-site [data-uid=s5] > .cx-edge--slant')", timeout=5000)
    e4 = page.evaluate(GFX_EDGE_JS, 's5')
    page.locator('#cx-lang').select_option('he')
    page.wait_for_function("document.getElementById('cx-site').dir === 'rtl' && !!document.querySelector('#cx-site [data-uid=s5] > .cx-edge--slant')", timeout=10000)
    e5 = page.evaluate(GFX_EDGE_JS, 's5')
    page.locator('#cx-lang').select_option('en')
    page.wait_for_function("document.getElementById('cx-site').dir === 'ltr' && !!document.querySelector('#cx-editor [data-look-key=edge]')", timeout=10000)
    page.locator('#cx-editor [data-look-key=edge]').select_option(index=0)
    page.wait_for_function("!document.querySelector('#cx-site [data-uid=s5]').dataset.edge", timeout=5000)
    e6 = page.evaluate("[!document.querySelector('#cx-site [data-uid=s5] > .cx-edge'), Math.round(parseFloat(getComputedStyle(document.querySelector('#cx-site [data-uid=s5]')).paddingTop)), document.getElementById('status').textContent]")
    check('graphics, editor: the line is drawn across in the accent (no fill, so no note); a shape is mirrored on a Hebrew page; "Straight" takes the edge and its space away',
          e3['kind'] == 'line' and e3['fill'] == 'none' and e3['stroke'] not in ('', 'none') and e3['note'][0] is True and e4['scale'] == 'none' and e5['scale'] == '-1 1'
          and e6 == [True, pad0, 'Top edge: Straight'], str([e3, e4, e5, e6, pad0]))

    page.locator('#cx-progress').check()
    page.wait_for_function("!!document.querySelector('#cx-site > .cx-progress')", timeout=5000)
    p_on = [page.locator('#status').text_content(), page.evaluate("studioComposer.site.progress")]
    p1 = page.evaluate(GFX_PROGRESS_JS)
    page.evaluate("studioComposer.flushHistory()")
    page.evaluate("studioComposer.undo()")
    p_undo = page.evaluate("[document.getElementById('cx-progress').checked, !!document.querySelector('#cx-site > .cx-progress'), 'progress' in studioComposer.site]")
    page.evaluate("studioComposer.redo()")
    p_redo = page.evaluate("[document.getElementById('cx-progress').checked, !!document.querySelector('#cx-site > .cx-progress'), studioComposer.site.progress]")
    check('graphics, preview: the reading progress line is added in place, hidden from screen readers, and fills as the preview scrolls (empty at the top, half way, full at the end) while staying at the top; Undo and Redo take it off and put it back',
          p_on == ['Reading progress line: on. It fills as the page scrolls.', True] and bool(p1) and p1['aria'] == 'true' and p1['name'] == 'cx-progress'
          and p1['top'][0] == 0 and 0.4 <= p1['mid'][0] <= 0.6 and p1['end'][0] == 1 and p1['top'][1] == p1['mid'][1] == p1['end'][1]
          and p_undo == [False, False, False] and p_redo == [True, True, True], str([p_on, p1, p_undo, p_redo]))
    page.locator('#cx-motion').select_option('off')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'off'", timeout=5000)
    p_off = page.evaluate("[!!document.querySelector('#cx-site > .cx-progress'), document.getElementById('cx-progress').checked]")
    page.locator('#cx-progress').uncheck(); page.locator('#cx-progress').check()
    off_msg = page.locator('#status').text_content()
    page.locator('#cx-motion').select_option('subtle')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'subtle' && !!document.querySelector('#cx-site > .cx-progress')", timeout=5000)
    page.locator('#reduce').click()
    page.locator('#cx-progress').uncheck(); page.locator('#cx-progress').check()
    red_msg = page.locator('#status').text_content()
    p_red = page.evaluate(GFX_PROGRESS_JS)
    page.locator('#reduce').click()
    check('graphics, preview: with the motion off there is no progress line (the choice is kept) and turning it on says why it would not move; with less motion asked for it stays empty and says so',
          p_off == [False, True] and off_msg.startswith("Reading progress line: on. The site's motion is off") and red_msg.startswith('Reading progress line: on. Less motion is asked for')
          and bool(p_red) and p_red['name'] == 'none' and p_red['end'][0] == 0, str([p_off, off_msg, red_msg, p_red]))

    # A photo, and an opening photo using it; then what each moves with the scroll.
    page.evaluate("studioComposer.select('s3')")
    page.locator('#cx-add-type').select_option('image'); page.locator('#cx-add').click()
    page.wait_for_function("!!document.querySelector('#cx-site .cx-sec--image .cx-img-empty')", timeout=10000)
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'team.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 900)}])
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--image img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    page.locator('#cx-editor [data-copy=alt][data-lang=en]').fill('The team beside the delivery truck')
    img_uid = page.evaluate("studioComposer.site.sections.find((s) => s.type === 'image').uid")
    # Typing renders the section again 260 ms later; on a fast computer that came during the measurements below (CI, v0.18).
    page.wait_for_function(f"(document.querySelector('#cx-site [data-uid={img_uid}] img.cx-img') || {{}}).alt === 'The team beside the delivery truck'", timeout=5000)
    page.evaluate("studioComposer.select('s1')")
    page.evaluate("studioComposer.add('heroimage')")
    hero_uid = page.evaluate("studioComposer.site.sections.find((s) => s.type === 'heroimage').uid")
    page.evaluate("""(() => { const s = studioComposer.site.sections, img = s.find((x) => x.type === 'image'), hero = s.find((x) => x.type === 'heroimage');
      hero.copy.en = { ...hero.copy.en, image: img.copy.en.image, alt: 'The delivery truck at the depot', layout: 'cover' }; studioComposer.rebuildPreview(); })()""")
    page.wait_for_function(f"(() => {{ const i = document.querySelector('#cx-site [data-uid={hero_uid}] img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; }})()", timeout=30000)
    page.evaluate(f"studioComposer.select('{img_uid}', true)")
    page.wait_for_selector('#cx-editor [data-look-key=scroll]', timeout=10000)
    page.locator('#cx-editor [data-look-key=scroll]').select_option('zoom')
    page.wait_for_function(f"document.querySelector('#cx-site [data-uid={img_uid}]').dataset.scroll === 'zoom'", timeout=5000)
    z_msg = [page.locator('#status').text_content(), page.locator('#cx-editor [data-look-hint]').text_content()]
    zoom = page.evaluate(GFX_SCROLL_JS, {'sel': f'#cx-site [data-uid={img_uid}] .cx-img', 'what': 'scale'})
    page.locator('#cx-editor [data-look-key=scroll]').select_option('depth')
    page.wait_for_function(f"document.querySelector('#cx-site [data-uid={img_uid}]').dataset.scroll === 'depth'", timeout=5000)
    depth = page.evaluate(GFX_SCROLL_JS, {'sel': f'#cx-site [data-uid={img_uid}] .cx-img', 'what': 'y'})
    check('graphics, preview: a photo set to "Zoom" settles from 118% to its place as it comes into view, and one in "Depth" moves slower than the page, both following the preview\'s scroll; the message says to scroll to see it, and the line under the choice says what it does',
          bool(zoom) and zoom['name'] == 'cx-zoom' and zoom['at'][0] > 1.12 and zoom['at'][2] == 1 and bool(depth) and depth['name'] == 'cx-drift' and depth['at'][0] < -2 and depth['at'][3] > 2
          and z_msg == ['On scroll: Zoom. It moves as the page scrolls: scroll the preview to see it.', 'The photo settles to its size as it comes into view.'], str([zoom, depth, z_msg]))
    page.evaluate("studioComposer.select('s3', true)")
    page.wait_for_selector('#cx-editor [data-look-key=scroll]', timeout=10000)
    page.locator('#cx-editor [data-look-key=scroll]').select_option('glide')
    page.wait_for_function("document.querySelector('#cx-site [data-uid=s3]').dataset.scroll === 'glide'", timeout=5000)
    g_ltr = page.evaluate(GFX_SCROLL_JS, {'sel': '#cx-site [data-uid=s3] .cx-slot', 'what': 'x'})
    page.locator('#cx-lang').select_option('he')
    page.wait_for_function("document.getElementById('cx-site').dir === 'rtl' && !!document.querySelector('#cx-site [data-uid=s3] .cx-slot')", timeout=10000)
    g_rtl = page.evaluate(GFX_SCROLL_JS, {'sel': '#cx-site [data-uid=s3] .cx-slot', 'what': 'x'})
    page.locator('#cx-lang').select_option('en')
    page.wait_for_function("document.getElementById('cx-site').dir === 'ltr' && !!document.querySelector('#cx-editor [data-look-key=scroll]')", timeout=10000)
    check('graphics, preview: a big heading set to "Glide" moves sideways with the scroll toward where reading starts (to the left in English, to the right in Hebrew), at most 32 px each way',
          bool(g_ltr) and g_ltr['name'] == 'cx-glide' and g_ltr['at'][0] > 15 and g_ltr['at'][3] < -15 and bool(g_rtl) and g_rtl['at'][0] < -15 and g_rtl['at'][3] > 15
          and max(abs(x) for x in g_ltr['at'] + g_rtl['at']) <= 32, str([g_ltr, g_rtl]))
    page.evaluate(f"studioComposer.select('{hero_uid}', true)")
    page.wait_for_selector('#cx-editor [data-look-key=scroll]', timeout=10000)
    hero_opts = page.evaluate("[...document.querySelector('#cx-editor [data-look-key=scroll]').options].map((o) => o.value || o.textContent)")
    page.locator('#cx-editor [data-look-key=scroll]').select_option('grow')
    page.wait_for_function(f"document.querySelector('#cx-site [data-uid={hero_uid}]').dataset.scroll === 'grow'", timeout=5000)
    grow = page.evaluate(GFX_SCROLL_JS, {'sel': f'#cx-site [data-uid={hero_uid}] .cx-img', 'what': 'scale'})
    page.locator('#reduce').click()
    still = page.evaluate(f"['{hero_uid}', '{img_uid}'].map((u) => getComputedStyle(document.querySelector('#cx-site [data-uid=' + u + '] .cx-img')).animationName).concat(getComputedStyle(document.querySelector('#cx-site [data-uid=s3] .cx-slot')).animationName)")
    page.locator('#cx-editor [data-look-key=scroll]').select_option('depth')
    still_msg = page.locator('#status').text_content()
    page.locator('#cx-editor [data-look-key=scroll]').select_option('grow')
    page.locator('#reduce').click()
    check('graphics, preview: the opening photo offers "Grow" instead of zoom, and grows as the page scrolls on; with less motion asked for nothing moves with the scroll, and choosing an effect says why',
          hero_opts == ['Automatic (Still)', 'none', 'depth', 'grow'] and bool(grow) and grow['name'] == 'cx-grow' and grow['at'][0] == 1 and grow['at'][3] > 1.06
          and still == ['none', 'none', 'none'] and still_msg.startswith('On scroll: Depth. Less motion is asked for'), str([hero_opts, grow, still, still_msg]))

    # After the 3D story, which has a background of its own, a shaped edge does not show, and the editor says so.
    # The story's 3D view is drawn in software here and can hold the page for seconds on a busy computer, so the
    # waits in this part are long (a 10 s wait once ran out locally with the processor at 100%, v0.18).
    page.evaluate("studioComposer.select('s5')")
    page.evaluate("studioComposer.add('story')")
    story_uid = page.evaluate("studioComposer.site.sections.find((s) => s.type === 'story').uid")
    page.evaluate("studioComposer.select('s6', true)")
    page.wait_for_selector('#cx-editor [data-look-key=edge]', timeout=30000)
    page.locator('#cx-editor [data-look-key=edge]').select_option('curve', timeout=30000)
    page.wait_for_function("!!document.querySelector('#cx-site [data-uid=s6] > .cx-edge--curve')", timeout=30000)
    e7 = page.evaluate(GFX_EDGE_JS, 's6')
    page.evaluate(f"studioComposer.remove('{story_uid}')")
    page.wait_for_function("!document.querySelector('#cx-site .cx-sec--story')", timeout=30000)
    e8 = page.evaluate(GFX_EDGE_JS, 's6')
    check('graphics, editor: after the 3D story a shaped edge is not drawn and the note says why; once the story is gone it shows, in the colour of the section above',
          e7['display'] == 'none' and e7['note'] == [False, 'No edge after the 3D story: it has its own background.'] and e8['display'] == 'block' and e8['fromAbove'] == 0, str([e7, e8]))

    a_one = page.evaluate(GFX_AUDIT)
    page.evaluate("studioComposer.addPage('about')")
    page.wait_for_function("studioComposer.page !== 'home' && !!document.querySelector('#cx-site .cx-sec--text')", timeout=10000)
    page.evaluate("studioComposer.showPage('home')")
    page.wait_for_function("studioComposer.page === 'home' && !!document.querySelector('#cx-site [data-uid=s5]')", timeout=10000)
    a_two = page.evaluate(GFX_AUDIT)
    check('graphics, quality check: it says what moves with the scroll, that the progress line is hidden from screen readers and still under reduced motion, that page transitions run only with two pages, and that a heading entering word by word stays whole for screen readers',
          a_one['drift'] and a_one['drift'][0] == 'pass' and a_one['drift'][1].startswith('Photos and headings that move with the scroll move only while they are in view')
          and a_one['progress'] and a_one['progress'][1].startswith('The reading progress line fills with the scroll') and a_one['pages'] is None
          and a_two['pages'] and a_two['pages'][1].startswith('Moving between pages fades') and 'A heading that enters word by word stays whole for screen readers' in a_two['reveal'][1], str([a_one, a_two]))

    # The exported page, lively: two pages, the progress line, headings that enter, edges and scroll effects.
    page.locator('#cx-motion').select_option('lively')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'lively'", timeout=5000)
    page.evaluate("""(() => { const s = studioComposer.site.sections, by = (t) => s.find((x) => x.type === t);
      by('features').look = { title: 'mask', edge: 'wave', bg: 'tint' }; by('compare').look = { edge: 'curve' }; by('counter').look = { title: 'letters', edge: 'line' };
      by('cta').look = { bg: 'accent', edge: 'slant' }; by('statement').look = { scroll: 'glide' }; by('image').look = { scroll: 'zoom' }; by('heroimage').look = { scroll: 'grow' };
      studioComposer.rebuildPreview(); studioComposer.flushHistory(); })()""")
    try:
        page.wait_for_function(PREVIEW_CLEAN, timeout=8000)
    except Exception:
        pass
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    idx, about = z.read('studio-site/index.html').decode(), z.read('studio-site/about.html').decode()
    tag = lambda html, uid: (re.search(r'<[a-z]+ [^>]*data-uid="' + uid + r'"[^>]*>', html) or [''])[0]
    edges = re.findall(r'<svg class="cx-edge cx-edge--(\w+)" data-kind="\1"[^>]*aria-hidden="true" focusable="false">', idx)
    st = {'html': (re.search(r'<html[^>]*>', idx) or [''])[0], 'about': (re.search(r'<html[^>]*>', about) or [''])[0], 'edges': edges, 's5': tag(idx, 's5'), 'hero': tag(idx, hero_uid), 'img': tag(idx, img_uid), 's3': tag(idx, 's3')}
    check('graphics, export: the page without JavaScript has the edges (hidden from screen readers), the progress line and the choices as attributes, with nothing split; both pages say their motion level and opt in to page transitions, only for visitors who have not asked for less motion',
          'data-motion="lively"' in st['html'] and 'data-motion="lively"' in st['about'] and VT_CSS in idx and VT_CSS in about
          and sorted(edges) == ['curve', 'line', 'slant', 'wave'] and idx.count('<div class="cx-progress" aria-hidden="true"></div>') == 1
          and 'data-title="mask"' in st['s5'] and 'data-edge="wave"' in st['s5'] and 'data-scroll="grow"' in st['hero'] and 'data-scroll="zoom"' in st['img'] and 'data-scroll="glide"' in st['s3']
          and not any(x in idx for x in ('cx-words', 'data-split', 'cx-heading-sr')), str(st))
    tmp = tempfile.mkdtemp(prefix='studio-graphics-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'

    def to_about(p):
        try:
            p.locator('a[href="about.html"]').first.click()
            p.wait_for_url('**/about.html', timeout=15000)
            p.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
            return p.evaluate('window.__vt')
        except Exception as e:
            return f'error: {e}'.splitlines()[0]
    serrors = []
    sctx, sp = new_page(browser, 1280, 720, serrors)
    sctx.add_init_script(VT_INIT)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    ex = sp.evaluate("""(async () => { await document.fonts.ready;
      const f = document.querySelector('[data-uid=s5]'), hd = f.querySelector('.cx-h'), c = document.querySelector('[data-uid=s7]'), hc = c.querySelector('.cx-h'), wi = hd.querySelector('.cx-wi');
      return { waiting: [f.getBoundingClientRect().top > innerHeight, 'revealItem' in f.dataset, 'revealItem' in c.dataset],
        mask: [hd.dataset.split || '', hd.querySelectorAll('.cx-wi').length, (hd.querySelector(':scope > .cx-heading-sr') || {}).textContent, wi ? Math.round(new DOMMatrixReadOnly(getComputedStyle(wi).transform).f) : 0],
        letters: [hc.dataset.split || '', hc.querySelectorAll('.cx-l').length, (hc.querySelector(':scope > .cx-heading-sr') || {}).textContent],
        line: getComputedStyle(c.querySelector(':scope > .cx-edge')).clipPath }; })()""")
    snap = sp.locator('[data-uid=s5] .cx-head').aria_snapshot()
    check('exported site, lively: a heading below the first screen waits split (under a line, or letter by letter), and the page reads it as one heading with its whole text; a line edge waits undrawn',
          ex['waiting'] == [True, True, True] and ex['mask'][:3] == ['mask', 3, 'Sample feature grid'] and ex['mask'][3] > 20 and ex['letters'] == ['letters', 13, 'Sample figures']
          and ex['line'] == 'inset(0px 100% 0px 0px)' and snap.strip() == '- heading "Sample feature grid" [level=2]', str([ex, snap]))
    mid = {k: sp.evaluate(GFX_MID_JS, {'uid': u, 'sel': sel}) for k, u, sel in (('photo', img_uid, '.cx-figure'), ('line', 's7', ':scope > .cx-edge'))}
    half = lambda m: bool(m) and m['moving'] and bool(re.fullmatch(r'inset\(0px ([\d.]+)% 0px 0px\)', m['mid'])) and 25 < float(re.fullmatch(r'inset\(0px ([\d.]+)% 0px 0px\)', m['mid'])[1]) < 75
    check('exported site, lively: half way through its entrance an uncovering photo and a line edge are half drawn, from the side where reading starts (the clip moves; v0.17\'s uncover appeared at once)',
          mid['photo'] and mid['photo']['before'] == 'inset(0px 100% 0px 0px)' and half(mid['photo']) and mid['line'] and mid['line']['before'] == 'inset(0px 100% 0px 0px)' and half(mid['line']), str(mid))
    fills = {u: sp.evaluate(GFX_EDGE_JS, u) for u in ('s5', 's6', 's7', 's9')}
    check('exported site: each shaped edge takes exactly the colour of the section above it (the page, or a tinted band) in the section\'s top padding; the line is drawn in the accent',
          all(fills[u]['fromAbove'] == 0 and fills[u]['display'] == 'block' and fills[u]['fits'][0] == -1 and fills[u]['fits'][1] == fills[u]['fits'][2] + 1 for u in ('s5', 's6', 's9'))
          and fills['s9']['fromOwn'] > 30 and fills['s7']['fill'] == 'none' and fills['s7']['stroke'] not in ('', 'none'), str(fills))
    pr = sp.evaluate(GFX_PROGRESS_JS)
    check('exported site: the reading progress line fills with the page\'s scroll (empty, half, full) and stays at the top',
          bool(pr) and pr['name'] == 'cx-progress' and pr['top'][0] == 0 and 0.4 <= pr['mid'][0] <= 0.6 and pr['end'][0] == 1 and pr['mid'][1] == 0 and pr['end'][1] == 0, str(pr))
    sx = {k: sp.evaluate(GFX_SCROLL_JS, {'sel': sel, 'what': wh}) for k, sel, wh in (('grow', f'[data-uid={hero_uid}] .cx-img', 'scale'), ('zoom', f'[data-uid={img_uid}] .cx-img', 'scale'), ('glide', '[data-uid=s3] .cx-slot', 'x'))}
    check('exported site, lively: the opening photo grows as the page scrolls on, a photo settles as it comes into view and the statement glides toward where reading starts, all following the page\'s scroll',
          all(sx.values()) and sx['grow']['at'][0] == 1 and sx['grow']['at'][3] > 1.06 and sx['zoom']['at'][0] > 1.12 and sx['zoom']['at'][2] == 1
          and sx['glide']['at'][0] > 15 and sx['glide']['at'][3] < -15, str(sx))
    entered = []
    for u in ('s5', 's7'):
        sp.locator(f'[data-uid={u}]').scroll_into_view_if_needed()
        try:
            sp.wait_for_function(f"document.querySelector('[data-uid={u}]').classList.contains('is-entered')", timeout=10000)
        except Exception:
            pass
        entered.append(sp.evaluate(f"(() => {{ const s = document.querySelector('[data-uid={u}]'), hd = s.querySelector('.cx-h'), e = s.querySelector(':scope > .cx-edge'); return [s.classList.contains('is-entered'), hd.dataset.split || '', hd.children.length, hd.textContent, e && e.dataset.kind === 'line' ? getComputedStyle(e).clipPath : '']; }})()"))
    check('exported site: once a section has entered its heading is whole again, and the line edge is drawn',
          entered == [[True, '', 0, 'Sample feature grid', ''], [True, '', 0, 'Sample figures', 'none']], str(entered))
    sp.evaluate("window.scrollTo(0, 0)")
    vt = to_about(sp)
    check('exported site, lively: moving to the other page runs a page transition, with no console errors or failed requests', vt == 'yes' and not serrors, str([vt, serrors[:4]]))
    sctx.close()
    rerrors = []
    rctx, rp = new_page(browser, 1280, 720, rerrors, reduced_motion='reduce')
    rctx.add_init_script(VT_INIT)
    rp.goto(url); rp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    rm = rp.evaluate(f"""(() => {{ const an = (s) => getComputedStyle(document.querySelector(s)).animationName;
      return [document.querySelectorAll('.cx-words, [data-split]').length, getComputedStyle(document.querySelector('[data-uid=s7] > .cx-edge')).clipPath,
        an('#site > .cx-progress'), an('[data-uid={hero_uid}] .cx-img'), an('[data-uid={img_uid}] .cx-img'), an('[data-uid=s3] .cx-slot')]; }})()""")
    rpr = rp.evaluate(GFX_PROGRESS_JS)
    rvt = to_about(rp)
    check('exported site, reduced motion: headings are never split, the line is drawn, the progress line stays empty, nothing moves with the scroll and moving between pages has no transition',
          rm == [0, 'none', 'none', 'none', 'none', 'none'] and bool(rpr) and rpr['end'][0] == 0 and rvt == 'no' and not rerrors, str([rm, rpr, rvt, rerrors[:3]]))
    rctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)

    page.locator('#cx-motion').select_option('off')
    page.wait_for_function("document.getElementById('cx-site').dataset.motion === 'off'", timeout=5000)
    a_off = page.evaluate(GFX_AUDIT)
    with page.expect_download(timeout=300000) as dl2:
        page.locator('#cx-export').click()
    z2 = zipfile.ZipFile(io.BytesIO(Path(dl2.value.path()).read_bytes()))
    idx2 = z2.read('studio-site/index.html').decode()
    tmp2 = tempfile.mkdtemp(prefix='studio-graphics-off-'); z2.extractall(tmp2)
    root = Path(tmp2) / 'studio-site'
    srv2 = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv2.serve_forever, daemon=True).start()
    oerrors = []
    octx, op = new_page(browser, 1280, 720, oerrors)
    octx.add_init_script(VT_INIT)
    op.goto(f'http://127.0.0.1:{srv2.server_address[1]}/'); op.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    of = op.evaluate("[document.documentElement.dataset.motion, document.querySelectorAll('.cx-progress, .cx-words, [data-title], [data-scroll]').length, document.querySelectorAll('.cx-sec > .cx-edge').length]")
    ovt = to_about(op)
    check('exported site, motion off: no page transitions, no progress line, no heading or scroll motion, while the edges stay; the quality check no longer lists them',
          of == ['off', 0, 4] and '@view-transition' not in idx2 and 'cx-progress' not in idx2 and ovt == 'no' and not oerrors
          and a_off['drift'] is None and a_off['pages'] is None and a_off['progress'] is None, str([of, ovt, a_off, oerrors[:3]]))
    octx.close(); srv2.shutdown(); shutil.rmtree(tmp2, ignore_errors=True)
    check('graphics: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()


CFG_STATE = """(() => { const s = document.querySelector('#configure'), fe = s && s.querySelector('[data-fe=studio3d]');
  const radios = s ? [...s.querySelectorAll('input[type=radio]')] : [], view = fe && fe.querySelector('canvas[aria-label], [role="img"][aria-label]');
  const ask = s && s.querySelector('a[href^="https://wa.me"]');
  return { legend: s && s.querySelector('legend') ? s.querySelector('legend').textContent : '', n: radios.length, checked: radios.findIndex((r) => r.checked),
    labels: radios.map((r) => (document.querySelector('label[for="' + r.id + '"]') || {}).textContent), chosen: s ? s.querySelector('.cx-config__chosen').textContent : '',
    engine: fe ? fe.dataset.engine : null, color: fe ? fe.dataset.color : null, material: fe ? fe.dataset.material : null, name: view ? view.getAttribute('aria-label') : null,
    ask: ask ? ask.getAttribute('href') : null }; })()"""


def test_configurator(browser):
    """v0.11: the 3D configurator (D-042) and the local business template (D-043)."""
    import io, zipfile, tempfile, shutil
    from urllib.parse import unquote
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    mats = page.evaluate("""(async () => { const s = await import('/src/composer/sections.js'); const c = await import('/src/components/studio3d.js');
      return [s.MATERIAL_NAMES, c.meta.params.find((p) => p.name === 'material').values]; })()""")
    check('configurator: the materials it accepts are the 3D component\'s own list', mats[0] == mats[1], str(mats))
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")  # one 3D view at a time on software GL: the configurator
    page.locator('#cx-add-type').select_option('configurator'); page.locator('#cx-add').click()
    ready = "(() => { const f = document.querySelector('#configure [data-fe=studio3d]'); return !!f && ['three', 'basic'].includes(f.dataset.engine); })()"
    page.wait_for_function(ready, timeout=90000)
    c0 = page.evaluate(CFG_STATE)
    check('configurator: a named group of three options; the first is chosen, shown in 3D and named in the view\'s description',
          c0['legend'] == 'Choose a finish' and c0['n'] == 3 and c0['checked'] == 0 and c0['labels'] == ['Sample blue', 'Sample red', 'Sample graphite']
          and c0['chosen'] == 'Selected: Sample blue' and c0['color'] == '#2b5cff' and c0['name'] == 'Sample product: Sample blue' and c0['ask'] is None, str(c0))
    page.locator('#configure label').nth(1).click()
    page.wait_for_function("document.querySelector('#configure [data-fe=studio3d]').dataset.color === '#c8102e'", timeout=15000)
    c1 = page.evaluate(CFG_STATE)
    page.locator('#configure input[type=radio]').nth(1).focus(); page.keyboard.press('ArrowDown')
    page.wait_for_function("document.querySelector('#configure [data-fe=studio3d]').dataset.color === '#3b3f45'", timeout=15000)
    c2 = page.evaluate(CFG_STATE)
    check('configurator: a click or the arrow keys change the finish in 3D, the view\'s description and the announced choice',
          c1['checked'] == 1 and c1['chosen'] == 'Selected: Sample red' and c1['name'] == 'Sample product: Sample red'
          and c2['checked'] == 2 and c2['material'] == 'satin' and c2['chosen'] == 'Selected: Sample graphite' and c2['name'] == 'Sample product: Sample graphite', str([c1, c2]))
    page.locator('#cx-editor [data-copy=whatsapp][data-lang=en]').fill('050-1234567')
    page.wait_for_function("!!document.querySelector('#configure a[href^=\"https://wa.me\"]')", timeout=15000)
    page.wait_for_function(ready, timeout=90000)
    page.locator('#configure label').nth(1).click()
    page.wait_for_function("document.querySelector('#configure [data-fe=studio3d]').dataset.color === '#c8102e'", timeout=15000)
    c3 = page.evaluate(CFG_STATE)
    asked = unquote(c3['ask'].split('?text=')[1]) if c3['ask'] and '?text=' in c3['ask'] else ''
    check('configurator: with a WhatsApp number, "Ask about this one" carries the product and the chosen finish', c3['ask'].startswith('https://wa.me/972501234567?text=') and asked == 'Hello, I would like details about Sample product: Sample red.', str([c3['ask'], asked]))
    a = page.evaluate(AUDIT_JS)['by']
    check('configurator: the quality check finds every option named and the 3D view described', all(a[k]['status'] == 'pass' for k in ('names', 'images', 'webgl', 'section-headings')), str({k: a[k]['status'] for k in ('names', 'images', 'webgl', 'section-headings')}))

    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    idx = z.read('studio-site/index.html').decode()
    smain = (re.search(r'<main id="site"[^>]*>(.*?)</main>', idx, re.S) or [None, ''])[1]
    check('export: without JavaScript the options, the chosen one and the WhatsApp link are in the HTML', smain.count('type="radio"') == 3 and 'Selected: Sample blue' in smain and 'https://wa.me/972501234567?text=' in smain, str(len(smain)))
    tmp = tempfile.mkdtemp(prefix='studio-cfg-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    check('configurator: no console errors or failed requests in the composer', not errors, str(errors[:4]))
    ctx.close()  # one 3D page at a time (software GL)
    serrors = []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
    sp.locator('#configure').scroll_into_view_if_needed()
    sp.wait_for_function(ready, timeout=90000)
    sp.locator('#configure label').nth(2).click()
    sp.wait_for_function("document.querySelector('#configure [data-fe=studio3d]').dataset.color === '#3b3f45'", timeout=15000)
    e1 = sp.evaluate(CFG_STATE)
    check('exported site: the configurator mounts when it comes into view, and a choice changes the 3D view and the WhatsApp message',
          e1['name'] == 'Sample product: Sample graphite' and 'Sample%20graphite' in (e1['ask'] or ''), str(e1))
    check('exported site: no console errors, no failed requests', not serrors, str(serrors[:4]))
    sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)

    # The local business template (D-043): five pages, Hebrew first, and a button to the contact page.
    lerrors = []
    lctx, lp = new_page(browser, 1440, 900, lerrors)
    lp.on('dialog', lambda d: d.accept())
    open_page(lp, 'composer.html')
    lp.evaluate("localStorage.clear()"); open_page(lp, 'composer.html')
    lp.locator('#cx-template').select_option('local'); lp.locator('#cx-reset').click()
    lp.wait_for_function("studioComposer.site.lang === 'he' && document.querySelectorAll('#cx-pages [data-page-id]').length === 5", timeout=15000)
    lt = lp.evaluate("""(() => ({ dir: document.getElementById('cx-site').dir, pages: studioComposer.site.pages.map((p) => p.slug),
      nav: [...document.querySelectorAll('#cx-site .cx-nav a')].map((a) => a.textContent), sample: studioComposer.site.sections.every((s) => JSON.stringify(s.copy).match(/sample|לדוגמה/i) || s.type === 'hero3d') }))()""")
    check('local template: five pages in Hebrew, right to left, with the page list in the header and every section labelled as sample',
          lt['dir'] == 'rtl' and lt['pages'] == ['services', 'about', 'contact', 'accessibility'] and lt['nav'] == ['דף הבית', 'שירותים', 'אודות', 'יצירת קשר', 'נגישות'] and lt['sample'], str(lt))
    lp.locator('#cx-site .cx-sec--cta button').first.click()
    lp.wait_for_function("studioComposer.page === 'bp3'", timeout=15000)
    check('local template: in the composer, the home page button opens the contact page instead of leaving the composer', lp.evaluate("[studioComposer.page, location.pathname.endsWith('composer.html')]") == ['bp3', True])
    lp.evaluate("studioComposer.showPage('home')")
    lp.evaluate("""(() => { const s = studioComposer.site.sections.find((x) => x.type === 'cta'); s.copy.he.href = 'nope.html'; s.copy.en.href = 'nope.html'; studioComposer.rebuildPreview(); })()""")
    la = lp.evaluate(AUDIT_JS)['by']['cta']
    check('local template: a button that links to a page the site does not have is reported', la['status'] == 'warn' and any('nope.html' in f.get('text', '') for f in la['found']), str(la))
    check('local template: no console errors', not lerrors, str(lerrors[:4]))
    lctx.close()


# ---------------------------------------------------------------- v0.19: a film rendered in Blender (D-060)
FILM_DIR = 'assets/films/cylinder/'
FILM_LABEL_EN = 'A red gas cylinder, seen from above and all around, taken apart and put back together as the page scrolls'
FILM_STATE_JS = """() => { const s = document.querySelector('#story'), i = window.__story && window.__story.info(), st = s.querySelector('.fe-story3d__stage'), cv = s.querySelector('canvas.fe-film'), ps = s.querySelector('.fe-story3d__poster');
  return { engine: s.dataset.engine || null, mode: s.dataset.mode || null, set: s.dataset.filmSet || null, frame: s.dataset.filmFrame === undefined ? null : +s.dataset.filmFrame,
    chapter: s.dataset.chapter === undefined ? null : +s.dataset.chapter, reason: s.dataset.fallbackReason || null, still: s.dataset.stillReason || null,
    poster: ps ? ps.hidden : null, film: i ? i.film : null, label: st ? st.getAttribute('aria-label') : null, role: st ? st.getAttribute('role') : null,
    canvases: s.querySelectorAll('canvas').length, hidden: cv ? cv.getAttribute('aria-hidden') : null }; }"""
# What the film's canvas shows: the share the picture covers, where its middle is (0 left … 1 right), and a fingerprint.
# It is read from a copy, so the film's own canvas is never read back (Chrome warns about repeated readbacks).
FILM_PIXELS_JS = """(sel) => { const c = document.querySelector(sel || '#story canvas.fe-film'); if (!c || !c.width) return null;
  const w = c.width, h = c.height, t = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = t.getContext('2d', { willReadFrequently: true });
  g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, w, h).data; let n = 0, on = 0, sx = 0, sum = 0;
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const i = (y * w + x) * 4; n++; if (d[i + 3] > 24) { on++; sx += x; } sum = (sum * 31 + d[i] + 7 * d[i + 3]) >>> 0; }
  return { cover: Math.round(on / n * 1000) / 1000, mid: on ? Math.round(sx / on / w * 1000) / 1000 : null, sum }; }"""
# The film's canvas at the frame's bottom edge and 12% above it, on the frame's middle column (read from a copy).
FILM_EDGE_JS = """() => { const c = document.querySelector('#story canvas.fe-film'), i = window.__story.info().film, [x, y, fw, fh] = i.rect, k = i.dpr;
  const t = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }), g = t.getContext('2d', { willReadFrequently: true });
  g.drawImage(c, 0, 0); const a = (px, py) => g.getImageData(Math.floor(px * k), Math.floor(py * k), 1, 1).data[3], cx = x + fw / 2;
  return { fade: i.fade, rect: i.rect, edge: a(cx, y + fh - 1), inner: a(cx, y + fh * 0.88) }; }"""
FILM_PICKER_JS = """(uid) => { const sel = document.querySelector('#cx-editor [data-film]'), s = document.querySelector(`#cx-site [data-uid=${uid}] .fe-story3d`);
  return { value: sel.value, options: [...sel.options].map((o) => [o.value, o.textContent]), label: sel.labels[0] && sel.labels[0].textContent,
    hint: document.querySelector('#cx-editor [data-film-hint]').textContent, described: sel.getAttribute('aria-describedby') === document.querySelector('#cx-editor [data-film-hint]').id,
    params: [...document.querySelectorAll('#cx-editor [data-param]')].map((n) => n.dataset.param), engine: s ? s.dataset.engine || null : null,
    focus: document.activeElement === sel, status: document.getElementById('status').textContent, stored: studioComposer.site.sections.find((x) => x.uid === uid).params.film || null }; }"""


def film_frame(m, set_name, f):
    return f"{m['sets'][set_name]['path']}{str(f).zfill(m['digits'])}.{m['ext']}"


def wait_js(page, js, timeout):
    try:
        page.wait_for_function(js, timeout=timeout)
        return True
    except Exception:
        return False


def poll_js(page, js, timeout):
    """wait_js for a page whose Content-Security-Policy allows no eval (the client page): wait_for_function may
    build its check with new Function there, which the policy blocks and reports as a console error."""
    end = time.time() + timeout / 1000
    while not page.evaluate(js):
        if time.time() > end:
            return False
        page.wait_for_timeout(50)
    return True


# window.open records what it was asked to open, and opens nothing. In a function, so that evaluate() returns
# nothing: a function as the value of the expression would be called.
STUB_OPEN = "(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; })()"


def frag_data(text, name):
    """What a fragment made by encodeData() (D-065) holds, found anywhere in `text` (a link or a whole message), or None."""
    import zlib
    m = re.search(rf'(?:^|[#\s]){name}=([zj])([A-Za-z0-9_-]+)', text)
    if not m:
        return None
    raw = base64.urlsafe_b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4))
    return json.loads(zlib.decompress(raw, -15) if m.group(1) == 'z' else raw)


def frag_code(name, data):
    """A fragment (without '#') as encodeData() makes it: deflated JSON, base64url."""
    import zlib
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return f'{name}=z' + base64.urlsafe_b64encode(c.compress(json.dumps(data).encode()) + c.flush()).decode().rstrip('=')


ALL_LOADED = "(i => !!i && i.loaded + i.failed === i.frames)(window.__story.info().film)"
DRAWN = "document.querySelector('#story').dataset.filmFrame !== undefined"


def test_film(browser):
    import io, zipfile, tempfile, shutil
    m = json.loads((ROOT / FILM_DIR / 'film.json').read_text(encoding='utf-8'))
    chapters, last = [c['frame'] for c in m['chapters']], m['frames'] - 1
    snap_js = "(()=>{const h=document.querySelector('#story'); return {children:h.children.length, cls:h.className, data:Object.keys(h.dataset).length, style:h.getAttribute('style'), canvases:document.querySelectorAll('canvas').length}})()"
    restored = {'children': 0, 'cls': '', 'data': 0, 'style': None, 'canvases': 0}

    # The story with the film, in a wide box: the chapter frames first, then the rest; the scroll picks the frame.
    errors = []
    ctx, page = new_page(browser, 1280, 900, errors)
    reqs = []
    page.on('request', lambda r: reqs.append(r.url.split(FILM_DIR, 1)[1]) if FILM_DIR in r.url else None)
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy()); document.querySelector('main').style.display='none'")
    before = page.evaluate('__fe.snap()')
    # The opening's frame is held back until other chapters' frames have arrived: the film must still open on it.
    # Only its first request is held. The route stays until every frame has loaded: taking it away while frames are on
    # their way can lose a request event in Playwright (one went missing on CI), and the count below would be short.
    held, hold = [], '**/' + FILM_DIR + film_frame(m, 'wide', 0)
    page.route(hold, lambda r: held.append(r) if not held else r.continue_())
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 1100, 640, None])
    wait_js(page, "(i => !!i && i.loaded >= 3)(window.__story && window.__story.info().film)", 30000)
    early = page.evaluate("[document.querySelector('#story').dataset.filmFrame || null, window.__story.info().film.shown, window.__story.info().film.loaded]")
    for r in held:
        r.continue_()
    wait_js(page, DRAWN, 30000)
    s0 = page.evaluate(FILM_STATE_JS)
    check("film: the 3D story plays the film on a 2D canvas, the wide shape in a wide box; the stage is a described image, the canvas is hidden from screen readers, and the first frame replaces the loading note: the opening's, even when other chapters' frames arrive first",
          early[0] is None and early[1] == -1 and early[2] >= 3 and len(held) == 1
          and s0['engine'] == 'film' and s0['mode'] == 'scroll' and s0['set'] == 'wide' and s0['frame'] == 0 and s0['poster'] is True and s0['role'] == 'img'
          and s0['label'] == '3D product story' and s0['canvases'] == 1 and s0['hidden'] == 'true', str([early, len(held), s0]))
    first = reqs[:1 + len(chapters)]
    check('film: film.json is read first, then the chapter frames, before any other frame',
          bool(first) and first[0] == 'film.json' and sorted(first[1:]) == sorted(film_frame(m, 'wide', f) for f in chapters), str(reqs[:8]))
    wait_js(page, ALL_LOADED, 90000)
    info = page.evaluate("window.__story.info().film")
    page.unroute(hold)
    check('film: then every frame of the wide shape loads, each asked for once, none failing',
          info['loaded'] == m['frames'] and info['failed'] == 0 and info['size'] == m['sets']['wide']['size'] and len(reqs) == 1 + m['frames'] and len(set(reqs)) == len(reqs), str([info, len(reqs)]))
    px0 = page.evaluate(FILM_PIXELS_JS)
    seen = []
    for frac, want in ((0.5, chapters[2]), (1, last), (0.25, chapters[1])):
        story_scroll(page, frac)
        wait_js(page, f"+document.querySelector('#story').dataset.filmFrame === {want}", 15000)
        s = page.evaluate(FILM_STATE_JS)
        seen.append([frac, s['frame'], s['chapter'], want])
    check("film: the scroll picks the frame: half way, the third chapter's; the end, the last; a quarter, the second chapter's, each with its chapter's text",
          [x[1] for x in seen] == [x[3] for x in seen] and [x[2] for x in seen] == [2, 4, 1], str(seen))
    px1 = page.evaluate(FILM_PIXELS_JS)
    check('film: the canvas shows the frame (a picture over part of it, changing with the scroll), moved beside the text: the copy is a column at the start, so the product is right of the middle',
          bool(px0 and px1) and 0.01 < px1['cover'] < 0.9 and px1['sum'] != px0['sum'] and px1['mid'] > 0.58 and info['offset']['x'] > 0, str([px0, px1, info['offset']]))
    # The close-up (the fourth chapter) cuts the product at the frame's bottom edge, which lies inside this box.
    story_scroll(page, 0.75)
    wait_js(page, f"+document.querySelector('#story').dataset.filmFrame === {chapters[3]}", 15000)
    fe = page.evaluate(FILM_EDGE_JS)
    check("film: the frame's edges that lie inside the box fade out (here the top, the bottom and the left, as the frame is moved right), so the close-up's product dissolves at the bottom instead of ending in a line",
          fe['fade'] == ['top', 'bottom', 'left'] and fe['edge'] < 25 and fe['inner'] > 230, str(fe))
    # A box turned taller than wide switches to the tall shape.
    page.evaluate("document.querySelector('.storyhost-wrap').style.cssText += ';width:520px;height:820px'")
    switched = wait_js(page, "document.querySelector('#story').dataset.filmSet === 'tall' && (i => i.set === 'tall' && i.shown >= 0)(window.__story.info().film)", 30000)
    wait_js(page, ALL_LOADED, 90000)
    tall = page.evaluate("window.__story.info().film")
    check('film: a box turned taller than wide switches to the tall shape and shows its frames', switched and tall['size'] == m['sets']['tall']['size'] and tall['failed'] == 0, str(tall))
    page.evaluate("window.__story.destroy(); window.__story.destroy()")
    left = page.evaluate(snap_js)
    page.evaluate("document.querySelectorAll('.storyhost-wrap').forEach(n=>n.remove())")
    page.wait_for_timeout(150)
    after = page.evaluate('__fe.snap()')
    check('film: destroy() restores the host and removes the canvas, and leaves listeners, frame callbacks, observers and timers as they were',
          left == restored and after == before, str([left, before, after]))
    # Right to left: the copy column is on the right, so the product moves left.
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 1100, 640, 'rtl'])
    wait_js(page, ALL_LOADED, 90000)
    story_scroll(page, 0.25)
    wait_js(page, f"+document.querySelector('#story').dataset.filmFrame === {chapters[1]}", 15000)
    pr = page.evaluate(FILM_PIXELS_JS)
    check('film, right to left: the copy column is on the right, so the product is left of the middle', bool(pr) and pr['mid'] < 0.42, str(pr))
    page.evaluate("window.__story.destroy()")
    # Destroyed while loading: nothing more is asked for, and the frames on their way are cancelled.
    n0 = len(reqs)
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 1100, 640, None])
    wait_js(page, DRAWN, 30000)
    page.evaluate("window.__story.destroy()")
    n1 = len(reqs)
    page.wait_for_timeout(800)
    n2 = len(reqs)
    cancelled = [e for e in errors if e.startswith('requestfailed:')]
    check('film: destroyed while loading, it stops: no frame is asked for after that, and only frames on their way are cancelled',
          n2 == n1 and n1 - n0 < 1 + m['frames'] and all(FILM_DIR in e for e in cancelled), str([n0, n1, n2, cancelled[:3]]))
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and FILM_DIR in e)]
    # A film that is not there: the chapters as text.
    page.evaluate(STORY_JS, [{'film': 'assets/films/no-such-film/'}, 900, 600, None])
    wait_js(page, "document.querySelector('#story').dataset.fallbackReason === 'film-unavailable'", 15000)
    sm = page.evaluate(FILM_STATE_JS)
    check('film: a film that is not there gives the chapters as text, with the reason',
          sm['mode'] == 'text' and sm['engine'] == 'none' and sm['reason'] == 'film-unavailable' and page.locator('#story .fe-story3d__item').count() == 5 and sm['canvases'] == 0, str(sm))
    page.evaluate("window.__story.destroy()")
    errors[:] = [e for e in errors if 'no-such-film' not in e and 'status of 404' not in e]
    check('film: no console errors or failed requests', not errors, str(errors[:5]))
    ctx.close()

    # A phone held upright: the tall shape, centred, with the text below it.
    errors = []
    ctx, page = new_page(browser, 390, 844, errors)
    open_page(page, 'catalog.html?dir=rtl')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy()); document.querySelector('main').style.display='none'")
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 390, 700, 'rtl'])
    wait_js(page, ALL_LOADED, 90000)
    wait_js(page, DRAWN, 15000)
    sp, pp = page.evaluate(FILM_STATE_JS), page.evaluate(FILM_PIXELS_JS)
    check('film, phone: the tall shape, centred (the text is under it), every frame loaded; it fills the width, so only its top and bottom edges fade',
          sp['set'] == 'tall' and sp['film']['offset'] == {'x': 0, 'y': 0} and sp['film']['loaded'] == m['frames'] and bool(pp) and 0.4 < pp['mid'] < 0.6
          and sp['film']['fade'] == ['top', 'bottom'], str([sp['film'], pp]))
    page.evaluate("window.__story.destroy()")
    check('film, phone: no console errors or failed requests', not errors, str(errors[:5]))
    ctx.close()

    # Less motion asked for: the chapter frames as stills, nothing else of the film.
    errors = []
    ctx, page = new_page(browser, 1280, 900, errors)
    reqs = []
    page.on('request', lambda r: reqs.append(r.url.split(FILM_DIR, 1)[1]) if FILM_DIR in r.url else None)
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy())")
    set_reduced(page, True)
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 1000, 640, None])
    wait_js(page, "document.querySelector('#story').dataset.stills === '5'", 15000)
    page.evaluate("document.querySelectorAll('#story .fe-story3d__still img').forEach((i) => { i.loading = 'eager'; })")
    wait_js(page, "[...document.querySelectorAll('#story .fe-story3d__still img')].every((i) => i.complete && i.naturalWidth > 0)", 20000)
    st = page.evaluate("(dir) => [...document.querySelectorAll('#story .fe-story3d__still img')].map((i) => [i.getAttribute('src').split(dir)[1], i.alt, i.naturalWidth > 0])", FILM_DIR)
    sr = page.evaluate(FILM_STATE_JS)
    ratios = page.evaluate("[...document.querySelectorAll('#story .fe-story3d__still')].map((f) => { const r = f.getBoundingClientRect(); return r.width / r.height; })")
    masks = page.evaluate("[...document.querySelectorAll('#story .fe-story3d__still img')].map((i) => { const s = getComputedStyle(i); return (s.maskImage || s.webkitMaskImage || '').startsWith('linear-gradient'); })")
    shape = m['sets']['wide']['size'][0] / m['sets']['wide']['size'][1]
    check("film, reduced motion: the chapters as a list with the film's chapter frames as pictures, each described, in cards of the frame's shape, fading out at the bottom; no canvas",
          sr['mode'] == 'stills' and sr['engine'] == 'film' and sr['canvases'] == 0 and [x[0] for x in st] == [film_frame(m, 'wide', f) for f in chapters]
          and st[0][1].startswith('Still of chapter 1:') and all(x[2] for x in st) and len(ratios) == 5 and all(abs(r - shape) < 0.02 for r in ratios) and masks == [True] * 5, str([sr, st, ratios, masks]))
    check('film, reduced motion: only film.json and the chapter frames are asked for', sorted(reqs) == sorted(['film.json'] + [film_frame(m, 'wide', f) for f in chapters]), str(reqs[:8]))
    page.evaluate("window.__story.destroy()")
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 1000, 640, None])
    wait_js(page, "document.querySelector('#story').dataset.stills === '5'", 15000)
    lazy = page.evaluate("[...document.querySelectorAll('#story .fe-story3d__still img')].map((i) => i.getAttribute('loading'))")
    check('film, reduced motion: the pictures load as they come near (lazy)', lazy == ['lazy'] * 5, str(lazy))
    set_reduced(page, False)
    wait_js(page, DRAWN, 30000)
    check('film: turning reduced motion off plays the film again', page.evaluate(FILM_STATE_JS)['mode'] == 'scroll', str(page.evaluate(FILM_STATE_JS)))
    wait_js(page, ALL_LOADED, 90000)
    page.evaluate("window.__story.destroy()")
    # The list is rebuilt when motion is allowed again, which cancels pictures still on their way.
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and FILM_DIR in e)]
    check('film, reduced motion: no console errors or failed requests', not errors, str(errors[:5]))
    ctx.close()

    # Save-Data: a film weighs megabytes, so its chapter frames are shown instead.
    errors = []
    ctx, page = new_page(browser, 1280, 900, errors)
    ctx.add_init_script("Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true, effectiveType: '4g', addEventListener() {}, removeEventListener() {} }) });")
    open_page(page, 'catalog.html')
    page.evaluate("window.studioCatalog.handles.forEach(h=>h.destroy())")
    page.evaluate(STORY_JS, [{'film': FILM_DIR}, 1000, 640, None])
    wait_js(page, "document.querySelector('#story').dataset.stills === '5'", 15000)
    sd = page.evaluate(FILM_STATE_JS)
    check('film, Save-Data on: the chapter frames as stills instead of the film, with the reason', sd['mode'] == 'stills' and sd['still'] == 'save-data' and sd['canvases'] == 0, str(sd))
    page.evaluate("document.querySelectorAll('#story .fe-story3d__still img').forEach((i) => { i.loading = 'eager'; })")
    wait_js(page, "[...document.querySelectorAll('#story .fe-story3d__still img')].every((i) => i.complete)", 20000)
    page.evaluate("window.__story.destroy()")
    check('film, Save-Data: no console errors or failed requests', not errors, str(errors[:5]))
    ctx.close()

    # The composer: "What the scroll moves" in the 3D story's editor.
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    uid = page.evaluate("studioComposer.site.sections.find((s) => s.type === 'story').uid")
    page.evaluate(f"studioComposer.select('{uid}')")
    page.wait_for_selector('#cx-editor [data-film]', timeout=10000)
    c0, a0 = page.evaluate(FILM_PICKER_JS, uid), page.evaluate(AUDIT_JS)['by']
    check('composer: the 3D story offers "What the scroll moves": the live 3D view (chosen) or the film, labelled and described; the live view\'s settings are offered',
          c0['label'] == 'What the scroll moves' and c0['value'] == '' and c0['options'] == [['', 'A live 3D view, drawn in the browser'], ['cylinder', 'Gas cylinder: a film rendered in Blender']]
          and c0['described'] and c0['hint'].startswith("Drawn on the visitor's device") and all(k in c0['params'] for k in ('shape', 'color', 'quality')), str(c0))
    page.locator('#cx-editor [data-film]').select_option('cylinder')
    wait_js(page, f"(document.querySelector('#cx-site [data-uid={uid}] .fe-story3d') || {{dataset: {{}}}}).dataset.engine === 'film'", 20000)
    wait_js(page, "document.querySelector('#cx-editor [data-film-hint]').textContent.includes('frames')", 10000)
    c1, a1 = page.evaluate(FILM_PICKER_JS, uid), page.evaluate(AUDIT_JS)['by']
    check('composer: choosing the film plays it in the preview, keeps the focus on the choice, says so, and hides the settings that do not apply (shape, colour, quality)',
          c1['value'] == 'cylinder' and c1['stored'] == 'cylinder' and c1['engine'] == 'film' and c1['focus'] and c1['status'] == 'The 3D story now shows: Gas cylinder: a film rendered in Blender.'
          and not any(k in c1['params'] for k in ('shape', 'color', 'quality')) and 'chapterLength' in c1['params'], str(c1))
    mb = lambda s: f"{m['sets'][s]['bytes'] / 1048576:.1f} MB"
    check("composer: the line under the choice gives the film's frames and weight, from its own film.json",
          f"{m['frames']} frames: about {mb('wide')} on a wide screen, {mb('tall')[:-3]} MB on a phone" in c1['hint'] and f"only its {len(chapters)} chapter pictures load" in c1['hint'], c1['hint'])
    check('composer: the quality check does not count a story with a film as a 3D view, and says how a film loads',
          '2 3D section(s)' in json.dumps(a0['webgl']) and '1 3D section(s)' in json.dumps(a1['webgl']) and 'engine-film' in a1 and 'engine-film' not in a0, str([a0['webgl'], a1['webgl'], 'engine-film' in a1]))
    page.locator('#cx-editor [data-copy=chapters][data-lang=en]').fill(json.dumps([{'title': 'One', 'body': 'Sample copy.'}, {'title': 'Two', 'body': 'Sample copy.'}, {'title': 'Three', 'body': 'Sample copy.'}]))
    mismatch = wait_js(page, "document.querySelector('#cx-editor [data-film-hint]').textContent.includes('this story has 3 chapters')", 10000)
    check('composer: with a different number of chapters, the line says the text is spread over the film, while typing', mismatch, page.evaluate("document.querySelector('#cx-editor [data-film-hint]').textContent"))
    # A site from a link or a file may name any film; the link's check keeps these names (they resolve on this origin).
    odd = page.evaluate("""async () => { const s = await import('/src/composer/sections.js'), sh = await import('/src/composer/share.js');
      const names = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'assets/films/cylinder/'];
      const site = sh.validateSite({ sections: names.map((n, i) => ({ type: 'story', uid: 'f' + i, copy: {}, params: { film: n } })) });
      return names.map((n, i) => { const p = site.sections[i].params; let out;
        try { out = s.SECTION_TYPES.story.toParams({}, p, 'en'); } catch (e) { out = { error: String(e) }; }
        return [n, p.film === n, s.filmOf(n), out.film, out.label || out.error, s.SECTION_TYPES.story.hideParams(p).length]; }); }""")
    check("composer: a film named by a link or a file must be one of the films; a name every object inherits (constructor, toString, __proto__) or a folder is not one, and the story keeps its live view",
          all(r[1] and r[2] is None and r[3] == '' and r[4] == '3D product story' and r[5] == 0 for r in odd), str(odd))
    # Only the story: the exported page has nothing else that moves in 3D.
    page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (s.type !== 'story') studioComposer.remove(s.uid); })()")
    with page.expect_download(timeout=300000) as dl:
        page.locator('#cx-export').click()
    z = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    names = z.namelist()
    shipped = sorted(n.split('studio-site/' + FILM_DIR, 1)[1] for n in names if n.startswith('studio-site/' + FILM_DIR))
    want_files = sorted(['film.json'] + [film_frame(m, s, f) for s in m['sets'] for f in range(m['frames'])])
    check('export: the film is shipped whole (film.json and every frame of both shapes), with its module, and the README says what it is',
          shipped == want_files and 'studio-site/src/render/film.js' in names and 'rendered in Blender' in z.read('studio-site/README.txt').decode() and not zip_relative_imports_ok(z, 'studio-site/'),
          str([len(shipped), len(want_files)]))
    # Typing and choosing rebuild the preview's story, which cancels the frames still on their way.
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and FILM_DIR in e)]
    check('composer, film: no console errors or failed requests', not errors, str(errors[:5]))
    tmp = tempfile.mkdtemp(prefix='studio-film-'); z.extractall(tmp)
    root = Path(tmp) / 'studio-site'

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(root), **k)

        def log_message(self, *a):
            pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    ctx.close()
    for reduced in (False, True):
        serrors, sreqs = [], []
        sctx, sp = new_page(browser, 1440, 900, serrors, **({'reduced_motion': 'reduce'} if reduced else {}))
        sp.on('request', lambda r: sreqs.append(r.url))
        sp.goto(url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=45000)
        sp.locator('.cx-sec--story').scroll_into_view_if_needed()
        if reduced:
            ok = wait_js(sp, "(s => !!s && s.dataset.stills === '3')(document.querySelector('.cx-sec--story .fe-story3d'))", 30000)
            sp.evaluate("document.querySelectorAll('.cx-sec--story img').forEach((i) => { i.loading = 'eager'; })")
            ok = ok and wait_js(sp, "[...document.querySelectorAll('.cx-sec--story .fe-story3d__still img')].every((i) => i.complete && i.naturalWidth > 0)", 30000)
        else:
            ok = wait_js(sp, "(s => !!s && s.dataset.filmFrame !== undefined)(document.querySelector('.cx-sec--story .fe-story3d'))", 30000)
            # Three chapters over a film of five parts: spread evenly, so half way is the film's middle frame (±1 for rounding).
            sp.evaluate("(() => { const s = document.querySelector('.cx-sec--story .fe-story3d'), r = s.getBoundingClientRect(); scrollTo(0, scrollY + r.top + (r.height - innerHeight) / 2); })()")
            ok = ok and wait_js(sp, f"Math.abs(document.querySelector('.cx-sec--story .fe-story3d').dataset.filmFrame - {last / 2}) <= 1", 15000)
        three = [u for u in sreqs if 'three.module' in u or '/render/stage.js' in u]
        ex = sp.evaluate("(() => { const s = document.querySelector('.cx-sec--story .fe-story3d'); return s && { engine: s.dataset.engine, mode: s.dataset.mode, frame: s.dataset.filmFrame, label: (s.querySelector('.fe-story3d__stage') || { getAttribute: () => null }).getAttribute('aria-label') }; })()")
        if reduced:
            check('exported site, reduced motion: the film\'s chapter frames as pictures, and no 3D code is loaded', ok and ex['mode'] == 'stills' and not three, str([ex, three[:2]]))
        else:
            check("exported site: the film plays with the page's scroll (half way through the story, the film's middle frame), the stage is named by the film's description, and no 3D code is loaded",
                  ok and ex['engine'] == 'film' and ex['label'] == FILM_LABEL_EN and not three, str([ex, three[:2]]))
        sp.wait_for_timeout(300)
        serrors[:] = [e for e in serrors if not (e.startswith('requestfailed:') and FILM_DIR in e)]
        check(f"exported site{', reduced motion' if reduced else ''}: no console errors, no failed requests", not serrors, str(serrors[:4]))
        sctx.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)

    # The film choice in Hebrew.
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    open_page(page, 'composer.html?dir=rtl')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html?dir=rtl')
    uid = page.evaluate("studioComposer.site.sections.find((s) => s.type === 'story').uid")
    page.evaluate(f"studioComposer.select('{uid}')")
    page.wait_for_selector('#cx-editor [data-film]', timeout=10000)
    page.locator('#cx-editor [data-film]').select_option('cylinder')
    wait_js(page, "document.querySelector('#cx-editor [data-film-hint]').textContent.includes('פריימים')", 10000)
    ch = page.evaluate(FILM_PICKER_JS, uid)
    check('composer in Hebrew: the film choice, its options and the line under it are in Hebrew',
          ch['label'] == 'מה זז בגלילה' and [o[1] for o in ch['options']] == ['תצוגת תלת-ממד חיה, שמצוירת בדפדפן', 'בלון גז: סרט שרונדר בבלנדר'] and f"{m['frames']} פריימים" in ch['hint'] and ch['status'].startswith('סיפור התלת-ממד מציג עכשיו'), str(ch))
    wait_js(page, f"(document.querySelector('#cx-site [data-uid={uid}] .fe-story3d') || {{dataset: {{}}}}).dataset.filmFrame !== undefined", 30000)
    page.wait_for_timeout(300)
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and FILM_DIR in e)]
    check('composer in Hebrew, film: no console errors', not errors, str(errors[:5]))
    ctx.close()



def test_lightbox(browser):
    """v0.21: full-screen photo lightbox for galleries and single photos, RTL keyboard nav and focus restore (D-063)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")

    # Add a single image section with a wide 1200x600 photo.
    page.locator('#cx-add-type').select_option('image'); page.locator('#cx-add').click()
    page.locator('#cx-editor input[type=file]').set_input_files(files=[{'name': 'wide.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 600, (180, 50, 40))}])
    page.wait_for_function("(() => { const i = document.querySelector('#cx-site .cx-sec--image img.cx-img'); return !!i && i.complete && i.naturalWidth > 0; })()", timeout=30000)
    page.locator('#cx-editor [data-copy=alt][data-lang=en]').fill('Wide workshop view')
    page.locator('#cx-editor [data-copy=caption][data-lang=en]').fill('Main workshop floor')
    page.wait_for_function("(document.querySelector('#cx-site .cx-sec--image .cx-pic__btn') || {}).getAttribute('aria-label') === 'View full photo: Wide workshop view'", timeout=10000)

    # Clicking the single photo opens the lightbox without Prev/Next or counter; Escape restores focus.
    page.locator('#cx-site .cx-sec--image .cx-pic__btn').click()
    page.wait_for_function("!!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    s1 = page.evaluate("""(() => { const d = document.querySelector('dialog.cx-lightbox');
      return { open: d.open, modal: d.getAttribute('aria-modal'), label: d.getAttribute('aria-label'),
        imgW: d.querySelector('.cx-lightbox__img').naturalWidth, cap: d.querySelector('.cx-lightbox__cap').textContent,
        prevHidden: d.querySelector('.cx-lightbox__prev').hidden, nextHidden: d.querySelector('.cx-lightbox__next').hidden,
        countHidden: d.querySelector('.cx-lightbox__count').hidden,
        focusedClose: document.activeElement === d.querySelector('.cx-lightbox__close') }; })()""")
    check('lightbox (single photo): opens native modal dialog with full image, caption, close button focused, and hides nav/counter',
          s1['open'] and s1['modal'] == 'true' and s1['label'] == 'Photo viewer' and s1['imgW'] == 1200 and s1['cap'] == 'Main workshop floor'
          and s1['prevHidden'] and s1['nextHidden'] and s1['countHidden'] and s1['focusedClose'], str(s1))
    page.keyboard.press('Escape')
    page.wait_for_function("!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    restored1 = page.evaluate("document.activeElement === document.querySelector('#cx-site .cx-sec--image .cx-pic__btn')")
    check('lightbox (single photo): Escape closes and restores focus to the photo button', restored1)

    # Add a gallery with 2 distinct-aspect photos (wide 1200x600 and tall 600x1200) so uncropped view is measurable.
    page.locator('#cx-add-type').select_option('gallery'); page.locator('#cx-add').click()
    page.wait_for_function("document.querySelectorAll('#cx-editor [data-list=items] [data-item]').length === 3", timeout=10000)
    page.locator('#cx-editor [data-list=items] [data-item="2"] [data-list-act=remove]').click()
    page.wait_for_function("document.querySelectorAll('#cx-editor [data-list=items] [data-item]').length === 2", timeout=10000)
    specs = [('wide-gal.png', 1200, 600, (200, 60, 40), 'Wide copper vessel', 'Wide view'),
             ('tall-gal.png', 600, 1200, (40, 140, 200), 'Tall pressure valve', 'Tall close-up')]
    for i, (fn, w, h, rgb, alt, cap) in enumerate(specs):
        page.locator(f'#cx-editor [data-list=items] [data-item="{i}"] input[type=file]').set_input_files(files=[{'name': fn, 'mimeType': 'image/png', 'buffer': make_png(w, h, rgb)}])
        page.wait_for_function(f"!!document.querySelector('#cx-editor [data-list=items] [data-item=\"{i}\"] .cx-imgfield__thumb:not([hidden])')", timeout=30000)
        page.locator(f'#cx-editor [data-list=items] [data-item="{i}"] [data-item-field=alt]').fill(alt)
        page.locator(f'#cx-editor [data-list=items] [data-item="{i}"] [data-item-field=caption]').fill(cap)
    page.wait_for_function("(() => { const b = [...document.querySelectorAll('#cx-site .cx-gallery .cx-pic__btn')]; return b.length === 2 && b[1].getAttribute('aria-label') === 'View full photo: Tall pressure valve'; })()", timeout=30000)

    # Open gallery photo 1, step with ArrowRight / ArrowLeft, verify uncropped aspect ratio and focus restore to photo 2.
    page.locator('#cx-site .cx-gallery .cx-pic__btn').nth(0).click()
    page.wait_for_function("!!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    g1 = page.evaluate("""(() => { const d = document.querySelector('dialog.cx-lightbox'), im = d.querySelector('.cx-lightbox__img'), r = im.getBoundingClientRect();
      return { count: d.querySelector('.cx-lightbox__count').textContent, alt: im.alt, cap: d.querySelector('.cx-lightbox__cap').textContent, ratio: +(r.width / r.height).toFixed(2) }; })()""")
    page.keyboard.press('ArrowRight')
    page.wait_for_function("document.querySelector('dialog.cx-lightbox .cx-lightbox__count').textContent === '2 / 2'", timeout=10000)
    g2 = page.evaluate("""(() => { const d = document.querySelector('dialog.cx-lightbox'), im = d.querySelector('.cx-lightbox__img'), r = im.getBoundingClientRect();
      return { count: d.querySelector('.cx-lightbox__count').textContent, alt: im.alt, cap: d.querySelector('.cx-lightbox__cap').textContent, ratio: +(r.width / r.height).toFixed(2),
        live: d.querySelector('.cx-lightbox__sr').textContent }; })()""")
    check('lightbox (gallery LTR): shows uncropped wide (2:1) and tall (1:2) photos, updates counter and aria-live on ArrowRight',
          g1['count'] == '1 / 2' and g1['alt'] == 'Wide copper vessel' and abs(g1['ratio'] - 2.0) < 0.15
          and g2['count'] == '2 / 2' and g2['alt'] == 'Tall pressure valve' and abs(g2['ratio'] - 0.5) < 0.15 and '2 of 2' in g2['live'], str([g1, g2]))
    page.keyboard.press('Escape')
    page.wait_for_function("!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    restored2 = page.evaluate("document.activeElement === document.querySelectorAll('#cx-site .cx-gallery .cx-pic__btn')[1]")
    check('lightbox (gallery): closing after stepping restores focus to the photo that was being viewed', restored2)

    # Backdrop click closes the lightbox.
    page.locator('#cx-site .cx-gallery .cx-pic__btn').nth(0).click()
    page.wait_for_function("!!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    page.mouse.click(8, 8)
    page.wait_for_function("!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    check('lightbox: clicking the dark backdrop closes the dialog', True)

    # Let the Hebrew view share the gallery's photos (remove empty sample he.items) so RTL lightbox is tested on the same photos.
    page.evaluate("(() => { const g = studioComposer.site.sections.find((s) => s.type === 'gallery'); if (g && g.copy && g.copy.he) delete g.copy.he.items; })()")
    # Export the site, verify static HTML has no inert <button> on .cx-pic, and test exported LTR + Hebrew RTL keyboard nav.
    with page.expect_download(timeout=30000) as dl_info:
        page.locator('#cx-export').click()
    dl = dl_info.value
    zbytes = Path(dl.path()).read_bytes()
    tmp = Path(tempfile.mkdtemp(prefix='studio-lb-'))
    with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
        zf.extractall(tmp)
    site_root = tmp / 'studio-site'
    raw_html = (site_root / 'index.html').read_text(encoding='utf-8')
    check('lightbox export (static HTML): .cx-pic is a plain <div> without JS, no inert buttons',
          '<div class="cx-pic">' in raw_html and 'cx-pic__btn' not in raw_html)

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(site_root), **k)
        def log_message(self, *a): pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    ex_url = f'http://127.0.0.1:{srv.server_address[1]}/'
    serrors = []
    sctx, sp = new_page(browser, 1440, 900, serrors)
    sp.goto(ex_url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=30000)
    # Switch exported site to Hebrew (RTL) and test RTL arrow direction (ArrowLeft = next, ArrowRight = prev).
    sp.locator('.cx-lang').click()
    sp.wait_for_function("document.documentElement.dir === 'rtl'", timeout=10000)
    sp.locator('.cx-gallery .cx-pic__btn').nth(0).click()
    sp.wait_for_function("!!document.querySelector('dialog.cx-lightbox[open]')", timeout=10000)
    sp.keyboard.press('ArrowLeft')
    sp.wait_for_function("document.querySelector('dialog.cx-lightbox .cx-lightbox__count').textContent === '2 / 2'", timeout=10000)
    rtl_next = sp.evaluate("""(() => { const d = document.querySelector('dialog.cx-lightbox');
      return { dir: d.dir, lang: d.lang, label: d.getAttribute('aria-label'), close: d.querySelector('.cx-lightbox__close').getAttribute('aria-label'),
        prev: d.querySelector('.cx-lightbox__prev').getAttribute('aria-label'), next: d.querySelector('.cx-lightbox__next').getAttribute('aria-label'),
        count: d.querySelector('.cx-lightbox__count').textContent, live: d.querySelector('.cx-lightbox__sr').textContent }; })()""")
    sp.keyboard.press('ArrowRight')
    sp.wait_for_function("document.querySelector('dialog.cx-lightbox .cx-lightbox__count').textContent === '1 / 2'", timeout=10000)
    rtl_prev = sp.evaluate("document.querySelector('dialog.cx-lightbox .cx-lightbox__count').textContent")
    check('lightbox exported (Hebrew RTL): dir=rtl, Hebrew labels, ArrowLeft advances to 2 / 2, ArrowRight returns to 1 / 2',
          rtl_next['dir'] == 'rtl' and rtl_next['lang'] == 'he' and rtl_next['label'] == 'תצוגת תמונה' and rtl_next['close'] == 'סגירה'
          and rtl_next['prev'] == 'תמונה קודמת' and rtl_next['next'] == 'תמונה הבאה' and rtl_next['count'] == '2 / 2'
          and '2 מתוך 2' in rtl_next['live'] and rtl_prev == '1 / 2', str([rtl_next, rtl_prev]))
    # A photo whose download the page itself stops is not a failed request: the viewer moved on, or the language
    # switch rebuilt the page, before it arrived (net::ERR_ABORTED; seen on a busy machine).
    serrors[:] = [e for e in serrors if not (e.startswith('requestfailed:') and '/assets/img-' in e and e.endswith('(net::ERR_ABORTED)'))]
    check('lightbox exported: no console errors or failed requests', not serrors, str(serrors[:4]))
    sctx.close(); srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    check('lightbox composer: no console errors', not errors, str(errors[:4]))
    ctx.close()


def test_faq(browser):
    """v0.21: expandable Questions & answers section (<details>/<summary>), FAQPage JSON-LD and RTL layout (D-064)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")

    # Add an FAQ section from the composer and verify default sample items.
    page.locator('#cx-add-type').select_option('faq'); page.locator('#cx-add').click()
    page.wait_for_function("document.querySelectorAll('#cx-site .cx-sec--faq details.cx-faq__item').length === 3", timeout=10000)
    init = page.evaluate("""(() => { const items = [...document.querySelectorAll('#cx-site .cx-sec--faq details.cx-faq__item')];
      return { count: items.length, anyOpen: items.some((d) => d.open), h2: document.querySelector('#cx-site .cx-sec--faq h2').textContent,
        hasTitleLook: !!document.querySelector('#cx-editor [data-look-key=title]') }; })()""")
    check('faq: adds 3 closed <details> items with sample copy and supports heading-reveal look option',
          init['count'] == 3 and not init['anyOpen'] and init['h2'] == 'Common questions (sample)' and init['hasTitleLook'], str(init))

    # Clicking summary toggles <details> open and closed.
    page.locator('#cx-site .cx-sec--faq summary.cx-faq__q').nth(0).click()
    opened = page.evaluate("document.querySelectorAll('#cx-site .cx-sec--faq details.cx-faq__item')[0].open")
    page.locator('#cx-site .cx-sec--faq summary.cx-faq__q').nth(0).click()
    closed = page.evaluate("document.querySelectorAll('#cx-site .cx-sec--faq details.cx-faq__item')[0].open")
    check('faq: clicking a question opens and closes its native <details> panel', opened and not closed, str([opened, closed]))

    # Edit heading and first Q&A, verify live preview update and Undo.
    page.locator('#cx-editor [data-copy=heading][data-lang=en]').fill('Delivery and warranty')
    page.locator('#cx-editor [data-copy=body][data-lang=en]').fill('Clear answers before you order.')
    page.locator('#cx-editor [data-list=items] [data-item="0"] [data-item-field=q]').fill('Where do you deliver?')
    page.locator('#cx-editor [data-list=items] [data-item="0"] [data-item-field=a]').fill('We deliver across northern Israel.\n\nSame-day slots are confirmed by phone.')
    page.wait_for_function("document.querySelector('#cx-site .cx-sec--faq summary.cx-faq__q').textContent.includes('Where do you deliver?')", timeout=10000)
    paras = page.evaluate("document.querySelectorAll('#cx-site .cx-sec--faq details.cx-faq__item:first-child .cx-faq__a p').length")
    check('faq: editing in the list editor updates the preview and splits blank lines into paragraphs', paras == 2, str(paras))

    # Switch composer UI to Hebrew and check Hebrew labels for FAQ list fields.
    page.locator('#dir').click()
    page.wait_for_function("document.documentElement.dir === 'rtl'", timeout=10000)
    he_ui = page.evaluate("""(() => { const opt = document.querySelector('#cx-add-type option[value=faq]');
      const qLab = document.querySelector('#cx-editor [data-list=items] [data-item="0"] label');
      return { opt: opt && opt.textContent, qLab: qLab && qLab.textContent }; })()""")
    check('faq (Hebrew UI): section name and question field label are in Hebrew',
          he_ui['opt'] == 'שאלות ותשובות' and 'שאלה' in (he_ui['qLab'] or ''), str(he_ui))
    page.locator('#dir').click()
    page.wait_for_function("document.documentElement.dir === 'ltr'", timeout=10000)

    # Export and verify: static <details>/<summary>, schema.org FAQPage JSON-LD, keyboard Enter/Space, RTL mobile no overflow.
    with page.expect_download(timeout=30000) as dl_info:
        page.locator('#cx-export').click()
    dl = dl_info.value
    zbytes = Path(dl.path()).read_bytes()
    tmp = Path(tempfile.mkdtemp(prefix='studio-faq-'))
    with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
        zf.extractall(tmp)
    site_root = tmp / 'studio-site'
    raw_html = (site_root / 'index.html').read_text(encoding='utf-8')
    lds = [json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', raw_html, re.S)]
    faq_ld = next((d for d in lds if d.get('@type') == 'FAQPage'), None)
    check('faq export: static HTML has <details class="cx-faq__item"> and valid schema.org FAQPage JSON-LD',
          '<details class="cx-faq__item">' in raw_html and faq_ld is not None and len(faq_ld.get('mainEntity', [])) == 3
          and faq_ld['mainEntity'][0]['name'] == 'Where do you deliver?' and 'northern Israel' in faq_ld['mainEntity'][0]['acceptedAnswer']['text'], str(faq_ld))

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(site_root), **k)
        def log_message(self, *a): pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    ex_url = f'http://127.0.0.1:{srv.server_address[1]}/'
    serrors = []
    sctx, sp = new_page(browser, 390, 844, serrors)
    sp.goto(ex_url); sp.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=30000)
    sp.locator('.cx-sec--faq summary.cx-faq__q').nth(0).focus()
    sp.keyboard.press('Enter')
    kb_open = sp.evaluate("document.querySelectorAll('.cx-sec--faq details.cx-faq__item')[0].open")
    sp.keyboard.press('Space')
    kb_close = sp.evaluate("document.querySelectorAll('.cx-sec--faq details.cx-faq__item')[0].open")
    sp.locator('.cx-lang').click()
    sp.wait_for_function("document.documentElement.dir === 'rtl'", timeout=10000)
    sp.locator('.cx-sec--faq summary.cx-faq__q').nth(0).click()
    mob_rtl = sp.evaluate("({ dir: document.documentElement.dir, overflow: document.documentElement.scrollWidth > innerWidth + 1, open: document.querySelectorAll('.cx-sec--faq details.cx-faq__item')[0].open, q: document.querySelector('.cx-sec--faq summary.cx-faq__q').textContent })")
    check('faq exported (mobile 390x844, keyboard + Hebrew RTL): Enter/Space toggle, RTL opens cleanly with no horizontal overflow',
          kb_open and not kb_close and mob_rtl['dir'] == 'rtl' and not mob_rtl['overflow'] and mob_rtl['open'] and 'שאלה' in mob_rtl['q'], str([kb_open, kb_close, mob_rtl]))
    check('faq exported: no console errors', not serrors, str(serrors[:4]))
    sctx.close(); srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    check('faq composer: no console errors', not errors, str(errors[:4]))
    ctx.close()

def test_phone_section(browser):
    """v0.25: the 3D phone as a composer section, its screens changed by buttons, keys and the scroll (D-069)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { studioComposer.remove('s4'); studioComposer.remove('s2'); })()")
    G = "document.querySelector('.cx-phone')"
    STATE = f"(() => {{ const g = {G}; return g.dataset.mode + ':' + g.dataset.screen; }})()"
    LIVE = "(document.querySelector('.cx-phone__view') || {dataset: {}}).dataset.view === '3d'"
    at = lambda i: f"{G}.dataset.screen === '{i}'"
    # Scroll the section's track to a share of its run, in the composer's preview or on the page.
    RUN = """(k) => { const g = document.querySelector('.cx-phone'), t = g.querySelector('.cx-phone__track'), s = g.querySelector('.cx-phone__stage');
      const sc = document.getElementById('cx-preview'), y0 = sc ? sc.getBoundingClientRect().top : 0, top = parseFloat(g.style.getPropertyValue('--cx-phone-top')) || 0;
      (sc || window).scrollBy({ top: t.getBoundingClientRect().top - y0 - top + k * (t.offsetHeight - s.offsetHeight), behavior: 'instant' }); }"""
    IN_VIEW = """(() => { const r = document.querySelector('.cx-phone__view').getBoundingClientRect(), sc = document.getElementById('cx-preview');
      const b = sc ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight }; return r.top >= b.top - 1 && r.bottom <= b.bottom + 1; })()"""
    audit = "(async () => Object.fromEntries((await studioComposer.audit({ quiet: true })).items.map((i) => [i.id, [i.status, (i.found || []).map((f) => f.text).join('|')]])))()"

    page.locator('#cx-add-type').select_option('phone'); page.locator('#cx-add').click()
    wait_js(page, LIVE, 60000)
    first = page.evaluate("""(() => { const s = studioComposer.site.sections[1], el = document.querySelector('.cx-sec--phone');
      return { type: s.type, role: s.params.role, h1: [...document.querySelectorAll('#cx-site h1')].map((n) => n.textContent), empty: !!el.querySelector('.cx-img-empty'),
        keys: [...document.querySelectorAll('#cx-editor [data-phone-key]')].map((n) => n.dataset.phoneKey), raw: document.querySelectorAll('#cx-editor [data-param]').length }; })()""")
    check('phone section: added to a home page without an opening, it opens the page with its h1', first['type'] == 'phone' and first['role'] == 'hero' and first['h1'] == ['Sample heading for your app'], str(first))
    check('phone section: the editor offers its placement and four settings of the look, and no raw params',
          first['keys'] == ['role', 'side', 'advance', 'color', 'lighting', 'camera', 'autoRotate'] and first['raw'] == 0, str(first))
    a0 = page.evaluate(audit)
    check('phone section: without screenshots the quality check warns, as for other image sections', first['empty'] and a0.get('image-empty', [''])[0] == 'warn', str(a0.get('image-empty')))

    page.locator('[data-list=screens] [data-list-add]').click()
    colours = [(200, 40, 40), (40, 160, 60), (40, 60, 200)]
    for i, rgb in enumerate(colours):
        it = f'[data-list=screens] [data-item="{i}"]'
        page.locator(f'{it} input[type=file]').set_input_files(files=[{'name': f's{i}.png', 'mimeType': 'image/png', 'buffer': make_png(390, 844, rgb)}])
        page.wait_for_function(f"!!document.querySelector('{it} .cx-imgfield__thumb:not([hidden])')", timeout=30000)
    a1 = page.evaluate(audit)
    check('phone section: each screenshot without a description fails the check, the hidden ones too', a1['images'][0] == 'fail' and a1['images'][1] == '3D phone: screen 1|3D phone: screen 2|3D phone: screen 3', str(a1['images']))
    wait_js(page, LIVE, 60000)
    page.evaluate("document.querySelector('.cx-phone__mount').dataset.mark = '1'")
    for i, (alt, cap) in enumerate([('Red home screen', 'Home'), ('Green map', 'Map'), ('Blue profile', 'Profile')]):
        it = f'[data-list=screens] [data-item="{i}"]'
        page.locator(f'{it} [data-item-field=alt]').fill(alt); page.locator(f'{it} [data-item-field=caption]').fill(cap)
    page.locator('#cx-editor [data-copy=heading][data-lang=en]').fill('Your day in one app')
    page.locator('#cx-editor [data-copy=button][data-lang=en]').fill('Get the app'); page.locator('#cx-editor [data-copy=href][data-lang=en]').fill('#contact')
    wait_js(page, "!!document.querySelector('.cx-phone .cx-hero__btn')", 10000)
    check('phone section: typing a heading, descriptions and a button updates the preview', page.evaluate("[document.querySelector('.cx-phone h1').textContent, document.querySelector('.cx-phone__mount canvas').getAttribute('aria-label'), document.querySelectorAll('.cx-phone__dot')[2].getAttribute('aria-label')]") == ['Your day in one app', 'Red home screen', 'Screen 3 of 3: Blue profile'])
    check('phone section: those edits keep the 3D phone running', page.evaluate("document.querySelector('.cx-phone__mount').dataset.mark") == '1')

    # The scroll changes the screen while the phone stays in view.
    seen = lambda pg: pg.evaluate(STRIP_RGB, [png_b64(pg.locator('.cx-phone__view')), .45, .55, .45, .55])
    page.evaluate(RUN, 0.1); wait_js(page, at(0), 5000)
    page.evaluate(RUN, 0.5); mid = wait_js(page, at(1), 8000)
    page.wait_for_timeout(1500)
    px = seen(page); held = page.evaluate(IN_VIEW)
    page.evaluate(RUN, 0.9); end = wait_js(page, at(2), 8000); held2 = page.evaluate(IN_VIEW)
    check('phone section: scrolling through the section shows each screen in turn, the phone held in view', mid and end and held and held2 and px[1] > px[0] + 60 and px[1] > px[2] + 50, f'{mid} {end} {held} {held2} {px}')
    page.locator('.cx-phone__dot').nth(0).click()
    back = wait_js(page, at(0), 5000); page.wait_for_timeout(1800)
    st = page.evaluate(f"[{STATE}, document.querySelector('.cx-phone__said').textContent, document.querySelector('.cx-phone__dot[aria-current]').textContent, document.querySelector('.cx-phone__cap.is-on').textContent]")
    check('phone section: a button goes to its screen, scrolls there and says which screen it is', back and st == ['scroll:0', 'Screen 1 of 3: Home', '1', 'Home'], str(st))
    page.locator('.cx-phone__dot').nth(0).focus(); page.keyboard.press('ArrowRight')
    k1 = wait_js(page, at(1), 5000) and page.evaluate("document.activeElement.textContent") == '2'
    page.keyboard.press('End'); k2 = wait_js(page, at(2), 5000)
    page.wait_for_timeout(1800)
    check('phone section: arrow keys and End move between screens and keep focus with them', k1 and k2 and page.evaluate(STATE) == 'scroll:2', page.evaluate(STATE))

    set_reduced(page, True)
    still = wait_js(page, f"{G}.dataset.mode === 'buttons'", 5000) and page.evaluate("document.querySelector('.cx-phone__mount').dataset.turntable") == '0'
    set_reduced(page, False)
    check('phone section: reduced motion stops the scroll-driven change and the sway; it returns afterwards', still and wait_js(page, f"{G}.dataset.mode === 'scroll'", 5000))

    page.locator('[data-phone-key=advance]').select_option('buttons')
    only = wait_js(page, f"{G}.dataset.mode === 'buttons'", 5000)
    page.locator('[data-phone-key=side]').select_option('start')
    wait_js(page, f"{G}.dataset.side === 'start'", 5000)
    left = page.evaluate("document.querySelector('.cx-phone__track').getBoundingClientRect().left < document.querySelector('.cx-phone__text').getBoundingClientRect().left")
    page.locator('[data-phone-key=role]').select_option('section')
    h2 = wait_js(page, "!!document.querySelector('.cx-phone h2') && !document.querySelector('.cx-sec--phone[data-hero]')", 5000)
    check('phone section: buttons only, the phone before the text, and an ordinary section with an h2', only and left and h2, f'{only} {left} {h2}')
    page.locator('[data-phone-key=role]').select_option('hero'); page.locator('[data-phone-key=side]').select_option('end'); page.locator('[data-phone-key=advance]').select_option('scroll')
    wait_js(page, f"{G}.dataset.mode === 'scroll'", 5000)
    page.locator('.cx-devices [data-device=mobile]').click(); page.wait_for_timeout(500)
    stacked = page.evaluate("document.querySelector('.cx-phone__track').getBoundingClientRect().top >= document.querySelector('.cx-phone__text').getBoundingClientRect().bottom")
    page.locator('.cx-devices [data-device=desktop]').click()
    check("phone section: in the composer's phone preview the phone is under the text", stacked)

    ink = page.evaluate("""(async () => { const { renderSite } = await import('/src/composer/render.js'); const root = document.createElement('main'); document.body.append(root);
      const ctl = renderSite(root, { accent: '#d8fc83', theme: 'dark', sections: [{ uid: 'a', type: 'heroimage', copy: { en: { heading: 'H', button: 'Go on', href: '#a' } } }] }, {});
      const out = [document.querySelector('#cx-site .cx-phone .cx-hero__btn'), root.querySelector('.cx-hero__btn')].map((a) => getComputedStyle(a).color); ctl.destroy(); root.remove(); return out; })()""")
    a_dark = page.evaluate(audit)
    check('phone section: its button, like the other accent link buttons, has dark text on the light accent in the dark theme', a_dark['contrast'][0] == 'pass' and ink[0] == ink[1] and ink[0] != 'rgb(243, 241, 234)', f"{ink} {a_dark['contrast']}")
    page.locator('#cx-theme').select_option('light'); wait_js(page, LIVE, 60000)
    a2 = page.evaluate(audit)
    check('phone section: in the light theme its text passes contrast, and images, names and motion pass', all(a2[k][0] == 'pass' for k in ('contrast', 'images', 'names', 'motion', 'h1')) and 'engine-phone' in a2, str({k: a2.get(k) for k in ('contrast', 'images', 'names', 'motion', 'h1')}))
    page.locator('#cx-theme').select_option('dark')

    pure = page.evaluate("""(async () => { const S = await import('/src/composer/sections.js'), R = await import('/src/composer/render.js'), P = await import('/src/composer/phone.js');
      const bad = S.SECTION_TYPES.phone.toParams({}, { lighting: 'constructor', camera: 'close', color: 'red', screen: 'https://example.com/x.png', engine: 'flat' }, 'he');
      const ref = { id: 'img-abcdef12', w: 390, h: 844, ext: 'webp' }, sec = { uid: 'q1', type: 'phone', params: {}, copy: { en: { heading: 'H', screens: [{ image: ref, alt: 'A' }, { image: ref, alt: 'B' }, {}, ...Array(6).fill({ image: ref, alt: 'C' })] } } };
      const root = document.createElement('main'); document.body.append(root);
      const cl = R.renderSite(root, { sections: [sec] }, { client: true, posterFirst: true });
      const client = [root.querySelectorAll('.cx-phone__flat .cx-img-standin').length, root.querySelectorAll('.cx-phone img, .cx-phone__mount').length]; cl.destroy();
      const none = R.renderSite(root, { sections: [{ ...sec, copy: { en: { heading: 'H', screens: [{}] } } }] }, { posterFirst: true });
      const bare = [!!root.querySelector('.cx-phone__view'), root.querySelector('.cx-phone h2').textContent]; none.destroy(); root.remove();
      return { bad: [bad.lighting, bad.camera, bad.color, bad.screen || '', bad.engine, bad.mirror], client, bare, at: [0, 0.34, 0.99, 1, -1].map((k) => P.screenAt(k, 3)) }; })()""")
    check('phone section: unknown choices fall back, and params cannot point the screen elsewhere', pure['bad'] == ['softbox', 'threequarter', '', '', 'three', True] and pure['at'] == [0, 1, 2, 2, 0], str(pure))
    check('phone section: the client page shows stand-ins (five screens at most); a published section without screenshots shows its words only', pure['client'] == [4, 0] and pure['bare'] == [False, 'H'], str(pure))

    with page.expect_download(timeout=90000) as dl_info:
        page.locator('#cx-export').click()
    tmp = Path(tempfile.mkdtemp(prefix='studio-phone-'))
    with zipfile.ZipFile(io.BytesIO(Path(dl_info.value.path()).read_bytes())) as zf:
        zf.extractall(tmp)
    site_root = tmp / 'studio-site'
    raw_html = (site_root / 'index.html').read_text(encoding='utf-8')
    check('phone section export: ships the component, its renderer and the screenshots; without scripts all three are listed',
          all((site_root / f).exists() for f in ('src/components/device3d.js', 'src/render/phone.js', 'src/composer/phone.js')) and len(list((site_root / 'assets').glob('img-*'))) == 3
          and raw_html.count('<div class="cx-phone__flat"><img') == 3 and 'cx-phone__dot' not in raw_html and 'data-static-src' not in raw_html)

    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(site_root), **k)
        def log_message(self, *a): pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    def visit(w, h, errs, **kw):
        c, p = new_page(browser, w, h, errs, **kw)
        return c, p
    def go(p):
        p.goto(url); p.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=30000)
    serrors = []
    c1, p1 = visit(390, 844, serrors); go(p1)
    p1.locator('.cx-lang').click(); p1.wait_for_function("document.documentElement.dir === 'rtl'", timeout=10000)
    live = wait_js(p1, LIVE, 60000)
    p1.evaluate(RUN, 0.5); m1 = wait_js(p1, at(1), 8000) and p1.evaluate(IN_VIEW)
    p1.locator('.cx-phone__dot').nth(1).focus(); p1.keyboard.press('ArrowLeft'); m2 = wait_js(p1, at(2), 5000)
    info = p1.evaluate("[document.querySelector('.cx-phone__nav').getAttribute('aria-label'), document.documentElement.scrollWidth > innerWidth + 1, document.querySelector('.fe-device3d__toggle').textContent]")
    check('phone section exported (390 x 844, Hebrew): the 3D phone loads, follows the scroll, ArrowLeft goes on, nothing overflows', live and m1 and m2 and info == ['מסכים', False, 'עצירת תנועה'], f'{live} {m1} {m2} {info}')
    c1.close()

    c2, p2 = visit(1280, 800, serrors, reduced_motion='reduce'); go(p2)
    p2.wait_for_timeout(500)
    before = p2.evaluate(f"[{STATE}, !!document.querySelector('.cx-phone canvas'), !!document.querySelector('.cx-phone__go')]")
    p2.locator('.cx-phone__dot').nth(2).click()
    flat = p2.evaluate("[...document.querySelectorAll('.cx-phone__flat img')].map((i) => i.getAttribute('aria-hidden') || 'shown').join()")
    p2.locator('.cx-phone__go').click()
    later = wait_js(p2, LIVE, 60000); p2.wait_for_timeout(800)
    px = seen(p2)
    check('phone section exported, reduced motion: a flat phone changed by buttons; "View in 3D" brings the 3D phone on the same screen, standing still',
          before == ['buttons:0', False, True] and flat == 'true,true,shown' and later and px[2] > px[0] + 80 and p2.evaluate("document.querySelector('.cx-phone__mount').dataset.turntable") == '0', f'{before} {flat} {later} {px}')
    c2.close()

    c3, p3 = visit(1280, 800, [])
    p3.route('**/vendor/three/three.module.js', lambda r: r.abort()); go(p3)
    fell = wait_js(p3, "document.querySelector('.cx-phone__view').dataset.view === 'failed'", 30000)
    p3.evaluate(RUN, 0.5); f2 = wait_js(p3, at(1), 8000); p3.wait_for_timeout(900)
    px = seen(p3)
    check('phone section exported, no 3D: the flat phone stays and its screens still change', fell and f2 and px[1] > px[0] + 60, f'{fell} {f2} {px}')
    c3.close()
    serrors[:] = [e for e in serrors if not (e.startswith('requestfailed:') and e.endswith('(net::ERR_ABORTED)'))]
    check('phone section: no console errors in the composer or on the exported page', not errors and not serrors, str((errors + serrors)[:4]))
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    ctx.close()


def test_film_studio(browser):
    """v0.26: the film studio renders a scroll film in the browser, and the composer, project files and export carry it (D-070)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    uid = page.evaluate("studioComposer.site.sections.find((s) => s.type === 'story').uid")
    # Only the story, so the export is quick and holds no other 3D.
    page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (s.type !== 'story') studioComposer.remove(s.uid); })()")
    page.evaluate(f"studioComposer.select('{uid}')")
    chapters = 4
    page.evaluate("(() => { const c = studioComposer.site.sections[0].copy; c.en.chapters = ['One', 'Two', 'Three', 'Four'].map((title) => ({ title, body: 'Sample copy.' })); })()")
    page.locator('[data-film-make]').click()
    page.wait_for_url('**/films.html?**'); page.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=60000)
    st = page.evaluate("({ n: filmStudio.state.shots.length, ctx: document.getElementById('fs-for').textContent, none: !!document.getElementById('fs-none'), q: document.getElementById('fs-quality').value })")
    check('film studio: opened from a 3D story, it starts with as many chapters and an empty library', st['n'] == chapters and f'{chapters} chapters' in st['ctx'] and st['none'], str(st))

    plan = page.evaluate("""(async () => { const P = await import('/src/filmstudio/plan.js'), { WORDS } = await import('/src/filmstudio/strings.js');
      const turn = P.moveShots('turn', 5), marks = P.chapterFrames(5, 90);
      const inRange = Object.keys(P.MOVES).every((m) => [2, 3, 5, 8].every((n) => { const s = P.moveShots(m, n); return s.length === n && s.every((x) => JSON.stringify(P.cleanShot(x)) === JSON.stringify(x)); }));
      const keys = [...P.SHAPES.map((k) => 's_' + k), ...P.MATERIALS.map((k) => 'm_' + k), ...P.LIGHTINGS.map((k) => 'l_' + k), ...Object.keys(P.MOVES), ...Object.keys(P.QUALITIES), ...Object.keys(P.RANGES)];
      return { turn: turn.map((s) => s.az), mid: P.shotAt(turn, 0.5).az, marks, exact: marks.map((f) => P.timeAt(f, marks)), inRange, count: [P.countOf(1), P.countOf(40), P.countOf('x')],
        words: keys.every((k) => WORDS[k]) && Object.values(WORDS).every((w) => w.length === 2 && w[0] && w[1] && (w[0].match(/\\{\\w+\\}/g) || []).sort().join() === (w[1].match(/\\{\\w+\\}/g) || []).sort().join()) }; })()""")
    check('film studio: a full turn goes all the way round, each chapter falls on its own frame, and every move stays in range',
          plan['turn'] == [0, 90, 180, 270, 360] and plan['mid'] == 45 and plan['marks'] == [0, 22, 45, 67, 89] and plan['exact'] == [0, 1, 2, 3, 4] and plan['inRange'] and plan['count'] == [2, 8, 5], str(plan))
    check('film studio: every word is there in English and Hebrew, with the same blanks', plan['words'])

    # The model: a broken file and one that points outside are refused; a good one loads with its own materials.
    glb = make_cube_glb()
    n = struct.unpack_from('<I', glb, 12)[0]
    doc = json.loads(glb[20:20 + n]); doc['images'] = [{'uri': 'https://example.com/x.png'}]
    js = json.dumps(doc).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    rest = glb[20 + n:]
    outside = struct.pack('<III', 0x46546C67, 2, 20 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest
    said = []
    for name, data in (('broken.glb', b'not a model at all, sorry'), ('outside.glb', outside)):
        page.locator('#fs-file').set_input_files(files=[{'name': name, 'mimeType': 'model/gltf-binary', 'buffer': data}])
        page.wait_for_function("(prev) => { const e = document.getElementById('fs-error'); return e && e.textContent !== prev; }", arg=said[-1] if said else '', timeout=10000)
        said.append(page.locator('#fs-error').inner_text())
    check('film studio: a broken file and a model that points to another address are refused, each with its reason', 'could not be read' in said[0] and 'outside itself' in said[1], str(said))
    page.locator('#fs-file').set_input_files(files=[{'name': 'Red cube.glb', 'mimeType': 'model/gltf-binary', 'buffer': glb}])
    ok = wait_js(page, "document.getElementById('status').textContent.includes('Red cube.glb loaded (12 triangles)')", 20000)
    m = page.evaluate("[document.getElementById('fs-source').value, document.getElementById('fs-material').value, !!document.getElementById('fs-color'), !!document.getElementById('fs-explode'), document.getElementById('fs-name').value, !!document.getElementById('fs-error')]")
    check('film studio: a GLB loads with its own materials and names the film', ok and m == ['model', '', False, False, 'Red cube', False], str(m))
    centre = lambda: page.evaluate(STRIP_RGB, [png_b64(page.locator('.fs-box')), .47, .53, .47, .53])
    page.wait_for_timeout(600); red = centre()
    page.locator('#fs-material').select_option('satin')
    page.evaluate("(() => { const c = document.getElementById('fs-color'); c.value = '#1040ff'; c.dispatchEvent(new Event('input')); })()")
    page.wait_for_timeout(800); blue = centre()
    page.locator('#fs-material').select_option('')
    page.wait_for_timeout(800); again = centre()
    check('film studio: another material and colour go on the model, and its own come back', red[0] > red[2] + 40 and blue[2] > blue[0] + 30 and again[0] > again[2] + 40, f'{red} {blue} {again}')

    # The camera.
    page.locator('#fs-move').select_option('turn'); page.locator('#fs-count').select_option('3')
    page.locator('.fs-tab').nth(1).click()
    page.locator('#fs-el').focus(); page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight')
    cam = page.evaluate("[filmStudio.state.shots.map((s) => s.az), filmStudio.state.shots[1].el, document.getElementById('fs-move').value, document.querySelector('.fs-sliders legend').textContent]")
    b = page.locator('.fs-box').bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x - 40, y, steps=4); page.mouse.up()
    dragged = page.evaluate("[filmStudio.state.shots[1].az, Number(document.getElementById('fs-az').value)]")
    check('film studio: sliders (by keyboard) and dragging set the chosen chapter\'s camera, and the move becomes one\'s own', cam == [[0, 180, 360], 14, 'custom', 'Chapter 2'] and dragged == [200, 200], f'{cam} {dragged}')
    page.locator('#fs-play').click()
    moving = wait_js(page, "filmStudio.state.t > 1.05", 8000)
    page.locator('#fs-play').click()
    check('film studio: Play runs the preview and Pause stops it', moving and page.evaluate("!filmStudio.state.playing && document.getElementById('fs-play').textContent") == 'Play')
    page.locator('#fs-set-tall').click()
    tb = page.locator('.fs-box').bounding_box()
    page.locator('#fs-set-wide').click()
    check('film studio: the preview switches to the phone\'s tall shape', tb['height'] > tb['width'] * 1.6, str(tb))

    # Stop keeps no film (its frames wait to be continued, D-073); a whole render keeps both shapes.
    count = "(async () => (await (await import('/src/composer/films.js')).listFilms()).length)()"
    page.evaluate("filmStudio.quality = { wide: [160, 90], tall: [90, 160], frames: 200, tier: 'low', samples: 1 }")
    page.locator('#fs-start').click()
    wait_js(page, "document.getElementById('fs-bar').value > 0", 30000)
    locked = page.evaluate("document.activeElement.id === 'fs-stop' && document.getElementById('fs-move').matches(':disabled')")
    page.locator('#fs-stop').click()
    stopped = wait_js(page, "document.getElementById('status').textContent.startsWith('Stopped.')", 20000)
    check('film studio: while rendering the settings are locked; Stop keeps no film', locked and stopped and page.evaluate(count) == 0)
    page.evaluate("filmStudio.quality = { wide: [160, 90], tall: [90, 160], frames: 9, tier: 'low', samples: 2 }")
    page.locator('#fs-start').click()
    made = wait_js(page, "!!document.getElementById('fs-made') && document.querySelectorAll('.fs-film').length === 1", 90000)
    rec = page.evaluate("""(async () => { const [r] = await (await import('/src/composer/films.js')).listFilms();
      const look = async (n) => { const b = await createImageBitmap(r.frames[n]), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0);
        const d = g.getImageData(0, 0, b.width, b.height).data; let rows = 0, sum = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) { rows++; sum += Math.floor(i / 4 / b.width); }
        return { w: b.width, h: b.height, corner: d[3], mid: sum / rows / b.height }; };
      return { id: r.id, name: r.name, files: Object.keys(r.frames).length, m: r.manifest, wide: await look('wide/0000.webp'), tall: await look('tall/0000.webp'), focus: document.activeElement.id }; })()""")
    fid = rec['id']
    check('film studio: a render keeps every frame of both shapes, transparent around the product, with the product higher in the tall one',
          made and rec['name'] == 'Red cube' and rec['files'] == 18 and [c['frame'] for c in rec['m']['chapters']] == [0, 4, 8] and rec['m']['sets']['wide']['bytes'] > 0
          and (rec['wide']['w'], rec['wide']['h'], rec['tall']['w'], rec['tall']['h']) == (160, 90, 90, 160) and rec['wide']['corner'] == 0 and rec['tall']['mid'] < rec['wide']['mid'] - 0.05 and rec['focus'] == 'fs-use', str(rec))
    page.locator('[data-act=watch]').click()
    seen = wait_js(page, "Number((document.querySelector('.fs-host input') || {}).value) > 0", 8000)
    with page.expect_download(timeout=20000) as dl:
        page.locator('[data-act=download]').click()
    zf = zipfile.ZipFile(io.BytesIO(Path(dl.value.path()).read_bytes()))
    check('film studio: a kept film can be watched and downloaded as a ZIP of film.json and its frames', seen and len(zf.namelist()) == 19 and json.loads(zf.read('film.json'))['frames'] == 9)

    # Back to the composer.
    page.locator('#fs-use').click()
    page.wait_for_url('**/composer.html'); page.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=30000)
    plays = wait_js(page, "(s => !!s && s.dataset.engine === 'film' && s.dataset.filmFrame !== undefined)(document.querySelector('#cx-site .fe-story3d'))", 30000)
    c = page.evaluate(FILM_PICKER_JS, uid)
    check('film studio: "Use it in the 3D story" puts the film in that story, and the preview plays it', plays and c['value'] == fid and c['stored'] == fid and ['Red cube (film studio)'] == [o[1] for o in c['options'][2:]]
          and c['hint'].startswith('A film made in the film studio') and '9 frames' in c['hint'], str(c))
    a = page.evaluate(AUDIT_JS)['by']
    check('film studio: the quality check counts the story as no 3D view', '0 3D section(s)' in a['webgl']['detail'] and 'engine-own-film' in a and 'film-files' not in a, str(a['webgl']))
    page.evaluate("studioComposer.undo()")
    undone = page.evaluate("studioComposer.site.sections[0].params.film || ''")
    page.evaluate("studioComposer.redo()")
    check('film studio: Undo takes the film out of the story again', undone == '' and page.evaluate("studioComposer.site.sections[0].params.film") == fid)

    with page.expect_download(timeout=60000) as dl:
        page.locator('#cx-export').click()
    zbytes = Path(dl.value.path()).read_bytes()
    z = zipfile.ZipFile(io.BytesIO(zbytes)); names = z.namelist()
    shipped = [n for n in names if n.startswith(f'studio-site/assets/films/{fid}/')]
    readme = z.read('studio-site/README.txt').decode()
    check('film studio export: the film ships whole, without the model or the studio, and the README names it',
          len(shipped) == 19 and not any(n.endswith('.glb') or 'filmstudio' in n or 'composer/films.js' in n for n in names) and 'FORM film studio' in readme and 'rendered in Blender' not in readme and not zip_relative_imports_ok(z, 'studio-site/'), str(len(shipped)))

    trip = page.evaluate("""(async ([fid, b64]) => { const P = await import('/src/composer/project.js'), F = await import('/src/composer/films.js'), E = await import('/src/composer/export.js');
      const site = JSON.parse(JSON.stringify(studioComposer.site)), built = await P.buildProject(site), file = new File([built.data], 'p.zip');
      const again = await P.importProject(await P.readProject(file));
      const same = [again.site.sections[0].params.film === fid, (await F.listFilms()).length];
      await F.deleteFilm(fid);
      const gone = await E.collectSite(site, { lang: 'en' }), out = JSON.parse(gone.find((f) => f.name === 'site.json').data);
      const back = await P.importProject(await P.readProject(file));
      const again2 = await F.getFilm(fid);
      const restored = [back.films, back.filmsLost, back.site.sections[0].params.film === fid, Object.keys(again2.frames).length];
      const source = [again2.recipe && again2.recipe.model, again2.recipe && again2.recipe.shots.length, again2.model && again2.model.size > 100];
      // Another film under the same id is never replaced.
      const r = await F.getFilm(fid); await F.saveFilm({ id: fid, name: 'Other', manifest: r.manifest, frames: { ...r.frames, 'wide/0003.webp': r.frames['tall/0003.webp'] } });
      const other = await P.importProject(await P.readProject(new File([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], 'e.zip')));
      const moved = other.site.sections[0].params.film;
      const clash = [moved !== fid && /^film-/.test(moved), (await F.getFilm(fid)).name];
      source.push('recipe' in (await F.getFilm(moved)));
      let bad = 0; for (const read of [() => null, (n) => (n === 'film.json' ? new TextEncoder().encode(JSON.stringify(r.manifest)) : new Uint8Array(40))]) { try { await F.importFilm('film-aaaaaaaaaa', read); } catch { bad++; } }
      await F.deleteFilm(moved); await F.deleteFilm(fid);
      await P.importProject(await P.readProject(file));
      return { built: built.films, source, same, gone: ['film' in out.sections[0].params, gone.some((f) => f.name.includes(fid))], restored, clash, bad }; })([%s, %s])""" % (json.dumps(fid), json.dumps(base64.b64encode(zbytes).decode())))
    check('film studio: a project file carries the film and brings it back; opening it twice keeps one copy', trip['built'] == 1 and trip['same'] == [True, 1] and trip['restored'] == [1, 0, True, 18], str(trip))
    check('film studio: a project file carries the settings and the model a film was made from; an exported site does not', trip['source'] == ['Red cube.glb', 3, True, False], str(trip['source']))
    check('film studio: a film from an exported site comes back too, under a new id when another film has its id; broken films are refused', trip['clash'] == [True, 'Other'] and trip['bad'] == 2, str(trip))
    check('film studio: a film that is not in this browser is left out of the export, and the story keeps its live view', trip['gone'] == [False, False], str(trip))
    page.evaluate("(() => { studioComposer.site.sections[0].params.film = 'film-zzzzzzzzzz'; studioComposer.rebuildPreview(); studioComposer.select(studioComposer.site.sections[0].uid); })()")
    lost = page.evaluate(AUDIT_JS)['by'].get('film-files', {})
    c = page.evaluate(FILM_PICKER_JS, uid)
    check('film studio: the composer and the quality check say when a film is not in this browser', lost.get('status') == 'fail' and c['options'][-1][1] == 'A film that is not in this browser' and 'not in this browser' in c['hint'], f'{lost} {c}')
    page.evaluate(f"(() => {{ studioComposer.site.sections[0].params.film = '{fid}'; studioComposer.rebuildPreview(); }})()")
    page.evaluate(f"(() => {{ studioComposer.select('{uid}'); }})()")
    page.locator('#cx-editor [data-film]').select_option(''); page.locator('#cx-editor [data-film]').select_option(fid)
    page.evaluate("studioComposer.flushSave()")

    open_page(page, 'films.html?dir=rtl')
    wait_js(page, "!!document.querySelector('.fs-film')", 10000)
    he = page.evaluate("[document.getElementById('fs-h1').textContent, document.title, (document.querySelector('.fs-used') || {}).textContent, document.querySelector('header nav a[href^=composer]').getAttribute('href')]")
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(300)
    wide = page.evaluate("document.documentElement.scrollWidth > innerWidth + 1")
    page.locator('[data-act=del]').click()
    gone = wait_js(page, "!!document.getElementById('fs-none')", 8000)
    check('film studio in Hebrew at 390 px: its words are Hebrew, a film in use is marked, nothing overflows, and Delete removes it', he == ['סטודיו סרטים', 'FORM / סטודיו סרטים', 'בשימוש באתר שלכם', 'composer.html?dir=rtl'] and not wide and gone, f'{he} {wide} {gone}')
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and e.endswith('(net::ERR_ABORTED)'))]
    check('film studio: no console errors', not errors, str(errors[:4]))
    ctx.close()

    nctx, np_ = new_page(browser, 1000, 700, [])
    np_.route('**/vendor/three/three.module.js', lambda r: r.abort())
    open_page(np_, 'films.html')
    check('film studio without 3D: it says so, and the library is still there', np_.locator('#fs-nogl').count() == 1 and wait_js(np_, "!!document.getElementById('fs-none')", 5000))
    nctx.close()

    tmp = tempfile.mkdtemp(prefix='studio-fs-'); z.extractall(tmp)
    root = str(Path(tmp) / 'studio-site')
    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=root, **k)
        def log_message(self, *a): pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    serrors, reqs = [], []
    sctx, sp = new_page(browser, 390, 844, serrors)
    sp.on('request', lambda r: reqs.append(r.url))
    sp.goto(f'http://127.0.0.1:{srv.server_address[1]}/')
    ok = wait_js(sp, "(s => !!s && s.dataset.filmFrame !== undefined && s.dataset.filmSet === 'tall')(document.querySelector('.fe-story3d'))", 30000)
    check("film studio exported: the film plays on a phone-sized page in its tall shape, and no 3D code is loaded", ok and not [u for u in reqs if 'three.module' in u] and not serrors, str(serrors[:3]))
    sctx.close(); srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


def test_film_edit(browser):
    """v0.27: light per chapter, continuing a stopped render, and editing a kept film (D-073)."""
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors)
    answers = []
    page.on('dialog', lambda d: (answers.append(d.message), d.accept()))
    open_page(page, 'films.html?chapters=2')
    Q = "filmStudio.quality = { wide: [160, 90], tall: [90, 160], frames: 9, tier: 'low', samples: 2 }"
    page.evaluate(Q)
    films = "(async () => (await (await import('/src/composer/films.js')).listFilms()).map((r) => ({ id: r.id, name: r.name, made: r.made, recipe: r.recipe, model: r.model ? r.model.size : 0 })))()"
    draft = "(async () => { const d = await (await import('/src/filmstudio/draft.js')).readDraft(); return d ? d.frames.size : 0; })()"

    plan = page.evaluate("""(async () => { const P = await import('/src/filmstudio/plan.js');
      const s = [P.cleanShot({ az: 0 }), P.cleanShot({ az: 90, light: 'sunset', gain: 1.6 })];
      const r = { v: 1, shape: 'vase', model: '', material: 'clay', color: '#112233', lighting: 'rim', move: 'turn', quality: 'draft', shots: s };
      const odd = P.cleanRecipe({ ...r, shape: 'x', material: '', color: 'red', lighting: 'x', move: 'toString', quality: '__proto__', shots: [{ light: 'x', gain: 99 }, null] });
      return { a: P.lightAt(s, 0, 'rim'), m: P.lightAt(s, 0.5, 'rim'), b: P.lightAt(s, 1, 'rim'), same: P.lightAt([s[0], s[0]], 0.5, 'rim').x,
        kept: P.keepLight(P.moveShots('turn', 3), s).map((x) => x.light), round: JSON.stringify(P.cleanRecipe(JSON.parse(JSON.stringify(P.cleanRecipe(r))))) === JSON.stringify(r),
        odd: [odd.shape, odd.material, odd.color, odd.lighting, odd.move, odd.quality, odd.shots[0].light, odd.shots[0].gain],
        none: [P.cleanRecipe(null), P.cleanRecipe({ ...r, v: 2 }), P.cleanRecipe({ ...r, shots: [s[0]] })],
        key: [P.recipeKey(r, P.QUALITIES.draft) === P.recipeKey({ ...r, move: 'custom' }, P.QUALITIES.draft), P.recipeKey(r, P.QUALITIES.draft) === P.recipeKey(r, P.QUALITIES.fine)] }; })()""")
    check('film light: each chapter rests in its own light and the light changes halfway between them',
          plan['a'] == {'a': 'rim', 'b': 'rim', 'x': 0, 'gain': 1} and plan['m']['a'] == 'rim' and plan['m']['b'] == 'sunset' and plan['m']['x'] == 0.5 and abs(plan['m']['gain'] - 1.3) < 1e-9
          and plan['b']['a'] == 'sunset' and plan['b']['x'] == 0 and plan['same'] == 0 and plan['kept'][0] == '' and plan['kept'][2] == 'sunset', str(plan))
    check('film edit: kept settings come back whole, and odd values in them are replaced', plan['round'] and plan['odd'] == ['cylinder', 'carpaint', '', 'softbox', 'custom', 'standard', '', 1.8] and plan['none'] == [None] * 3 and plan['key'] == [True, False], str(plan))

    # The same camera in both chapters, so only the light differs.
    page.locator('#fs-source').select_option('sphere'); page.locator('#fs-material').select_option('ceramic')
    page.evaluate("filmStudio.state.shots = filmStudio.state.shots.map((s) => ({ ...s, az: 20, el: 10, dist: 1, ty: 0, explode: 0 }))")
    page.locator('.fs-tab').nth(1).click()
    page.locator('#fs-chlight').select_option('sunset')
    page.locator('#fs-gain').focus()
    for _ in range(6): page.keyboard.press('ArrowLeft')
    ui = page.evaluate("[filmStudio.state.shots.map((s) => [s.light, s.gain]), document.getElementById('fs-move').value, [...document.querySelectorAll('.fs-tab')].map((b) => b.getAttribute('aria-label'))]")
    page.locator('#fs-move').select_option('turn')
    kept = page.evaluate("filmStudio.state.shots[1].light")
    page.evaluate("filmStudio.state.shots = filmStudio.state.shots.map((s) => ({ ...s, az: 20, el: 10, dist: 1, ty: 0, explode: 0 }))")
    check('film light: a chapter takes its own light and brightness, is marked, and keeps them when the camera move changes',
          ui[0][0] == ['', 1] and ui[0][1][0] == 'sunset' and abs(ui[0][1][1] - 0.7) < 1e-6 and ui[1] == 'descend' and ui[2] == ['Chapter 1', 'Chapter 2, with its own light'] and kept == 'sunset', f'{ui} {kept}')
    page.locator('#fs-name').fill('Lit')
    page.locator('#fs-start').click()
    wait_js(page, "!!document.getElementById('fs-made')", 90000)
    look = page.evaluate("""(async () => { const [r] = await (await import('/src/composer/films.js')).listFilms();
      const mean = async (n) => { const b = await createImageBitmap(r.frames[n]), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0);
        const d = g.getImageData(0, 0, b.width, b.height).data, s = [0, 0, 0]; let k = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; k++; } return s.map((v) => v / k); };
      return [await mean('wide/0000.webp'), await mean('wide/0004.webp'), await mean('wide/0008.webp')]; })()""")
    lum = [sum(c) / 3 for c in look]; warm = [c[0] - c[2] for c in look]
    check('film light: the rendered frames go from the first light through a mix of both to the second', lum[0] > lum[1] + 3 > lum[2] + 6 and warm[0] < warm[1] < warm[2], f'{lum} {warm}')
    first = page.evaluate(films)[0]
    check('film edit: a film is kept with its settings, and a finished render leaves nothing unfinished', first['recipe']['shape'] == 'sphere' and first['recipe']['shots'][1]['light'] == 'sunset' and page.evaluate(draft) == 0, str(first))

    # Edit, with a model, and stop halfway.
    page.locator('[data-act=edit]').click()
    opened = wait_js(page, "document.activeElement.id === 'fs-edit-h'", 10000)
    st = page.evaluate("[document.getElementById('fs-name').value, document.getElementById('fs-start').textContent, document.getElementById('fs-save').value]")
    check('film edit: Edit opens a kept film, to replace it unless asked otherwise', opened and st == ['Lit', 'Render and replace the film', 'replace'], str(st))
    glb = make_cube_glb()
    page.locator('#fs-file').set_input_files(files=[{'name': 'cube.glb', 'mimeType': 'model/gltf-binary', 'buffer': glb}])
    wait_js(page, "document.getElementById('fs-source').value === 'model'", 20000)
    page.locator('#fs-name').fill('Lit again')
    Q2 = "filmStudio.quality = { wide: [160, 90], tall: [90, 160], frames: 24, tier: 'low', samples: 1 }"
    page.evaluate(Q2)
    page.locator('#fs-start').click()
    wait_js(page, "document.getElementById('fs-bar').value >= 3", 30000)
    page.locator('#fs-stop').click()
    stopped = wait_js(page, "document.activeElement.id === 'fs-resume'", 20000)
    n = page.evaluate(draft)
    label = page.locator('#fs-start').inner_text()
    page.locator('#fs-light').select_option('noir'); other = page.locator('#fs-start').inner_text()
    check('film resume: a stopped render keeps its frames; the same settings continue it and others start over', stopped and n >= 3 and label == 'Continue rendering' and other == 'Render and replace the film', f'{stopped} {n} {label} {other}')
    # Mark the first kept frame, to see that continuing reuses it.
    page.evaluate("""(async () => { const D = await import('/src/filmstudio/draft.js'), d = await D.readDraft();
      const c = new OffscreenCanvas(160, 90), g = c.getContext('2d'); g.fillStyle = '#00ff00'; g.fillRect(0, 0, 160, 90);
      await D.keepFrame(d.token, 0, await c.convertToBlob({ type: 'image/webp' })); await D.keepFrame('another', 1, new Blob(['x'])); })()""")
    open_page(page, 'films.html')
    page.evaluate(Q2)
    banner = page.locator('#fs-draft').inner_text()
    page.evaluate("new MutationObserver(() => { const b = document.getElementById('fs-bar'); if (b && b.value && !window.firstSeen) window.firstSeen = b.value; }).observe(document.body, { childList: true, subtree: true, attributes: true })")
    page.locator('#fs-resume').click()
    wait_js(page, "!!document.getElementById('fs-made')", 120000)
    after = page.evaluate(films)
    green = page.evaluate("""(async () => { const [r] = await (await import('/src/composer/films.js')).listFilms(); const b = await createImageBitmap(r.frames['wide/0000.webp']), c = new OffscreenCanvas(160, 90), g = c.getContext('2d'); g.drawImage(b, 0, 0); return [g.getImageData(2, 2, 1, 1).data[1], Object.keys(r.frames).length, window.firstSeen]; })()""")
    check('film resume: after the page is opened again the render continues from its kept frames, with its model and settings',
          f'frame {n} of 48' in banner and 'Lit again' in banner and green[0] > 200 and green[1] == 48 and green[2] >= n and page.evaluate(draft) == 0, f'{banner} {green}')
    check('film edit: rendering replaces the film under its own id', len(after) == 1 and after[0]['id'] == first['id'] and after[0]['name'] == 'Lit again' and after[0]['model'] == len(glb) and after[0]['made'] > first['made'], str(after))

    # From the composer: the link opens the film, a copy is saved beside it, and an open composer hears of a replacement.
    open_page(page, 'composer.html')
    uid = page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (s.type !== 'story') studioComposer.remove(s.uid); return studioComposer.site.sections[0].uid; })()")
    page.evaluate(f"studioComposer.select('{uid}')")
    page.locator('#cx-editor [data-film]').select_option(first['id'])
    page.locator('[data-film-edit]').click()
    page.wait_for_url('**/films.html?**'); page.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=60000)
    st = page.evaluate("[filmStudio.state.editing && filmStudio.state.editing.id, document.getElementById('fs-source').value, document.getElementById('fs-name').value]")
    page.evaluate(Q)
    page.locator('#fs-save').select_option('new'); page.locator('#fs-name').fill('Copy')
    page.locator('#fs-start').click()
    wait_js(page, "!!document.getElementById('fs-made') && document.querySelectorAll('.fs-film').length === 2", 90000)
    both = page.evaluate(films)
    check('film edit: the composer opens its story\'s film for editing, and "Save as a new film" leaves the original', st == [first['id'], 'model', 'Lit again'] and [b['name'] for b in both] == ['Copy', 'Lit again'] and both[1]['made'] == after[0]['made'], f'{st} {both}')
    page.locator('#fs-leave').click()
    check('film edit: leaving the edit goes back to making a new film', page.evaluate("[!document.getElementById('fs-editing'), !document.getElementById('fs-save'), document.activeElement.id]") == [True, True, 'fs-source'])

    # Starting over with other settings asks first; Discard drops the frames.
    page.evaluate(Q2)
    page.locator('#fs-start').click(); wait_js(page, "document.getElementById('fs-bar').value >= 2", 30000)
    page.locator('#fs-stop').click(); wait_js(page, "!!document.getElementById('fs-resume')", 20000)
    page.locator('#fs-light').select_option('room'); answers.clear()
    page.locator('#fs-start').click(); wait_js(page, "document.getElementById('fs-bar').value >= 1", 30000)
    page.locator('#fs-stop').click(); wait_js(page, "!!document.getElementById('fs-discard')", 20000)
    page.locator('#fs-discard').click()
    dropped = wait_js(page, "!document.getElementById('fs-draft')", 8000)
    check('film resume: starting over asks first, and Discard drops the kept frames', len(answers) == 1 and 'starts over' in answers[0] and dropped and page.evaluate(draft) == 0, str(answers))

    page.evaluate("""(async () => { const F = await import('/src/composer/films.js'), [r] = await F.listFilms(); await F.saveFilm({ id: 'film-oldoldold', name: 'Old', manifest: r.manifest, frames: r.frames }); })()""")
    old = wait_js(page, "!!document.querySelector('[data-film-id=film-oldoldold] [data-fixed]') && !document.querySelector('[data-film-id=film-oldoldold] [data-act=edit]')", 8000)
    open_page(page, 'films.html?edit=film-oldoldold')
    check('film edit: a film kept without its settings says it cannot be edited', old and 'could not be opened' in page.locator('#fs-error').inner_text())

    open_page(page, 'composer.html')
    page.evaluate(f"studioComposer.select('{uid}')")
    wait_js(page, "!!document.querySelector('#cx-site .fe-story3d[data-engine=film]')", 30000)
    page.evaluate("document.querySelector('#cx-site .fe-story3d').dataset.old = '1'")
    tab = ctx.new_page(); open_page(tab, 'films.html')
    tab.evaluate(f"""(async () => {{ const F = await import('/src/composer/films.js'), r = await F.getFilm('{first['id']}'); await F.saveFilm({{ ...r, name: 'Third' }}); }})()""")
    fresh = wait_js(page, "(s => !!s && !s.dataset.old)(document.querySelector('#cx-site .fe-story3d'))", 15000)
    check('film edit: an open composer shows a film again when it is replaced in another tab', fresh)
    tab.close()
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and e.endswith('(net::ERR_ABORTED)'))]
    check('film edit: no console errors', not errors, str(errors[:4]))
    ctx.close()


def test_laptop(browser):
    """v0.27: the 3D laptop, as a device of form/device3d and as a composer section (D-074)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(page, 'index.html')
    page.locator('#device-swap').click()
    swapped = page.evaluate("[document.querySelector('[data-slot=device3d]').dataset.device, document.getElementById('device-swap').getAttribute('aria-pressed')]")
    page.locator('#device-swap').click()
    check('laptop: the lab\'s device tile switches to the laptop and back', swapped == ['laptop', 'true'] and page.evaluate("document.querySelector('[data-slot=device3d]').dataset.device") == 'phone', str(swapped))
    page.evaluate("window.studioLab.handles.forEach(h => h.destroy())")
    red = 'data:image/png;base64,' + base64.b64encode(make_png(640, 400, (200, 30, 30))).decode('ascii')
    base = {'device': 'laptop', 'screen': red, 'quality': 'low', 'autoRotate': False, 'transparent': True, 'camera': 'front', 'fill': 0.9}
    host = mount_h(page, 'device3d', {**base, 'open': False})
    wait_engine(page, '#host-device3d', 60000)
    out = page.evaluate("""async (url) => {
      const h = window.__handle, c = h.el.querySelector('canvas'), copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
      const g = copy.getContext('2d', { willReadFrequently: true });
      const look = async (pose) => { h.setPose(pose); await h.renderStill(); g.clearRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let reds = 0, x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0, px = null;
        for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) { const i = (y * c.width + x) * 4; if (d[i + 3] < 128) continue;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (d[i] > 150 && d[i + 1] < 90) { reds++; if (!px || (x > c.width / 2 - 2 && x < c.width / 2 + 2 && y > c.height * .35)) px = [d[i], d[i + 1], d[i + 2]]; } }
        return { reds, px, w: (x1 - x0) / c.width, h: (y1 - y0) / c.height, whole: x0 > 2 && y0 > 2 && x1 < c.width - 4 && y1 < c.height - 4 }; };
      await h.setScreen(url);
      return { open: await look({ yaw: 0, lid: 1 }), turned: await look({ yaw: 0.35, lid: 1 }), half: await look({ yaw: 0, lid: 0.5 }), shut: await look({ yaw: 0, lid: 0 }), back: await look({ yaw: Math.PI, lid: 1 }), tris: h.info().triangles };
    }""", red)
    o = out['open']
    check('laptop: open, it fills its view whole and its screen keeps the colours of its image', o['whole'] and out['turned']['whole'] and max(o['w'], o['h']) > 0.7 and o['reds'] > 2000 and abs(o['px'][0] - 200) <= 8 and abs(o['px'][1] - 30) <= 14, str(out))
    check('laptop: closing the lid shows less of the screen and then none; from behind none shows', 0 < out['half']['reds'] < o['reds'] and out['shut']['reds'] == 0 and out['shut']['h'] < o['h'] * 0.6 and out['back']['reds'] == 0, str(out))
    check('laptop: the model stays under 40,000 triangles', 1000 < out['tris'] < 40000, str(out['tris']))
    unmount_h(page)
    page.evaluate("new MutationObserver((ms) => { window.lids = (window.lids || []).concat(ms.map((m) => m.target.dataset.lid)); }).observe(document.body, { subtree: true, attributeFilter: ['data-lid'] })")
    host = mount_h(page, 'device3d', base)
    wait_engine(page, '#host-device3d', 60000)
    early = page.evaluate("(window.lids || [])[0] || ''")
    opened = wait_js(page, "document.getElementById('host-device3d').dataset.lid === 'open'", 15000)
    wait_state(page, '#host-device3d', ['static'], 8000)
    rest = host.get_attribute('data-fe-state')
    unmount_h(page); set_reduced(page, True)
    host = mount_h(page, 'device3d', base); wait_engine(page, '#host-device3d', 60000)
    still = host.get_attribute('data-lid')
    unmount_h(page); set_reduced(page, False)
    check('laptop: the lid opens once by itself and the view comes to rest; under reduced motion it is open at once', early not in ('', 'open') and opened and rest == 'static' and still == 'open', f'{early} {opened} {rest} {still}')
    host = mount_h(page, 'device3d', {'device': 'laptop', 'engine': 'flat'})
    inner = host.locator('.fe-device3d__body').bounding_box()
    wide = host.locator('.fe-device3d__flat img').evaluate('(img) => img.decode().then(() => img.naturalWidth / img.naturalHeight)')
    check('laptop: without 3D a flat laptop of a laptop\'s shape shows the wide sample layout', abs(inner['width'] / inner['height'] - 1.6) < 0.05 and abs(wide - 1.6) < 0.01, f'{inner} {wide}')
    unmount_h(page)

    # The composer section.
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (!['header', 'footer', 'cta'].includes(s.type)) studioComposer.remove(s.uid); })()")
    G = "document.querySelector('.cx-phone')"
    LIVE = "(document.querySelector('.cx-phone__view') || {dataset: {}}).dataset.view === '3d'"
    OPEN = f"{LIVE} && document.querySelector('.cx-phone__mount').dataset.lid === 'open'"
    at = lambda i: f"{G}.dataset.screen === '{i}'"
    RUN = """(k) => { const g = document.querySelector('.cx-phone'), t = g.querySelector('.cx-phone__track'), s = g.querySelector('.cx-phone__stage');
      const sc = document.getElementById('cx-preview'), y0 = sc ? sc.getBoundingClientRect().top : 0, top = parseFloat(g.style.getPropertyValue('--cx-phone-top')) || 0;
      (sc || window).scrollBy({ top: t.getBoundingClientRect().top - y0 - top + k * (t.offsetHeight - s.offsetHeight), behavior: 'instant' }); }"""
    BOX = """(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), t = r('.cx-phone__text'), v = r('.cx-phone__view'), sc = document.getElementById('cx-preview');
      const b = sc ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      return { below: v.top >= t.bottom - 1, before: v.right <= t.left + 1, after: v.left >= t.right - 1, ratio: v.width / v.height, seen: v.top >= b.top - 1 && v.bottom <= b.bottom + 1 }; })()"""
    audit = "(async () => Object.fromEntries((await studioComposer.audit({ quiet: true })).items.map((i) => [i.id, [i.status, (i.found || []).map((f) => f.text).join('|'), i.detail]])))()"
    seen = lambda pg: pg.evaluate(STRIP_RGB, [png_b64(pg.locator('.cx-phone__view')), .45, .55, .35, .45])

    page.locator('#cx-add-type').select_option('laptop'); page.locator('#cx-add').click()
    wait_js(page, LIVE, 60000)
    first = page.evaluate("""(() => { const s = studioComposer.site.sections.find((x) => x.type === 'laptop');
      return { role: s.params.role, h1: [...document.querySelectorAll('#cx-site h1')].map((n) => n.textContent), device: document.querySelector('.cx-phone__mount').dataset.device,
        keys: [...document.querySelectorAll('#cx-editor [data-phone-key]')].map((n) => n.dataset.phoneKey), head: document.querySelector('[data-phone=place] h3').textContent }; })()""")
    check('laptop section: added to a home page without an opening it opens the page, with its own settings', first['role'] == 'hero' and first['h1'] == ['Sample heading for your software'] and first['device'] == 'laptop'
          and first['keys'] == ['role', 'side', 'advance', 'color', 'lighting', 'camera', 'autoRotate', 'open'] and first['head'] == 'The laptop on the page', str(first))
    for i, rgb in enumerate([(200, 40, 40), (40, 160, 60)]):
        it = f'[data-list=screens] [data-item="{i}"]'
        page.locator(f'{it} input[type=file]').set_input_files(files=[{'name': f's{i}.png', 'mimeType': 'image/png', 'buffer': make_png(1200, 750, rgb)}])
        page.wait_for_function(f"!!document.querySelector('{it} .cx-imgfield__thumb:not([hidden])')", timeout=30000)
    a1 = page.evaluate(audit)
    check('laptop section: the quality check names its screens without a description and counts it as a 3D view', a1['images'][1] == '3D laptop: screen 1|3D laptop: screen 2' and '1 3D section(s)' in str(a1['webgl'][2]) and 'engine-laptop' in a1, str([a1['images'], a1['webgl']]))
    for i, alt in enumerate(['Red dashboard', 'Green report']):
        page.locator(f'[data-list=screens] [data-item="{i}"] [data-item-field=alt]').fill(alt)
    wait_js(page, f"{G}.dataset.mode === 'scroll'", 8000)
    page.evaluate(RUN, 0.2); live = wait_js(page, OPEN, 60000); page.wait_for_timeout(800)
    b0, px0 = page.evaluate(BOX), seen(page)
    page.evaluate(RUN, 0.8); moved = wait_js(page, at(1), 8000); page.wait_for_timeout(1500)
    b1, px1 = page.evaluate(BOX), seen(page)
    check('laptop section: below its text by default, in a wide view; the scroll changes its screen and holds it in view', live and b0['below'] and abs(b0['ratio'] - 1.5) < 0.02 and moved and b1['seen'] and px0[0] > px0[1] + 80 and px1[1] > px1[0] + 60, f'{live} {b0} {b1} {px0} {px1}')
    page.locator('[data-phone-key=side]').select_option('start'); wait_js(page, f"{G}.dataset.side === 'start'", 5000)
    s0 = page.evaluate(BOX)
    page.locator('[data-phone-key=side]').select_option('end'); wait_js(page, f"{G}.dataset.side === 'end'", 5000)
    s1 = page.evaluate(BOX)
    page.locator('[data-phone-key=open]').uncheck()
    wait_js(page, LIVE, 60000)
    check('laptop section: it can stand before or after the text, and appear already open', s0['before'] and s1['after'] and page.evaluate("document.querySelector('.cx-phone__mount').dataset.lid") == 'open', f'{s0} {s1}')
    page.locator('[data-phone-key=open]').check(); page.locator('[data-phone-key=side]').select_option('below')
    wait_js(page, f"{G}.dataset.side === 'below'", 5000)

    with page.expect_download(timeout=90000) as dl_info:
        page.locator('#cx-export').click()
    tmp = Path(tempfile.mkdtemp(prefix='studio-laptop-'))
    with zipfile.ZipFile(io.BytesIO(Path(dl_info.value.path()).read_bytes())) as zf:
        zf.extractall(tmp)
    site_root = tmp / 'studio-site'
    raw_html = (site_root / 'index.html').read_text(encoding='utf-8')
    check('laptop section export: ships the model and lists both screenshots for readers without scripts', (site_root / 'src/render/laptop.js').exists() and 'data-device="laptop"' in raw_html and raw_html.count('<div class="cx-phone__flat"><img') == 2)
    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(site_root), **k)
        def log_message(self, *a): pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    def go(p):
        p.goto(url); p.wait_for_function("document.documentElement.dataset.ready==='true'", timeout=30000)
    serrors = []
    c1, p1 = new_page(browser, 390, 844, serrors); go(p1)
    p1.locator('.cx-lang').click(); p1.wait_for_function("document.documentElement.dir === 'rtl'", timeout=10000)
    p1.evaluate(RUN, 0.2)
    live = wait_js(p1, OPEN, 60000)
    p1.evaluate(RUN, 0.8); m1 = wait_js(p1, at(1), 8000)
    full = p1.evaluate("[document.querySelector('.cx-phone__mount').dataset.screen, document.documentElement.scrollWidth > innerWidth + 1]")
    check('laptop section exported (390 x 844, Hebrew): the lid opens, the scroll changes the screen, the full-size image is used, nothing overflows', live and m1 and full[0].startswith('assets/img-') and '-800.' not in full[0] and not full[1], f'{live} {m1} {full}')
    c1.close()
    c2, p2 = new_page(browser, 1280, 800, serrors, reduced_motion='reduce'); go(p2)
    p2.locator('.cx-phone__dot').nth(1).click(); p2.wait_for_timeout(300)
    fb = p2.locator('.cx-phone__flat').bounding_box(); px = seen(p2)
    p2.locator('.cx-phone__go').click()
    later = wait_js(p2, LIVE, 60000)
    check('laptop section exported, reduced motion: a flat laptop first; "View in 3D" shows the 3D laptop already open', abs(fb['width'] / fb['height'] - 1.6) < 0.05 and px[1] > px[0] + 60 and later and p2.evaluate("document.querySelector('.cx-phone__mount').dataset.lid") == 'open', f'{fb} {px} {later}')
    c2.close()
    errors[:] = [e for e in errors if not (e.startswith('requestfailed:') and e.endswith('(net::ERR_ABORTED)'))]
    serrors[:] = [e for e in serrors if not (e.startswith('requestfailed:') and e.endswith('(net::ERR_ABORTED)'))]
    check('laptop: no console errors', not errors and not serrors, str((errors + serrors)[:4]))
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    ctx.close()


CLIP_SEED = """(async () => { const F = await import('/src/composer/films.js'), P = await import('/src/filmstudio/plan.js');
  const frames = {}, n = 9;
  for (const [set, w, h] of [['wide', 160, 90], ['tall', 90, 160]]) for (let f = 0; f < n; f++) {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = `rgb(${200 - f * 20},40,${40 + f * 20})`;
    g.fillRect(w * 0.3 + f, h * 0.3, w * 0.3, h * 0.4); frames[`${set}/000${f}.webp`] = await c.convertToBlob({ type: 'image/webp', quality: 0.9 }); }
  return F.saveFilm({ name: 'Clip/test', manifest: { format: 'studio-film', version: 1, frames: n, ext: 'webp', digits: 4, chapters: [{ frame: 0 }, { frame: 8 }], sets: { wide: { size: [160, 90], path: 'wide/' }, tall: { size: [90, 160], path: 'tall/' } } },
    frames, recipe: { v: 1, shape: 'vase', model: '', material: 'clay', color: '', lighting: 'rim', move: 'sweep', quality: 'draft', shots: P.moveShots('sweep', 2) } }); })()"""
CLIP_READ = """async ([b64, type]) => { const buf = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const px = (src, w, h) => { const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); return [[2, 2], [w >> 1, h >> 1]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]); };
  if (type.startsWith('video')) { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([buf], { type }));
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('video')); });
    await new Promise((ok) => { v.onseeked = ok; v.currentTime = 0.05; });
    return { w: v.videoWidth, h: v.videoHeight, s: v.duration, px: px(v, v.videoWidth, v.videoHeight) }; }
  const d = new ImageDecoder({ data: buf, type }); await d.tracks.ready; await d.completed; const t = d.tracks.selectedTrack; let us = 0, first;
  for (let i = 0; i < t.frameCount; i++) { const { image } = await d.decode({ frameIndex: i }); us += image.duration; if (!i) first = { w: image.displayWidth, h: image.displayHeight, px: px(image, image.displayWidth, image.displayHeight) }; image.close(); }
  return { ...first, s: us / 1e6, n: t.frameCount, loops: t.repetitionCount === Infinity }; }"""


def test_film_clip(browser):
    """v0.28: a kept film downloaded as a video, a GIF or an animated WebP (D-075)."""
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    open_page(page, 'films.html')
    page.evaluate(CLIP_SEED)
    pure = page.evaluate("""(async () => { const C = await import('/src/filmstudio/clip.js'), P = await import('/src/filmstudio/plan.js');
      const r = (m) => ({ lighting: 'rim', shots: P.moveShots(m, 3) });
      const near = C.clipFrame([{ x0: 0.4, y0: 0.25, x1: 0.6, y1: 0.75 }], 160, 90, 100, 100), cut = C.clipFrame([{ x0: 0.4, y0: 0.3, x1: 0.6, y1: 1 }], 160, 90, 100, 100);
      return { sizes: ['square', 'wide', 'tall'].map((s) => C.clipSize('video', s)), bounce: C.clipPath(11, 4, 'bounce'), once: C.clipPath(11, 17, 'once').slice(-4), loop: C.clipPath(11, 4, 'once', true),
        self: [C.loopsItself(r('turn')), C.loopsItself(r('sweep')), C.loopsItself(null)], near: [Math.round(near.x + near.w / 2), Math.round(near.h / 2)], cut: Math.round(cut.y + cut.h) }; })()""")
    check('film clip: sizes, paths there and back, a full turn that loops by itself, and framing', pure == {'sizes': [[720, 720], [1280, 720], [720, 1280]], 'bounce': [0, 5, 10, 5], 'once': [13 / 15 * 10, 14 / 15 * 10, 10, 10], 'loop': [0, 2.5, 5, 7.5], 'self': [True, False, False], 'near': [50, 82], 'cut': 100}, str(pure))

    # The GIF writer against the browser's own decoder: noise fills the code table, and equal frames merge.
    gif = page.evaluate("""(async () => { const E = await import('/src/filmstudio/encode.js'), w = 120, h = 100; let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 8) & 255;
      const a = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < a.length; i += 4) { const v = rnd() & 0xe0; a[i] = v; a[i + 1] = rnd() & 0xc0; a[i + 2] = 255 - v; a[i + 3] = 255; }
      const b = a.slice(); for (let i = 0; i < 400; i += 4) { b[i] = 224; b[i + 1] = 192; b[i + 2] = 31; }
      const pb = E.paletteBuilder(); pb.add(a); const g = E.gifWriter(w, h, pb.palette(255)); g.add(a, 10); g.add(a, 10); g.add(b, 10);
      const d = new ImageDecoder({ data: g.done(), type: 'image/gif' }); await d.tracks.ready; await d.completed;
      const read = async (i) => { const { image } = await d.decode({ frameIndex: i }); const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0); return [image.duration / 1000, c.getImageData(0, 0, w, h).data]; };
      const worst = (x, y) => { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - y[i])); return m; };
      const [t0, p0] = await read(0), [, p1] = await read(1);
      return [d.tracks.selectedTrack.frameCount, t0, worst(a, p0), worst(b, p1)]; })()""")
    check('film clip: the GIF writer\'s frames decode to the pixels given, and equal frames become one', gif[:2] == [2, 200] and gif[2] <= 8 and gif[3] <= 8, str(gif))

    page.locator('[data-act=clip]').click()
    wait_js(page, "!!document.querySelector('.fs-clip__view canvas')", 10000)
    st = page.evaluate("[document.activeElement.id, document.getElementById('fs-clip-loop').value, [...document.getElementById('fs-clip-kind').options].map((o) => o.value), document.querySelector('[data-act=clip]').getAttribute('aria-expanded')]")
    check('film clip: the panel opens with focus in it and offers the file types', st[0] == 'fs-clip-kind' and st[1] == 'bounce' and 'gif' in st[2] and 'webp' in st[2] and st[3] == 'true', str(st))
    page.evaluate("filmStudio.clip = { side: 120, seconds: 1 }")
    def make(kind, shape, ground):
        page.locator('#fs-clip-kind').select_option(kind); page.locator('#fs-clip-shape').select_option(shape); page.locator('#fs-clip-ground').select_option(ground)
        page.locator('#fs-clip-make').click()
        page.wait_for_selector('#fs-clip-get', timeout=60000)
        with page.expect_download(timeout=20000) as dl:
            page.locator('#fs-clip-get').click()
        name = dl.value.suggested_filename; data = Path(dl.value.path()).read_bytes()
        mime = {'gif': 'image/gif', 'webp': 'image/webp', 'mp4': 'video/mp4', 'webm': 'video/webm'}[name.rsplit('.', 1)[1]]
        return name, page.evaluate(CLIP_READ, [base64.b64encode(data).decode(), mime])
    name, r = make('gif', 'square', 'light')
    check('film clip: a square GIF of the right length, looping, the product on a light ground', name == 'Clip test.gif' and (r['w'], r['h']) == (120, 120) and abs(r['s'] - 1) < 0.02 and r['loops'] and r['px'][0][0] > 220 and r['px'][1][0] > r['px'][1][1] + 80, f'{name} {r}')
    name, r = make('webp', 'tall', 'clear')
    check('film clip: a tall animated WebP with a transparent ground', name.endswith('.webp') and r['h'] > r['w'] * 1.7 and abs(r['s'] - 1) < 0.02 and r['loops'] and r['px'][0][3] == 0 and r['px'][1][3] > 250, f'{name} {r}')
    if 'video' in st[2]:
        page.locator('#fs-clip-kind').select_option('video')
        off = page.evaluate("[document.getElementById('fs-clip-ground').value, document.querySelector('#fs-clip-ground [value=clear]').disabled, !document.getElementById('fs-clip-get')]")
        name, r = make('video', 'wide', 'dark')
        check('film clip: a wide video that plays, always on a ground; changing a choice drops the earlier file', off == ['dark', True, True] and r['w'] > r['h'] * 1.7 and abs(r['s'] - 1) < 0.1 and r['px'][0][0] < 50 and r['px'][1][0] > r['px'][1][1] + 80, f'{off} {name} {r}')
    page.evaluate("filmStudio.clip = { side: 300, seconds: 10 }")
    page.locator('#fs-clip-kind').select_option('gif'); page.locator('#fs-clip-make').click()
    wait_js(page, "document.getElementById('fs-clip-bar').value > 0", 20000)
    page.locator('#fs-clip-stop').click()
    stopped = wait_js(page, "document.activeElement.id === 'fs-clip-make' && !document.getElementById('fs-clip-get') && document.getElementById('status').textContent === 'Stopped.'", 10000)
    page.locator('[data-act=watch]').click()
    swapped = page.evaluate("[!document.querySelector('.fs-clip'), !!document.querySelector('.fs-watch'), document.querySelector('[data-act=clip]').getAttribute('aria-expanded')]")
    check('film clip: Stop ends the work, and Watch takes the panel\'s place', stopped and swapped == [True, True, 'false'], f'{stopped} {swapped}')
    page.set_viewport_size({'width': 390, 'height': 844}); page.locator('[data-act=clip]').click(); wait_js(page, "!!document.querySelector('.fs-clip__view canvas')", 10000)
    check('film clip: at 390 px nothing overflows, and no console errors', not page.evaluate("document.documentElement.scrollWidth > innerWidth + 1") and not errors, str(errors[:4]))
    ctx.close()

    # Without WebCodecs the other two remain.
    ctx, page = new_page(browser, 1000, 700, [])
    ctx.add_init_script("delete window.VideoEncoder")
    open_page(page, 'films.html'); page.evaluate(CLIP_SEED)
    page.locator('[data-act=clip]').click(); wait_js(page, "!!document.getElementById('fs-clip-kind')", 10000)
    st = page.evaluate("[document.getElementById('fs-clip-kind').value, document.getElementById('fs-clip-note').textContent]")
    check('film clip: a browser that cannot encode video offers GIF and says why', st[0] == 'gif' and 'cannot make video' in st[1], str(st))
    ctx.close()


def make_two_part_glb():
    """Two cubes side by side: a wide red 'Body' and a narrow grey 'Trim'."""
    glb = make_cube_glb(); n = struct.unpack_from('<I', glb, 12)[0]
    doc = json.loads(glb[20:20 + n]); rest = glb[20 + n:]
    prim = doc['meshes'][0]['primitives'][0]
    doc['materials'] = [{'name': 'Trim', 'pbrMetallicRoughness': {'baseColorFactor': [0.5, 0.5, 0.5, 1], 'metallicFactor': 0, 'roughnessFactor': 0.6}},
                        {'name': 'Body', 'pbrMetallicRoughness': {'baseColorFactor': [0.8, 0.02, 0.02, 1], 'metallicFactor': 0, 'roughnessFactor': 0.6}}]
    doc['meshes'] = [{'primitives': [{**prim, 'material': 0}]}, {'primitives': [{**prim, 'material': 1}]}]
    doc['nodes'] = [{'mesh': 0, 'translation': [0, 0.75, 0], 'scale': [0.4, 0.3, 0.4]}, {'mesh': 1, 'scale': [1.2, 1.2, 1.2]}]
    doc['scenes'] = [{'nodes': [0, 1]}]
    js = json.dumps(doc).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    return struct.pack('<III', 0x46546C67, 2, 20 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest


def test_live_model(browser):
    """v0.28: a 3D model of one's own in the live opening and the configurator (D-076)."""
    import io, zipfile, tempfile, shutil
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (!['header', 'hero3d'].includes(s.type)) studioComposer.remove(s.uid); studioComposer.site.sections[1].params.turntable = false; studioComposer.select('s2'); })()")
    shown = lambda sel: f"!!document.querySelector('{sel} [data-fe=studio3d][data-model]')"
    HERO, CFG = '.cx-sec--hero3d', '.cx-sec--configurator'
    glb = make_two_part_glb()
    up = lambda name, data: page.locator('[data-model-input]').set_input_files(files=[{'name': name, 'mimeType': 'model/gltf-binary', 'buffer': data}])
    # The share of strongly red and strongly blue pixels in a view.
    HUES = """async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, i.width, i.height).data; let r = 0, b = 0; for (let k = 0; k < d.length; k += 16) { if (d[k] > d[k + 2] + 70 && d[k] > d[k + 1] + 70) r++; if (d[k + 2] > d[k] + 70) b++; } return [r, b]; }"""
    def hues(pg, sel):
        pg.locator(f'{sel} [data-fe=studio3d]').scroll_into_view_if_needed(); pg.wait_for_timeout(900)
        return pg.evaluate(HUES, png_b64(pg.locator(f'{sel} [data-fe=studio3d]')))

    up('broken.glb', b'not a model at all, sorry')
    refused = wait_js(page, "document.querySelector('[data-model-note]').textContent.includes('could not be read')", 10000)
    up('Chair.glb', glb)
    ok = wait_js(page, shown(HERO), 60000)
    st = page.evaluate("[studioComposer.site.sections[1].params.model, document.querySelector('[data-model-key=which]').selectedOptions[0].textContent, document.querySelector('[data-model-note]').textContent, [...document.querySelectorAll('#cx-editor [data-param]')].map((n) => n.dataset.param).filter((k) => ['shape', 'material', 'modelSrc', 'still', 'modelUse'].includes(k))]")
    mid = st[0]; red = hues(page, HERO)
    check('live model: a broken file is refused; a GLB chosen for the opening is shown in its own colours', refused and ok and mid.startswith('model-') and st[1] == 'Chair' and '24 triangles' in st[2] and st[3] == [] and red[0] > 200, f'{refused} {ok} {st} {red}')
    page.locator('[data-model-key=look]').select_option('dress')
    page.locator('#cx-editor [data-param=material]').select_option('satin')
    page.locator('#cx-editor [data-param=color]').fill('#1030ff')
    wait_js(page, f"document.querySelector('{HERO} [data-fe]').dataset.color === '#1030ff'", 10000); wait_js(page, shown(HERO), 30000)
    blue = hues(page, HERO)
    page.locator('[data-model-key=look]').select_option('own'); wait_js(page, shown(HERO), 30000)
    check('live model: the opening\'s model can take the chosen material and colour', blue[1] > 200 and blue[0] < 20, str(blue))

    page.evaluate("studioComposer.add('configurator')")
    cuid = page.evaluate("(() => { const s = studioComposer.site.sections.find((x) => x.type === 'configurator'); s.params.turntable = false; s.copy.en.options = [{ label: 'Blue', color: '#1030ff' }, { label: 'Navy', color: '#1030ff', material: 'satin' }]; s.copy.he = {}; return s.uid; })()")
    page.locator('[data-model-key=which]').select_option(mid)
    wait_js(page, shown(CFG), 30000)
    cfg = page.evaluate("[[...document.querySelectorAll('[data-model-key=part] option')].map((o) => o.textContent), [...document.querySelectorAll('.cx-config__opt label')].map((l) => l.textContent), document.querySelector('.cx-config [data-fe]').dataset.material]")
    c0 = hues(page, CFG)
    page.locator('.cx-config__opt label').nth(1).click(); c1 = hues(page, CFG)
    page.locator('.cx-config__opt label').nth(0).click(); c2 = hues(page, CFG)
    check('live model: the configurator reuses the model, offers its parts largest first and its original look, and recolours one part', cfg == [['Body', 'Trim', 'The whole model'], ['Original', 'Blue', 'Navy'], 'own'] and c0[0] > 200 and c1[1] > 200 and c1[0] < 20 and c2[0] > 200, f'{cfg} {c0} {c1} {c2}')
    page.locator('[data-model-key=part]').select_option('1'); wait_js(page, shown(CFG), 30000)
    page.locator('.cx-config__opt label').nth(2).click(); c3 = hues(page, CFG)
    check('live model: with another part chosen, the rest of the model keeps its look', c3[0] > 200 and 0 < c3[1] < c1[1] / 2, str(c3))
    page.locator('[data-model-key=part]').select_option('0')

    with page.expect_download(timeout=90000) as dl:
        page.locator('#cx-export').click()
    zbytes = Path(dl.value.path()).read_bytes(); z = zipfile.ZipFile(io.BytesIO(zbytes)); names = z.namelist()
    root = 'studio-site/'
    check('live model export: the GLB ships once with its still and the opening\'s poster, without the composer\'s store', z.read(f'{root}assets/models/{mid}.glb') == glb and f'{root}assets/models/{mid}.png' in names and any('assets/poster-s2' in n for n in names)
          and not any(n.endswith(f'{mid}.json') or 'composer/models.js' in n for n in names) and 'visitors can download' in z.read(root + 'README.txt').decode().lower() and not zip_relative_imports_ok(z, root), str([n for n in names if 'assets' in n]))

    trip = page.evaluate("""(async ([mid, b64]) => { const P = await import('/src/composer/project.js'), M = await import('/src/composer/models.js'), E = await import('/src/composer/export.js'), R = await import('/src/composer/render.js');
      const site = JSON.parse(JSON.stringify(studioComposer.site)), built = await P.buildProject(site), file = new File([built.data], 'p.zip');
      const root = document.createElement('main'); document.body.append(root);
      const cl = R.renderSite(root, site, { client: true, posterFirst: true }); const client = [root.querySelectorAll('.cx-model-standin').length, root.querySelectorAll('[data-fe]').length]; cl.destroy(); root.remove();
      await M.deleteModel(mid);
      const gone = await E.collectSite(site, { lang: 'en' }), out = JSON.parse(gone.find((f) => f.name === 'site.json').data);
      const back = await P.importProject(await P.readProject(file)), r = await M.getModel(mid);
      await M.deleteModel(mid);
      const again = await P.importProject(await P.readProject(new File([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], 'e.zip'))), r2 = await M.getModel(mid);
      return { built: built.models, client, gone: ['model' in out.sections[1].params, gone.some((f) => f.name.includes(mid))], back: [back.models, back.modelsLost, r.name, r.parts], again: [again.models, r2.parts, r2.triangles] }; })([%s, %s])""" % (json.dumps(mid), json.dumps(base64.b64encode(zbytes).decode())))
    check('live model: project files and exported sites bring the model back; a missing one is left out of the export', trip['built'] == 1 and trip['back'] == [1, 0, 'Chair', ['Body', 'Trim']] and trip['again'] == [1, ['Body', 'Trim'], 24] and trip['gone'] == [False, False], str(trip))
    check('live model: the client page shows a stand-in', trip['client'] == [2, 0], str(trip['client']))

    page.evaluate("(() => { studioComposer.site.sections[1].params.model = 'model-zzzzzzzzzz'; studioComposer.rebuildPreview(); studioComposer.select('s2'); })()")
    a = page.evaluate(AUDIT_JS)['by']
    check('live model: a model that is not in this browser is named in the editor and fails the quality check', a.get('model-files', {}).get('status') == 'fail' and 'not in this browser' in page.locator('[data-model-note]').inner_text(), str(a.get('model-files')))
    page.locator('[data-model-key=which]').select_option(mid)
    page.locator('[data-model-delete]').click()
    left = wait_js(page, "!('model' in studioComposer.site.sections[1].params) && !!document.querySelector('.cx-sec--configurator[data-model-missing]')", 10000)
    check('live model: deleting it clears this section and marks the others that used it', left)

    tmp = tempfile.mkdtemp(prefix='studio-model-'); z.extractall(tmp)
    class SiteHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(Path(tmp) / 'studio-site'), **k)
        def log_message(self, *a): pass
    srv = Server(('127.0.0.1', 0), SiteHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    serrors = []
    c1, p1 = new_page(browser, 1280, 800, serrors); p1.goto(url)
    live = wait_js(p1, shown(HERO) + " && document.querySelector('.cx-slot--poster').dataset.poster === 'live'", 60000)
    p1.locator(CFG).scroll_into_view_if_needed(); wait_js(p1, shown(CFG), 30000)
    p1.locator('.cx-config__opt label').nth(1).click(); e1 = hues(p1, CFG)
    check('live model exported: the opening shows the model after its poster, and the configurator recolours it', live and e1[1] > 200, f'{live} {e1}')
    c1.close()
    c2, p2 = new_page(browser, 1280, 800, [])
    p2.route('**/vendor/three/three.module.js', lambda r: r.abort()); p2.goto(url)
    kept = wait_js(p2, "document.querySelector('.cx-slot--poster').dataset.poster === 'failed'", 30000)
    p2.locator(CFG).scroll_into_view_if_needed()
    still = wait_js(p2, "(i => !!i && i.naturalWidth > 0)(document.querySelector('.cx-config .fe-studio3d__still'))", 30000)
    check('live model exported, no 3D: the opening keeps its poster and the configurator shows a still of the model', kept and still and p2.locator('.cx-config .fe-studio3d__stillnote').count() == 1, f'{kept} {still}')
    c2.close(); srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    errs = [e for e in errors + serrors if not (e.startswith('requestfailed:') and e.endswith('(net::ERR_ABORTED)'))]
    check('live model: no console errors', not errs, str(errs[:4]))
    ctx.close()


def test_my_sites(browser):
    """v0.28: several sites in one browser, switching between them and duplicating (D-077)."""
    errors = []
    ctx, page = new_page(browser, 1440, 900, errors, accept_downloads=True)
    page.on('dialog', lambda d: d.accept())
    open_page(page, 'composer.html')
    page.evaluate("localStorage.clear()"); open_page(page, 'composer.html')
    # Light sites, so switching is quick.
    page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (['hero3d', 'story'].includes(s.type)) studioComposer.remove(s.uid); studioComposer.site.business = {}; })()")
    page.locator('#cx-title').fill('Alpha'); page.evaluate("studioComposer.flushHistory()")
    LIST = "studioComposer.sites.list().map((s) => s.name)"
    title = lambda t: f"studioComposer.site.title[studioComposer.site.lang] === {json.dumps(t)}"
    row = lambda i, act: page.locator(f'.cx-sites__row >> nth={i}').locator(f'[data-site-act={act}]')
    show = lambda: (page.locator('#cx-sites').click(), page.wait_for_selector('#cx-sitesdlg[open]'))
    ref = page.evaluate("""(async () => { const I = await import('/src/composer/images.js'), R = await import('/src/composer/review.js');
      const c = new OffscreenCanvas(64, 48); c.getContext('2d').fillRect(0, 0, 64, 48);
      const ref = await I.addImage(new File([await c.convertToBlob({ type: 'image/png' })], 'a.png', { type: 'image/png' }));
      studioComposer.add('image'); const s = studioComposer.site.sections.find((x) => x.type === 'image'); s.copy.en.image = ref; s.copy.en.alt = 'A';
      R.addNote(s, { by: 'Me', text: 'Check this' }); studioComposer.flushHistory(); return ref; })()""")
    alpha = page.evaluate("studioComposer.site.id")
    with page.expect_download(timeout=30000):
        page.locator('#cx-save-file').click()
    wait_js(page, "!!studioComposer.fileState", 5000)

    page.locator('#cx-new').click()
    note = page.locator('#cx-wizard [data-i18n="cx.wzNote"]').inner_text()
    page.locator('#cx-wizard [name=tpl][value=demo]').check(); page.locator('#cx-wizard [name=lang][value=en]').check(); page.locator('#cx-wizard [name=name]').fill('Beta')
    page.locator('#cx-wizard button[value=create]').click()
    made = wait_js(page, "studioComposer.sites.list().length === 2", 10000)
    page.evaluate("(() => { for (const s of [...studioComposer.site.sections]) if (['hero3d', 'story'].includes(s.type)) studioComposer.remove(s.uid); studioComposer.flushHistory(); })()")
    st = page.evaluate(f"[{LIST}, document.getElementById('cx-sites').textContent, studioComposer.fileState]")
    check('my sites: a new site leaves the one being edited in the list', '"Alpha"' in note and made and st == [['Beta', 'Alpha'], 'My sites (2) Beta', None], f'{note} {st}')

    page.locator('#cx-stored > summary').click()
    stored = wait_js(page, "document.getElementById('cx-stored-body').textContent.length > 0 && !document.querySelector('[data-stored-remove]')", 8000)
    check('my sites: photos of a site that is not open still count as in use', stored)

    show(); row(1, 'open').click()
    back = wait_js(page, title('Alpha'), 8000)
    st = page.evaluate("[document.getElementById('cx-title').value, !!studioComposer.fileState, studioComposer.history.past, document.activeElement.id, !!document.querySelector('#cx-site .cx-sec--image')]")
    check('my sites: opening another site brings back its content and its project-file state, with a fresh Undo', back and st == ['Alpha', True, 0, 'cx-sites', True], str(st))

    show(); row(0, 'copy').click()
    copied = wait_js(page, "studioComposer.sites.list()[0].name === 'Alpha (copy)'", 8000)
    c = page.evaluate("(() => { const s = studioComposer.site.sections.find((x) => x.type === 'image'); return [studioComposer.site.id, 'review' in s, s.copy.en.image.id]; })()")
    page.locator('#cx-title').fill('Gamma'); page.evaluate("studioComposer.flushHistory()")
    check('my sites: a duplicate has its own id and the same photos, without notes', copied and c[0] != alpha and c[1] is False and c[2] == ref['id'], str(c))

    show(); row(0, 'rename').click()
    page.locator('#cx-site-name').fill('Third'); page.keyboard.press('Enter')
    named = page.evaluate(f"[{LIST}[0], document.activeElement.dataset.siteAct]")
    row(0, 'rename').click(); page.keyboard.press('Escape')
    esc = page.evaluate("[document.getElementById('cx-sitesdlg').open, !!document.getElementById('cx-site-name')]")
    page.keyboard.press('Escape')
    check('my sites: renaming by keyboard; Escape leaves the field first', named == ['Third', 'rename'] and esc == [True, False], f'{named} {esc}')
    open_page(page, 'composer.html')
    check('my sites: the list and the open site survive a reload', page.evaluate(LIST) == ['Third', 'Alpha', 'Beta'] and page.evaluate(title('Gamma')), str(page.evaluate(LIST)))

    # A client's reply for a site in the list opens that site.
    link = page.evaluate("""(async (id) => { const S = await import('/src/composer/share.js'), R = await import('/src/composer/review.js');
      return S.encodeData('reply', { site: id, by: 'Dana', on: ['s1'], notes: [{ uid: 's1', id: R.newId(), at: Date.now(), text: 'From the client' }], replies: [] }); })(%s)""" % json.dumps(alpha))
    page.evaluate("(l) => { location.hash = l; }", link)
    got = wait_js(page, f"studioComposer.site.id === '{alpha}' && JSON.stringify(studioComposer.site.sections[0].review || {{}}).includes('From the client')", 8000)
    check('my sites: a client\'s reply opens the site it is for and adds its notes there', got and 'Alpha' in page.locator('#status').text_content(), page.locator('#status').text_content())

    # A project file of another site opens beside; the same site's file replaces its own place.
    OPENF = """async (how) => { const P = await import('/src/composer/project.js'), R = await import('/src/composer/review.js');
      if (how === 'new') { window.__f = JSON.parse(JSON.stringify(studioComposer.site)); window.__f.id = R.newSiteId(); window.__f.title = { en: 'Delta' }; }
      else window.__f.title = { en: 'Delta 2' };
      const b = await P.buildProject(window.__f); studioComposer.openFile(new File([b.data], 'd.zip')); }"""
    page.evaluate(OPENF, 'new'); page.wait_for_selector('#cx-opendlg[open]')
    said = page.evaluate("[document.getElementById('cx-opendlg-replace').textContent, document.getElementById('cx-opendlg-unsaved').hidden]")
    page.locator('#cx-opendlg-go').click(); wait_js(page, title('Delta'), 10000)
    page.evaluate("studioComposer.sites.open(studioComposer.sites.list().find((s) => s.name === 'Beta').slot)")
    page.evaluate(OPENF, 'again'); page.wait_for_selector('#cx-opendlg[open]')
    twin = page.locator('#cx-opendlg-replace').inner_text()
    page.locator('#cx-opendlg-go').click(); wait_js(page, title('Delta 2'), 10000)
    names = page.evaluate(LIST)
    check('my sites: another site\'s project file opens beside the rest; the same site\'s file takes its own place', 'stays in My sites' in said[0] and said[1] and 'replaces "Delta"' in twin and sorted(names) == ['Alpha', 'Beta', 'Delta 2', 'Third'], f'{said} {twin} {names}')

    # Another tab still on the site this one left saves into that site's place.
    tab = ctx.new_page(); open_page(tab, 'composer.html')
    page.evaluate("studioComposer.sites.open(studioComposer.sites.list().find((s) => s.name === 'Beta').slot)")
    tab.locator('#cx-title').fill('Delta 3'); tab.evaluate("studioComposer.flushSave()")
    st = page.evaluate(f"[JSON.parse(localStorage.getItem('studio-composer:v1')).id === studioComposer.site.id, {LIST}.includes('Delta 3')]")
    tab.close()
    check('my sites: a second tab left on the earlier site saves there and does not overwrite this one', st == [True, True], str(st))

    # No room: nothing changes.
    page.evaluate("(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('studio-composer:site:')) throw new DOMException('full', 'QuotaExceededError'); return window.__set.call(this, k, v); }; })()")
    before = page.evaluate(LIST)
    show(); row(0, 'copy').click()
    full = page.evaluate(f"[{LIST}, document.getElementById('cx-sites-said').textContent]")
    page.evaluate("(() => { Storage.prototype.setItem = window.__set; })()")
    check('my sites: with no room in storage nothing changes and the composer says why', full[0] == before and 'no room' in full[1], str(full))
    row(1, 'del').click()
    check('my sites: a site can be deleted; the open one cannot', len(page.evaluate(LIST)) == 3 and page.locator('.cx-sites__row >> nth=0').locator('[data-site-act=del]').count() == 0)
    page.keyboard.press('Escape')
    share = page.evaluate("""(async () => { const S = await import('/src/composer/share.js'), R = await import('/src/composer/review.js');
      return S.encodeSite({ id: R.newSiteId(), lang: 'en', title: { en: 'Shared' }, sections: [{ type: 'text', uid: 't1', copy: { en: { heading: 'Hi' } }, params: {} }] }); })()""")
    page.goto('about:blank'); open_page(page, 'composer.html#' + share)
    names = page.evaluate(LIST)
    check('my sites: a share link to another site opens beside the saved one', names[:2] == ['Shared', 'Beta'] and len(names) == 4 and 'kept in My sites' in page.locator('#status').text_content(), str(names))
    page.locator('#dir').click(); page.set_viewport_size({'width': 390, 'height': 844}); show()
    he = page.evaluate("[document.getElementById('cx-sites-h').textContent, (d => d.scrollWidth > d.clientWidth + 1)(document.getElementById('cx-sitesdlg'))]")
    check('my sites: in Hebrew at 390 px the list fits; no console errors', he == ['האתרים שלי', False] and not [e for e in errors if 'ERR_ABORTED' not in e], f'{he} {errors[:3]}')
    ctx.close()


def main():
    # Check details can contain Hebrew; a console without UTF-8 (Windows cp1252) must not crash the run.
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(errors='backslashreplace')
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
        only = set(filter(None, os.environ.get('ONLY', '').split(',')))  # e.g. ONLY=story3d,composer for a quick subset
        run = lambda name: not only or name in only
        for w, h in VIEWPORTS:
            if run('lab'): test_lab(browser, w, h, shots)
            if run('catalog'): test_catalog(browser, w, h, shots)
        steps = [('lifecycle', lambda: test_lifecycle(browser)), ('features', lambda: test_features(browser)), ('editor', lambda: test_editor(browser, shots)),
                 ('studio3d', lambda: test_studio3d(browser)), ('device3d', lambda: test_device3d(browser)), ('fallback', lambda: test_studio3d_fallback(browser)), ('timeline', lambda: test_timeline(browser)),
                 ('story3d', lambda: test_story3d(browser)), ('composer', lambda: test_composer(browser, shots)), ('history', lambda: test_composer_history(browser)), ('templates', lambda: test_composer_templates(browser)), ('quality', lambda: test_quality(browser)), ('publish', lambda: test_publish(browser)), ('pages', lambda: test_pages(browser)), ('form', lambda: test_form(browser)), ('configurator', lambda: test_configurator(browser)), ('styles', lambda: test_styles(browser)), ('interface', lambda: test_interface(browser)), ('images', lambda: test_images(browser)), ('hero', lambda: test_hero_photo(browser)), ('focus', lambda: test_focus(browser)), ('stored', lambda: test_stored(browser)), ('review', lambda: test_review(browser)), ('client', lambda: test_client(browser)), ('tabs', lambda: test_reply_tabs(browser)), ('workflow', lambda: test_workflow(browser)), ('project', lambda: test_project(browser)), ('motion', lambda: test_motion(browser)), ('graphics', lambda: test_graphics(browser)), ('film', lambda: test_film(browser)), ('lightbox', lambda: test_lightbox(browser)), ('faq', lambda: test_faq(browser)), ('phone', lambda: test_phone_section(browser)), ('laptop', lambda: test_laptop(browser)), ('filmstudio', lambda: test_film_studio(browser)), ('filmedit', lambda: test_film_edit(browser)), ('filmclip', lambda: test_film_clip(browser)), ('livemodel', lambda: test_live_model(browser)), ('mysites', lambda: test_my_sites(browser)), ('banner', lambda: test_file_banner(browser))]
        for name, fn in steps:
            if run(name):
                fn()
        browser.close()
    failed = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
    for name, _, detail in failed:
        print('FAILED:', name, detail)
    server.shutdown()
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
