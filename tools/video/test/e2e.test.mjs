// End to end (D-066): the demo template exported by the composer itself, photographed and rendered at a quarter of
// the size, and every file checked with Remotion's own ffprobe and ffmpeg; then Remotion's Studio as make.mjs opens
// it, driven like a person would, rendering one video at full size. Slow (minutes), so it runs only when
// FORM_VIDEO_E2E=1, after `npm ci`; its modules are loaded then, so the other tests need no install.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { get } from 'node:http';
import { connect } from 'node:net';
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { networkInterfaces, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseCli } from '../lib/args.mjs';
import { serve } from '../lib/serve.mjs';
import { FORMATS, safeArea } from '../src/formats.js';
import { scenes } from '../src/timeline.js';

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..'), REPO = join(ROOT, '..', '..');
const skip = process.env.FORM_VIDEO_E2E !== '1' && 'set FORM_VIDEO_E2E=1 to run (several minutes, after npm ci)';
const SCALE = 0.25, NAME = 'form-video-e2e';
let tmp = '', zip = '', small = '', paged = '', reelDir = '', summary = null, preview = null, refused = null;
const said = [];

/** ffprobe or ffmpeg from Remotion's compositor, through Remotion's command line. */
const remotion = (args) => run(process.execPath, [join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), ...args], { cwd: ROOT, maxBuffer: 64 * 2 ** 20, encoding: 'buffer' });

/** A video file's streams and length, by ffprobe. */
async function probe(file) {
  const { stdout } = await remotion(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  return JSON.parse(stdout.toString('utf8'));
}

/** Asserts what every video is: H.264, yuv420p in TV range, BT.709, 30 fps, `w` x `h`, `frames` long, no sound. */
function assertVideo(info, { w, h, frames }, what) {
  const streams = info.streams.filter((s) => s.codec_type === 'video');
  assert.equal(streams.length, 1, what);
  assert.equal(info.streams.filter((s) => s.codec_type === 'audio').length, 0, `${what}: no sound track`);
  const s = streams[0];
  assert.deepEqual([s.codec_name, s.pix_fmt, s.color_range, s.color_space, s.color_transfer, s.color_primaries, s.width, s.height, s.r_frame_rate],
    ['h264', 'yuv420p', 'tv', 'bt709', 'bt709', 'bt709', w, h, '30/1'], what);
  assert.ok(Math.abs(Number(info.format.duration) - frames / 30) < 0.1, `${what}: ${info.format.duration} s for ${frames} frames`);
}

/**
 * How much of the "Sample content" label's place, at `t` seconds, is the label's yellow: the top of the safe area,
 * at its right edge on a Hebrew page. In even pixels, as FFmpeg crops yuv420p video only there.
 */
async function labelShare(file, format, scale, t) {
  const s = safeArea(format), W = FORMATS[format].w, k = Math.min(W, FORMATS[format].h) / 1080;
  const even = (n) => 2 * Math.round((n * scale) / 2);
  const box = { x: even(W - s.right - 150 * k), y: even(s.top + 8 * k), w: even(150 * k), h: even(44 * k) };
  // Remotion's FFmpeg has no rawvideo muxer: the raw frame goes out through image2pipe.
  const { stdout } = await remotion(['ffmpeg', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1',
    '-vf', `crop=${box.w}:${box.h}:${box.x}:${box.y}`, '-f', 'image2pipe', '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  assert.equal(stdout.length, box.w * box.h * 3, `${file} at ${t.toFixed(2)} s: one frame of the label's place`);
  let yellow = 0;
  for (let i = 0; i + 2 < stdout.length; i += 3) if (stdout[i] > 200 && stdout[i + 1] > 165 && stdout[i + 2] < 140) yellow++;
  return yellow / (stdout.length / 3);
}

before(async () => {
  if (skip) return;
  const { chromium } = await import('playwright-core');
  const { makeVideos } = await import('../make.mjs');
  const { findBrowser, BROWSER_ARGS } = await import('../lib/browser.mjs');
  tmp = await mkdtemp(join(tmpdir(), 'form-video-e2e-'));
  zip = join(tmp, `${NAME}.zip`);
  // The demo template in Hebrew, exported by the composer as a person would.
  const srv = await serve({ '/': REPO });
  const browser = await chromium.launch({ executablePath: findBrowser().path, args: BROWSER_ARGS });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    page.on('dialog', (d) => d.accept());
    const ready = () => page.waitForFunction("document.documentElement.dataset.ready === 'true'", null, { timeout: 120000 });
    await page.goto(`${srv.url}composer.html`); await ready();
    await page.evaluate(() => localStorage.clear()); await page.reload(); await ready();
    await page.locator('#cx-lang').selectOption('he');
    await page.waitForFunction("document.querySelector('#cx-site')?.getAttribute('dir') === 'rtl'", null, { timeout: 30000 });
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 300000 }), page.locator('#cx-export').click()]);
    await dl.saveAs(zip);
    // A smaller site with a product film, for the styles of v0.27.
    await page.evaluate(() => {
      for (const s of [...studioComposer.site.sections]) if (!['header', 'story', 'cta', 'footer'].includes(s.type)) studioComposer.remove(s.uid);
      const story = studioComposer.site.sections.find((s) => s.type === 'story');
      story.params = { ...story.params, film: 'cylinder' };
      story.copy.he = { ...story.copy.he, chapters: ['ראשון', 'שני', 'שלישי'].map((title) => ({ title, body: 'טקסט לדוגמה' })) };
      studioComposer.rebuildPreview();
    });
    small = join(tmp, `${NAME}-small.zip`);
    const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 300000 }), page.locator('#cx-export').click()]);
    await dl2.saveAs(small);
    // A light site of two pages, for v0.28.
    await page.evaluate(() => {
      studioComposer.remove(studioComposer.site.sections.find((s) => s.type === 'story').uid);
      studioComposer.addPage('services'); studioComposer.addPage('accessibility');
      studioComposer.site.title = { ...studioComposer.site.title, he: 'מאפייה' };
      studioComposer.site.sections.find((s) => s.type === 'header').copy.he.brand = 'מאפייה';
    });
    paged = join(tmp, `${NAME}-paged.zip`);
    const [dl3] = await Promise.all([page.waitForEvent('download', { timeout: 300000 }), page.locator('#cx-export').click()]);
    await dl3.saveAs(paged);
  } finally {
    await browser.close();
    await srv.close();
  }
  const say = (m) => said.push(m);
  try { await makeVideos({ ...parseCli([zip, '--style', 'combined']), out: join(tmp, 'refused') }, say); } catch (e) { refused = e; }
  const args = [zip, '--style', 'combined,camera,kinetic,device', '--formats', '9x16,16x9', '--sample', '--seconds', '1.2', '--max-stops', '3', '--scale', String(SCALE)];
  summary = await makeVideos({ ...parseCli(args), out: join(tmp, 'out') }, say);
  const capDir = join(ROOT, '.work', NAME, 'capture');
  await cp(join(capDir, 'device'), join(tmp, 'device-frames'), { recursive: true });
  await cp(join(capDir, 'phone', '00000.jpg'), join(tmp, 'first-screen.jpg'));
  said.push('--- preview');
  preview = await makeVideos({ ...parseCli([...args, '--preview']), out: join(tmp, 'preview') }, say);
});

after(async () => {
  if (tmp) await rm(tmp, { recursive: true, force: true });
  if (!skip) for (const d of [join(ROOT, '.work', NAME), join(ROOT, '.work', `${NAME}-small`), join(ROOT, '.work', `${NAME}-paged`), join(ROOT, 'out', NAME), ...(reelDir ? [reelDir] : [])]) await rm(d, { recursive: true, force: true });
});

test('a site with sample copy is refused without --sample, and says what to do', { skip }, () => {
  assert.ok(refused, 'refused');
  assert.match(refused.message, /still has sample copy, in: .*hero3d/);
  assert.match(refused.message, /--sample/);
});

test('every style and format asked for was made, with a cover, and the summary says what each is', { skip }, async () => {
  assert.equal(summary.videos.length, 8);
  assert.equal(summary.sample, true);
  assert.deepEqual(summary.stops.map((s) => s.type), ['hero3d', 'story', 'cta']);
  assert.deepEqual(summary.problems, [], 'the site logged no error and asked nothing of another host');
  for (const v of summary.videos) {
    const f = FORMATS[v.format];
    assert.equal(v.width, Math.round(f.w * SCALE));
    assert.equal(v.height, Math.round(f.h * SCALE));
    assert.ok(v.bytes > 20000, `${v.file}: ${v.bytes} bytes`);
    const png = await readFile(join(tmp, 'out', v.cover));
    assert.equal(png.readUInt32BE(16), v.width, `${v.cover} width`);
    assert.equal(png.readUInt32BE(20), v.height, `${v.cover} height`);
  }
  assert.match(await readFile(join(tmp, 'out', 'post.txt'), 'utf8'), /לדוגמה/);
});

test('each video is H.264, yuv420p in TV range, BT.709, 30 fps, as long as its frames, with no sound track', { skip }, async () => {
  for (const v of summary.videos) assertVideo(await probe(join(tmp, 'out', v.file)), { w: v.width, h: v.height, frames: v.frames }, v.file);
});

test('the "Sample content" label is on the first, middle and last frame of each sample video, on the reading side', { skip }, async () => {
  for (const v of summary.videos) {
    for (const t of [0.05, v.seconds / 2, v.seconds - 0.1]) {
      const share = await labelShare(join(tmp, 'out', v.file), v.format, SCALE, t);
      assert.ok(share > 0.3, `${v.file} at ${t.toFixed(2)} s: ${Math.round(100 * share)}% of the label's place is its yellow`);
    }
  }
});

test('the device style: the phone\'s frames are transparent PNGs and its video is made like the others', { skip }, async () => {
  const v = summary.videos.filter((x) => x.style === 'device');
  assert.equal(v.length, 2);
  for (const d of v) assertVideo(await probe(join(tmp, 'out', d.file)), { w: d.width, h: d.height, frames: d.frames }, d.file);
  // The site is photographed once; the 3D phone's frames are made from those photographs.
  const at = said.indexOf('--- preview');
  assert.ok(at >= 0, 'the preview logs have a marker');
  const captureLog = said.slice(0, at);
  assert.equal(captureLog.filter((m) => /Photographing the 3D phone/.test(m)).length, 1, 'the phone was photographed once');
  assert.equal(captureLog.filter((m) => /Using the photographs made earlier|Photographing the tour on the phone/.test(m)).length, 1, 'the site phone tour was photographed or reused once');
  const frames = await readdir(join(tmp, 'device-frames')).catch(() => []);
  assert.ok(frames.length >= 2, 'the device frames were kept for the check');
  const png = await readFile(join(tmp, 'device-frames', frames[0]));
  assert.equal(png.readUInt32BE(12) & 0xffffffff, 0x49484452, 'a PNG (IHDR)'); // 'IHDR'
  assert.equal(png.readUInt8(25), 6, 'colour type 6: RGBA, transparent');
  // The same frame has a transparent corner and an opaque screen at its centre.
  const decode = async (file) => (await remotion(['ffmpeg', '-v', 'error', '-i', file, '-frames:v', '1',
    '-f', 'image2pipe', '-c:v', 'rawvideo', '-pix_fmt', 'rgba', '-'])).stdout;
  const raw = await decode(join(tmp, 'device-frames', frames[0]));
  const W = png.readUInt32BE(16), H = png.readUInt32BE(20);
  assert.equal(raw.length, W * H * 4, 'decoded to RGBA');
  assert.equal(raw[3], 0, 'the top-left pixel is transparent');
  assert.equal(raw[(H / 2) * W * 4 + (W / 2) * 4 + 3], 255, 'the centre pixel is opaque');
  // The phone fills most of the photograph's height, and touches none of its edges.
  let top = H, bottom = 0, left = W, right = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (raw[(y * W + x) * 4 + 3] < 128) continue;
    top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
  }
  assert.ok((bottom - top) / H > 0.8, `the phone fills ${Math.round((100 * (bottom - top)) / H)}% of the height`);
  assert.ok(top > 4 && left > 4 && bottom < H - 6 && right < W - 6, `the phone is whole: ${[left, top, right, bottom]}`);
  // Its screen shows the site's first photograph in the site's own colours: the mean colour of the middle of
  // each is close.
  const mean = (px, w, h, [x0, y0, x1, y1]) => {
    const sum = [0, 0, 0]; let n = 0;
    for (let y = Math.round(y0 * h); y < y1 * h; y += 3) for (let x = Math.round(x0 * w); x < x1 * w; x += 3) {
      for (let c = 0; c < 3; c++) sum[c] += px[(y * w + x) * 4 + c];
      n++;
    }
    return sum.map((v) => v / n);
  };
  const site = await decode(join(tmp, 'first-screen.jpg')), sw = 780, sh = site.length / 4 / sw;
  const bw = right - left, bh = bottom - top, inset = [0.2, 0.15, 0.8, 0.85];
  const want = mean(site, sw, sh, inset);
  const got = mean(raw, W, H, [(left + inset[0] * bw) / W, (top + inset[1] * bh) / H, (left + inset[2] * bw) / W, (top + inset[3] * bh) / H]);
  assert.ok(got.every((v, c) => Math.abs(v - want[c]) < 15), `the screen's mean colour ${got.map(Math.round)} is near the site's ${want.map(Math.round)}`);
});

test('a quick look (--preview) uses the photographs already made, and shows a few frames of each video', { skip }, async () => {
  const at = said.indexOf('--- preview');
  assert.ok(said.slice(at).some((m) => /Using the photographs made earlier/.test(m)), 'no second photographing');
  assert.equal(said.slice(at).filter((m) => /Photographing the tour|Photographing the 3D phone/.test(m)).length, 0, 'the preview photographs neither the site nor the phone again');
  assert.equal(preview.preview, true);
  assert.equal(preview.videos.length, 8);
  const html = await readFile(join(tmp, 'preview', 'preview.html'), 'utf8');
  for (const v of preview.videos) {
    // the cover and the closing card, and with a tour its stops too
    assert.ok(v.stills.length >= (v.style === 'kinetic' ? 2 : 3), `${v.name}: ${v.stills.length} stills`);
    for (const s of v.stills) {
      const png = await readFile(join(tmp, 'preview', s.file));
      assert.equal(png.readUInt32BE(16), v.width, `${s.file} width`);
      assert.ok(html.includes(`src="${encodeURIComponent(s.file)}"`), `${s.file} is on the page`);
    }
  }
});

test('Remotion\'s Studio: this computer only, the videos by style, and its Render makes the video make.mjs makes, where make.mjs puts it', { skip, timeout: 30 * 60000 }, async () => {
  const { chromium } = await import('playwright-core');
  const { findBrowser, BROWSER_ARGS } = await import('../lib/browser.mjs');
  const id = 'kinetic-9x16', out = `out/${NAME}/${NAME}-${id}.mp4`;
  // As a person would start it, with the photographs made above.
  const child = spawn(process.execPath, [join(ROOT, 'make.mjs'), zip, '--studio', '--no-open', '--sample', '--style', 'kinetic,camera', '--formats', '9x16', '--seconds', '1.2', '--max-stops', '3'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const text = () => log.replace(/\x1b\[[0-9;]*m/g, '');
  const until = async (re, minutes) => {
    for (const t0 = Date.now(); ; await sleep(500)) {
      const m = re.exec(text());
      if (m) return m;
      if (child.exitCode !== null || Date.now() - t0 > minutes * 60000) throw new Error(`No ${re} from the Studio:\n${text().slice(-3000)}`);
    }
  };
  const browser = await chromium.launch({ executablePath: findBrowser().path, args: BROWSER_ARGS });
  const asked = new Set();
  let ended = false;
  try {
    const port = Number((await until(/Local: http:\/\/localhost:(\d+)/, 10))[1]);
    await until(/Built in/, 5);
    assert.match(text(), /Using the photographs made earlier/);
    // Not from this computer's other addresses, and not by another name.
    for (const a of Object.values(networkInterfaces()).flat().filter((x) => x && !x.internal && x.family === 'IPv4')) {
      const r = await new Promise((ok) => {
        const s = connect(port, a.address);
        s.setTimeout(5000, () => { s.destroy(); ok('no answer'); });
        s.on('connect', () => { s.destroy(); ok('connected'); }).on('error', (e) => ok(e.code));
      });
      assert.notEqual(r, 'connected', `the Studio answered on ${a.address}:${port}`);
    }
    const byName = await new Promise((ok, fail) => get({ host: '127.0.0.1', port, path: '/', headers: { host: `example.com:${port}` } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', fail));
    assert.equal(byName, 403);

    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname)) asked.add(u.hostname); });
    await page.goto(`http://localhost:${port}/${id}`, { timeout: 180000 });
    await page.waitForFunction(() => !!window.remotion_renderDefaults, null, { timeout: 180000 });
    // A folder per style, and in it a video per format: the one open, and the other once its folder is opened.
    for (const t of ['kinetic', 'camera', id]) await page.getByText(t, { exact: true }).first().waitFor({ timeout: 120000 });
    await page.getByText('camera', { exact: true }).first().click();
    await page.getByText('camera-9x16', { exact: true }).first().waitFor({ timeout: 30000 });
    const d = await page.evaluate(() => window.remotion_renderDefaults);
    assert.deepEqual([d.codec, d.crf, d.pixelFormat, d.colorSpace, d.muted, d.jpegQuality, d.publicLicenseKey], ['h264', 18, 'yuv420p', 'bt709', true, 92, null]);
    await page.waitForTimeout(2000);
    // R opens the Render dialog; Ctrl+Enter is its "Render video".
    await page.keyboard.press('r');
    await page.getByText('Render video').first().waitFor({ timeout: 60000 });
    const fields = await page.locator('input').evaluateAll((els) => els.map((e) => e.value));
    assert.ok(fields.includes(out), `the file's name in the dialog: ${fields.filter((v) => v.endsWith('.mp4')).join(', ')}`);
    await page.keyboard.press('Control+Enter');
    await until(new RegExp(`\\+\\s+${out.replace(/[.]/g, '\\.')}`), 20);
    await until(/Done in \d+ ?ms/, 2);
  } finally {
    await browser.close();
    // Closed as Ctrl+C closes it: make.mjs waits for the Studio, then stops serving the photographs. Windows cannot
    // send Ctrl+C to another console's processes, so there they are ended.
    if (process.platform === 'win32') await run('taskkill', ['/pid', String(child.pid), '/T', '/F']).catch(() => {});
    else try { process.kill(-child.pid, 'SIGINT'); } catch { /* gone already */ }
    // The wait does not hold the test run open once the Studio has ended (it did, for a minute, in CI).
    ended = await Promise.race([new Promise((ok) => (child.exitCode !== null ? ok(true) : child.once('exit', () => ok(true)))), sleep(60000, false, { ref: false })]);
    if (!ended && process.platform !== 'win32') try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ }
  }
  assert.ok(ended, 'the Studio ended');
  if (process.platform !== 'win32') assert.match(text(), /The Studio is closed/);
  assert.deepEqual([...asked].filter((h) => h !== 'bugs.remotion.dev'), [], 'the Studio page asked no other host (but Remotion\'s list of known bugs)');
  // The video: as make.mjs makes it, the same length as make.mjs's, and labelled as sample content.
  const { videos } = JSON.parse(await readFile(join(ROOT, '.work', NAME, 'studio.json'), 'utf8'));
  const props = videos.find((v) => v.id === id).props, file = join(ROOT, ...out.split('/'));
  const frames = scenes(props).total;
  assert.equal(frames, summary.videos.find((v) => v.style === 'kinetic' && v.format === '9x16').frames);
  assertVideo(await probe(file), { w: 1080, h: 1920, frames }, out);
  assert.match((await readFile(file)).subarray(0, 200000).toString('latin1'), /crf=18\.0/, 'encoded at CRF 18');
  for (const t of [0.05, frames / 60]) assert.ok(await labelShare(file, '9x16', 1, t) > 0.3, `the sample label at ${t} s`);
  assert.match(await readFile(join(ROOT, 'out', NAME, 'post.txt'), 'utf8'), /לדוגמה/);
});

test('v0.27: the product film and the 3D laptop, as GIF and animated WebP', { skip, timeout: 20 * 60000 }, async () => {
  const { makeVideos } = await import('../make.mjs');
  const { chromium } = await import('playwright-core');
  const { findBrowser, BROWSER_ARGS } = await import('../lib/browser.mjs');
  await assert.rejects(makeVideos({ ...parseCli([zip, '--style', 'product', '--sample']), out: join(tmp, 'none') }, () => {}), /no product film/);
  const out = join(tmp, 'small'), log = [];
  const args = [small, '--style', 'product,laptop', '--formats', '4x5', '--sample', '--seconds', '1.2', '--max-stops', '1', '--scale', String(SCALE), '--output', 'gif,webp'];
  const made = await makeVideos({ ...parseCli(args), out }, (m) => log.push(m));
  assert.deepEqual(made.problems, []);
  assert.ok(log.some((m) => /Product film: \d+ frames, 3 chapters/.test(m)), log.join('\n'));
  assert.deepEqual(made.videos.map((v) => v.style), ['product', 'laptop']);
  const browser = await chromium.launch({ executablePath: findBrowser().path, args: BROWSER_ARGS });
  const srv = await serve({ '/': out });
  try {
    const page = await browser.newPage();
    await page.goto(`${srv.url}video.json`);
    for (const v of made.videos) {
      assert.deepEqual(v.files.map((f) => [f.kind, f.fps, f.width, f.height]), [['gif', 15, 270, 338], ['webp', 15, 270, 338]]);
      for (const f of v.files) {
        // The browser decodes each: its length, that it loops, and that its middle is not blank.
        const r = await page.evaluate(async ([file, kind]) => {
          const dec = new ImageDecoder({ data: await (await fetch(file)).arrayBuffer(), type: `image/${kind}` });
          await dec.tracks.ready; await dec.completed;
          const t = dec.tracks.selectedTrack; let us = 0, spread = 0, size = [];
          for (let i = 0; i < t.frameCount; i++) {
            const { image } = await dec.decode({ frameIndex: i });
            us += image.duration;
            if (i === Math.floor(t.frameCount * 0.6)) {
              size = [image.displayWidth, image.displayHeight];
              const g = new OffscreenCanvas(...size).getContext('2d'); g.drawImage(image, 0, 0);
              const d = g.getImageData(0, 0, ...size).data; let lo = 255, hi = 0;
              for (let k = 0; k < d.length; k += 16) { lo = Math.min(lo, d[k + 1]); hi = Math.max(hi, d[k + 1]); }
              spread = hi - lo;
            }
            image.close();
          }
          return { seconds: us / 1e6, loops: t.repetitionCount === Infinity, spread, size };
        }, [f.file, f.kind]);
        assert.ok(Math.abs(r.seconds - v.seconds) < 0.2, `${f.file}: ${r.seconds} s of ${v.seconds}`);
        assert.ok(r.loops && r.spread > 80, `${f.file}: ${JSON.stringify(r)}`);
        assert.ok(Math.abs(r.size[0] - f.width) <= 1 && Math.abs(r.size[1] - f.height) <= 1, `${f.file}: ${r.size}`);
      }
    }
  } finally { await browser.close(); await srv.close(); }
  const meta = JSON.parse(await readFile(join(ROOT, '.work', `${NAME}-small`, 'capture', 'meta.json'), 'utf8'));
  assert.equal(meta.tours.laptop.opening.length, 36);
  assert.equal(meta.tours.laptop.files.length, meta.tours.desktop.files.length);
  // A second run photographs nothing again.
  const again = [];
  await makeVideos({ ...parseCli([...args, '--preview', '--with-product']), out: join(tmp, 'small2') }, (m) => again.push(m));
  assert.ok(again.some((m) => /Using the photographs made earlier/.test(m)) && !again.some((m) => /Photographing/.test(m)), again.join('\n'));
});

test('v0.28: a tour through inner pages, and a reel of two sites', { skip, timeout: 20 * 60000 }, async () => {
  const { makeVideos } = await import('../make.mjs');
  const quick = ['--sample', '--seconds', '1.2', '--scale', String(SCALE)];
  const tour = await makeVideos({ ...parseCli([paged, '--pages', 'all', '--style', 'phone', '--formats', '9x16', ...quick]), out: join(tmp, 'paged') }, () => {});
  assert.deepEqual(tour.problems, []);
  assert.deepEqual([...new Set(tour.stops.map((s) => s.page))], ['home', 'services'], 'the accessibility page is left out');
  assert.equal(tour.stops.find((s) => s.page === 'services').type, 'pagehead');
  const meta = JSON.parse(await readFile(join(ROOT, '.work', `${NAME}-paged`, 'capture', 'meta.json'), 'utf8'));
  const { files, plan } = meta.tours.phone;
  assert.equal(plan.turns.length, 1);
  assert.notDeepEqual(await readFile(join(ROOT, '.work', `${NAME}-paged`, 'capture', 'phone', files[plan.turns[0] - 1])), await readFile(join(ROOT, '.work', `${NAME}-paged`, 'capture', 'phone', files[plan.turns[0]])));
  const [v] = tour.videos;
  assertVideo(await probe(join(tmp, 'paged', v.file)), { w: v.width, h: v.height, frames: v.frames }, v.file);

  const args = ['--reel', paged, small, '--max-stops', '1', '--brand', 'סטודיו', '--cta', 'נדבר על האתר הבא', '--contact', 'studio.co.il, 050-1234567, hi@studio.co.il', ...quick];
  await assert.rejects(makeVideos({ ...parseCli(['--reel', paged, paged]), out: join(tmp, 'twice') }, () => {}), /same site/);
  await assert.rejects(makeVideos({ ...parseCli(['--reel', paged, small, '--max-stops', '1']), out: join(tmp, 'no') }, () => {}), /paged\.zip: the site still has sample copy/);
  const out = join(tmp, 'reel'), made = await makeVideos({ ...parseCli([...args, '--formats', '9x16']), out }, () => {});
  reelDir = join(ROOT, '.work', '.reels', made.site.name);
  assert.deepEqual(made.problems, []);
  assert.deepEqual([made.reel.lang, made.reel.sites.length, made.reel.sites[0].shown], ['he', 2, 'מאפייה']);
  assert.match(await readFile(join(out, 'post.txt'), 'utf8'), /סטודיו[\s\S]*מאפייה[\s\S]*studio\.co\.il/);
  const [r] = made.videos;
  assertVideo(await probe(join(out, r.file)), { w: r.width, h: r.height, frames: r.frames }, r.file);
  for (const t of [0.05, r.seconds / 2, r.seconds - 0.2]) assert.ok(await labelShare(join(out, r.file), '9x16', SCALE, t) > 0.3, `the sample label at ${t} s`);
  // The other formats, from the same photographs: every frame looked at passes the safe-area check.
  const again = [];
  const look = await makeVideos({ ...parseCli([...args, '--preview', '--formats', 'status,4x5,1x1,16x9']), out: join(tmp, 'reel2') }, (m) => again.push(m));
  assert.equal(look.videos.length, 4);
  assert.ok(!again.some((m) => /Photographing/.test(m)), again.join('\n'));
});
