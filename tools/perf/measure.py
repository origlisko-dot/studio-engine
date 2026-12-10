"""Synthetic performance measurements for Studio Engine pages (local Playwright run).

What it measures, per page, in headless Chromium with software WebGL (SwiftShader):
  - navigation timing (DOMContentLoaded, load) and time until the page sets data-ready
  - time until the 3D components report their engine (Three.js loaded, first frame drawn)
  - long tasks (> 50 ms) from PerformanceObserver: count, total and longest
  - frame intervals (requestAnimationFrame deltas) while a scripted scroll scrubs the
    story3d chapters: median, p95, max, and the render tier story3d ended on
  - bytes transferred (Resource Timing)

These are SYNTHETIC numbers from one machine with a CPU rasterizer. They are useful to
compare versions and to catch regressions, not as real-device or field (RUM) data.

Run:  python3 tools/perf/measure.py [--out docs/perf-v0.5.json] [--runs 3]
"""
import argparse, http.server, json, os, platform, socketserver, statistics, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ARGS = ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']

INIT = """
window.__perf = { long: [], frames: [] };
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long.push(e.duration); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
"""
FRAMES_JS = """(ms) => new Promise((res) => { const out = []; let last = 0; const t0 = performance.now();
  function f(t) { if (last) out.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(out); } requestAnimationFrame(f); })"""


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass


def pct(xs, p):
    if not xs:
        return None
    s = sorted(xs)
    return round(s[min(len(s) - 1, int(round(p / 100 * (len(s) - 1))))], 1)


def nav(page):
    return page.evaluate("""(() => { const n = performance.getEntriesByType('navigation')[0];
      const bytes = performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0) + (n ? (n.transferSize || n.encodedBodySize || 0) : 0);
      return { dcl: n ? Math.round(n.domContentLoadedEventEnd) : null, load: n ? Math.round(n.loadEventEnd) : null, kb: Math.round(bytes / 1024) }; })()""")


def measure_page(browser, base, path, w, h, wait_3d, scroll_sel=None):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
    ctx.add_init_script(INIT)
    page = ctx.new_page()
    t0 = time.perf_counter()
    page.goto(base + path)
    page.wait_for_function("document.documentElement.dataset.ready === 'true'", timeout=30000)
    ready = (time.perf_counter() - t0) * 1000
    t3d = None
    if wait_3d:
        try:
            page.wait_for_function(f"(() => {{ const e = document.querySelector('{wait_3d}'); return e && e.dataset.engine === 'three' && +e.dataset.feFrames >= 1; }})()", timeout=90000)
            t3d = (time.perf_counter() - t0) * 1000
        except Exception:
            t3d = None
    page.wait_for_timeout(1500)
    res = {'page': path, 'viewport': f'{w}x{h}', 'ready_ms': round(ready), 'first_3d_frame_ms': round(t3d) if t3d else None, **nav(page)}
    if scroll_sel:
        # scripted scrub through the story: 40 scroll steps over ~4 s while sampling frame intervals
        page.evaluate(f"document.querySelector('{scroll_sel}').scrollIntoView({{block:'start'}})")
        page.evaluate("window.__perf.long.length = 0")
        frames = page.evaluate(f"""async () => {{
          const box = document.querySelector('{scroll_sel}'); const sc = box.hasAttribute('data-fe-scroller') ? box : box.closest('[data-fe-scroller]') || document.scrollingElement;
          const p = ({FRAMES_JS})(4200);
          const max = sc.scrollHeight - sc.clientHeight;
          for (let i = 1; i <= 40; i++) {{ sc.scrollTop = max * i / 40; await new Promise(r => setTimeout(r, 100)); }}
          return p; }}""")
        story = page.evaluate("(() => { const s = document.querySelector('.fe-story3d'); return s ? { tier: s.dataset.tier || null, reason: s.dataset.qualityReason || null, frames: +s.dataset.feFrames || 0 } : null; })()")
        res['scroll'] = {'samples': len(frames), 'median_ms': pct(frames, 50), 'p95_ms': pct(frames, 95), 'max_ms': round(max(frames), 1) if frames else None, 'fps_median': round(1000 / statistics.median(frames), 1) if frames else None, 'story': story}
    lt = page.evaluate('window.__perf.long')
    res['long_tasks'] = {'count': len(lt), 'total_ms': round(sum(lt)), 'max_ms': round(max(lt)) if lt else 0}
    ctx.close()
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(ROOT / 'docs' / 'perf-v0.5.json'))
    ap.add_argument('--runs', type=int, default=3)
    a = ap.parse_args()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}/'
    cases = [
        ('index.html', 1440, 900, '[data-slot=studio3d]', '.storybox'),
        ('index.html', 390, 844, '[data-slot=studio3d]', '.storybox'),
        ('catalog.html', 1440, 900, None, None),
        ('composer.html', 1440, 900, '.cx-sec--hero3d .fe-studio3d', None),
    ]
    out = {'synthetic': True, 'note': 'Headless Chromium + SwiftShader (CPU WebGL) on one machine; not real-device or field data.',
           'machine': {'platform': platform.platform(), 'cpus': os.cpu_count(), 'python': platform.python_version()}, 'date': time.strftime('%Y-%m-%d %H:%M %Z'), 'runs': []}
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS, executable_path=os.environ.get('CHROMIUM_PATH') or None)
        out['browser'] = b.version
        for r in range(a.runs):
            for path, w, h, w3d, sc in cases:
                m = measure_page(b, base, path, w, h, w3d, sc)
                m['run'] = r + 1
                out['runs'].append(m)
                print(json.dumps(m))
        b.close()
    srv.shutdown()
    Path(a.out).write_text(json.dumps(out, indent=2))
    print('wrote', a.out)


if __name__ == '__main__':
    main()
