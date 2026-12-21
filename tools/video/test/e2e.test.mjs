// End to end (D-066): the demo template exported by the composer itself, photographed and rendered at a quarter of
// the size, and every file checked with Remotion's own ffprobe and ffmpeg. Slow (minutes), so it runs only when
// FORM_VIDEO_E2E=1, after `npm ci`; its modules are loaded then, so the other tests need no install.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseCli } from '../lib/args.mjs';
import { serve } from '../lib/serve.mjs';
import { FORMATS, safeArea } from '../src/formats.js';

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..'), REPO = join(ROOT, '..', '..');
const skip = process.env.FORM_VIDEO_E2E !== '1' && 'set FORM_VIDEO_E2E=1 to run (several minutes, after npm ci)';
const SCALE = 0.25, NAME = 'form-video-e2e';
let tmp = '', zip = '', summary = null, preview = null, refused = null;
const said = [];

/** ffprobe or ffmpeg from Remotion's compositor, through Remotion's command line. */
const remotion = (args) => run(process.execPath, [join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), ...args], { cwd: ROOT, maxBuffer: 64 * 2 ** 20, encoding: 'buffer' });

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
  } finally {
    await browser.close();
    await srv.close();
  }
  const say = (m) => said.push(m);
  try { await makeVideos({ ...parseCli([zip, '--style', 'combined']), out: join(tmp, 'refused') }, say); } catch (e) { refused = e; }
  const args = [zip, '--style', 'combined,camera,kinetic', '--formats', '9x16,16x9', '--sample', '--seconds', '1.2', '--max-stops', '3', '--scale', String(SCALE)];
  summary = await makeVideos({ ...parseCli(args), out: join(tmp, 'out') }, say);
  said.push('--- preview');
  preview = await makeVideos({ ...parseCli([...args, '--preview']), out: join(tmp, 'preview') }, say);
});

after(async () => {
  if (tmp) await rm(tmp, { recursive: true, force: true });
  if (!skip) await rm(join(ROOT, '.work', NAME), { recursive: true, force: true });
});

test('a site with sample copy is refused without --sample, and says what to do', { skip }, () => {
  assert.ok(refused, 'refused');
  assert.match(refused.message, /still has sample copy, in: .*hero3d/);
  assert.match(refused.message, /--sample/);
});

test('every style and format asked for was made, with a cover, and the summary says what each is', { skip }, async () => {
  assert.equal(summary.videos.length, 6);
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
  for (const v of summary.videos) {
    const { stdout } = await remotion(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', join(tmp, 'out', v.file)]);
    const info = JSON.parse(stdout.toString('utf8'));
    const streams = info.streams.filter((s) => s.codec_type === 'video');
    assert.equal(streams.length, 1, v.file);
    assert.equal(info.streams.filter((s) => s.codec_type === 'audio').length, 0, `${v.file}: no sound track`);
    const s = streams[0];
    assert.deepEqual([s.codec_name, s.pix_fmt, s.color_range, s.color_space, s.color_transfer, s.color_primaries, s.width, s.height, s.r_frame_rate],
      ['h264', 'yuv420p', 'tv', 'bt709', 'bt709', 'bt709', v.width, v.height, '30/1'], v.file);
    assert.ok(Math.abs(Number(info.format.duration) - v.frames / 30) < 0.1, `${v.file}: ${info.format.duration} s for ${v.frames} frames`);
  }
});

test('the "Sample content" label is on the first, middle and last frame of each sample video, on the reading side', { skip }, async () => {
  for (const v of summary.videos) {
    // The label's place: the top of the safe area, at its right edge on a Hebrew page. In even pixels, as FFmpeg
    // crops yuv420p video only there.
    const s = safeArea(v.format), W = FORMATS[v.format].w, k = Math.min(W, FORMATS[v.format].h) / 1080;
    const even = (n) => 2 * Math.round((n * SCALE) / 2);
    const box = { x: even(W - s.right - 150 * k), y: even(s.top + 8 * k), w: even(150 * k), h: even(44 * k) };
    for (const t of [0.05, v.seconds / 2, v.seconds - 0.1]) {
      // Remotion's FFmpeg has no rawvideo muxer: the raw frame goes out through image2pipe.
      const { stdout } = await remotion(['ffmpeg', '-v', 'error', '-ss', String(t), '-i', join(tmp, 'out', v.file), '-frames:v', '1',
        '-vf', `crop=${box.w}:${box.h}:${box.x}:${box.y}`, '-f', 'image2pipe', '-c:v', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
      assert.equal(stdout.length, box.w * box.h * 3, `${v.file} at ${t.toFixed(2)} s: one frame of the label's place`);
      let yellow = 0;
      for (let i = 0; i + 2 < stdout.length; i += 3) if (stdout[i] > 200 && stdout[i + 1] > 165 && stdout[i + 2] < 140) yellow++;
      assert.ok(yellow / (stdout.length / 3) > 0.3, `${v.file} at ${t.toFixed(2)} s: ${Math.round((100 * yellow) / (stdout.length / 3))}% of the label's place is its yellow`);
    }
  }
});

test('a quick look (--preview) uses the photographs already made, and shows a few frames of each video', { skip }, async () => {
  const at = said.indexOf('--- preview');
  assert.ok(said.slice(at).some((m) => /Using the photographs made earlier/.test(m)), 'no second photographing');
  assert.equal(preview.preview, true);
  assert.equal(preview.videos.length, 6);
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
