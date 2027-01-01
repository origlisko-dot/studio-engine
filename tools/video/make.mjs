#!/usr/bin/env node
// Promo videos of a site exported by the FORM composer (D-066). The site is photographed in a browser on this
// computer and the videos are rendered here with Remotion; nothing is uploaded, and no account is needed.
//   node make.mjs [site.zip | site folder] [options]      (node make.mjs --help)
//   node make.mjs [site] --studio                         the videos in Remotion's Studio, to watch and render there
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELP, parseCli } from './lib/args.mjs';
import { findBrowser } from './lib/browser.mjs';
import { captureDecision } from './lib/cache.mjs';
import { DEVICES, firstScreen, launch, openPage, shootDevice, shootTour } from './lib/capture.mjs';
import { DEVICE, deviceScreens, deviceYaw, LAPTOP, laptopOpening } from './lib/device.mjs';
import { LAPTOP_SHOT } from './src/geometry.js';
import { chooseStops, hookLines, shownUrl, TIMING, tourPlan, tourWords } from './lib/plan.mjs';
import { previewPage } from './lib/preview.mjs';
import { findProduct, measureBounds, productMarks } from './lib/product.mjs';
import { frameName } from '../../src/render/film.js';
import { coverFrame, previewFrames, videoList } from './lib/props.mjs';
import { checkRemotion } from './lib/remotion.mjs';
import { bundleVideos, composition, openRenderer, renderCover, renderGif, renderVideo, renderWebp } from './lib/render.mjs';
import { ANIM, animScale } from './lib/anim.mjs';
import { sampleParts } from './lib/sample.mjs';
import { serve } from './lib/serve.mjs';
import { newestExport, openSite } from './lib/site.mjs';
import { runStudio, studioNote } from './lib/studio.mjs';
import { FORMATS } from './src/formats.js';
import { FPS } from './src/timeline.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const REPO = join(ROOT, '../..');
const VERSION = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version;
async function treeFiles(dir, prefix = '') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${prefix}${entry.name}`;
    if (entry.isDirectory()) files.push(...await treeFiles(join(dir, entry.name), `${path}/`));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

// Hash the capture tools and device page, plus all of the repo's src/ and vendored vendor/three/.
// Device photographs render with those trees, so any change there must remake kept photographs.
const CODE = createHash('sha256');
for (const f of ['lib/browser.mjs', 'lib/capture.mjs', 'lib/device.mjs', 'lib/plan.mjs', 'src/geometry.js', 'src/timeline.js']) CODE.update(await readFile(join(ROOT, f)));
CODE.update(await readFile(join(REPO, 'device.html')));
for (const tree of ['src', 'vendor/three']) {
  for (const path of (await treeFiles(join(REPO, tree))).sort()) {
    CODE.update(`${tree}/${path}\0`).update(await readFile(join(REPO, tree, path)));
  }
}
const CODE_HASH = CODE.digest('hex').slice(0, 16);

/** How long since `t0`, for the person waiting. */
const took = (t0) => {
  const s = Math.round((Date.now() - t0) / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
};

/** Prints a task's progress every 10%. */
function meter(say, label) {
  let shown = -1;
  return (done, total) => {
    const step = Math.floor((done / total) * 10);
    if (step !== shown) { shown = step; say(`  ${label}: ${Math.round((done / total) * 100)}%`); }
  };
}

/** The parts of the site that still have sample copy (the composer's own rule), by name. */
const sampleIn = (info) => sampleParts([{ name: 'the page title', text: info.title }, { name: 'the page description', text: info.description },
  ...info.device.sections.filter((s) => s.type !== 'header' || s.text).map((s) => ({ name: `${s.type} (${s.uid})`, text: s.text }))]);

function refuseSample(parts) {
  return new Error([
    `The site still has sample copy, in: ${parts.slice(0, 8).join(', ')}${parts.length > 8 ? ` and ${parts.length - 8} more` : ''}.`,
    'Replace it in the composer and export the site again. To see what the videos will look like first, run again',
    'with --sample: every frame then says "Sample content", and those videos are not for publishing.',
  ].join('\n'));
}

const NO_PRODUCT = ['This site has no product film. In the composer, give a 3D scroll story a film under "What the scroll moves"',
  '(or make one in the film studio), and export the site again.'].join('\n');

/** The part of its frames the product uses, per shape, measured once and kept beside the photographs. */
async function productBounds({ product, server, capDir, browserPath }) {
  const file = join(capDir, 'product.json'), { film } = product, picks = productMarks(film, product.chapters), key = `${product.dir}:${picks}`;
  try { const kept = JSON.parse(await readFile(file, 'utf8')); if (kept.key === key) return kept.bounds; } catch { /* not measured yet */ }
  const browser = await launch(browserPath), bounds = {};
  try {
    const page = await browser.newPage();
    await page.goto(`${server.url}site/${product.dir}film.json`);
    for (const set of Object.keys(film.sets)) bounds[set] = await page.evaluate(measureBounds, picks.map((f) => `${server.url}site/${product.dir}${frameName(film, set, f)}`));
  } finally { await browser.close(); }
  await writeFile(file, JSON.stringify({ key, bounds }));
  return bounds;
}

/** Photograph only the 3D phone, using the phone tour's existing screens and holds. */
async function photographDevice(browser, { server, capDir, say }, meta) {
  const phone = meta.tours.phone;
  const yaw = deviceYaw({ frames: phone.files, holds: phone.plan.holds }, DEVICE, meta.info.look.dir === 'rtl');
  const screens = deviceScreens(phone.files.map((f) => `${server.url}${phone.dir}${f}`), phone.plan.cuts);
  say(`Photographing the 3D phone: ${yaw.length} frames`);
  const t0 = Date.now();
  const r = await shootDevice(browser, `${server.url}device.html`, yaw, screens, join(capDir, 'device'), { onFrame: meter(say, 'phone') });
  say(`  photographed in ${took(t0)}`);
  meta.problems = [...meta.problems.filter((p) => !p.startsWith('device: ')), ...r.problems.map((p) => `device: ${p}`)];
  meta.tours.device = { dir: 'capture/device/', files: r.files, plan: phone.plan };
}

/** Photograph only the 3D laptop (D-074): its lid opening, then the computer tour on its screen. */
async function photographLaptop(browser, { server, capDir, say }, meta) {
  const desk = meta.tours.desktop;
  const yaw = deviceYaw({ frames: desk.files, holds: desk.plan.holds }, LAPTOP, meta.info.look.dir === 'rtl');
  const screens = deviceScreens(desk.files.map((f) => `${server.url}${desk.dir}${f}`), desk.plan.cuts);
  const opening = laptopOpening(yaw[0]);
  const all = [...opening.map((o) => ({ screen: screens[0].screen, lid: o.lid })), ...screens.map((s) => ({ ...s, lid: 1 }))];
  say(`Photographing the 3D laptop: ${all.length} frames`);
  const t0 = Date.now();
  const r = await shootDevice(browser, `${server.url}device.html`, [...opening.map((o) => o.yaw), ...yaw], all, join(capDir, 'laptop'),
    { onFrame: meter(say, 'laptop'), shot: LAPTOP_SHOT, query: `&device=laptop&sway=${LAPTOP_SHOT.turn}` });
  say(`  photographed in ${took(t0)}`);
  meta.problems = [...meta.problems.filter((p) => !p.startsWith('laptop: ')), ...r.problems.map((p) => `laptop: ${p}`)];
  meta.tours.laptop = { dir: 'capture/laptop/', opening: r.files.slice(0, opening.length), files: r.files.slice(opening.length), plan: desk.plan };
}
const MODELS = { device: photographDevice, laptop: photographLaptop };

async function keepPhotographs(capDir, meta) {
  meta.made = new Date().toISOString();
  await writeFile(join(capDir, 'meta.json'), JSON.stringify(meta));
  return meta;
}

/** Photograph the site: on the phone its tour or its first screen, and on the computer its tour, as `need` says. */
async function photograph({ o, need, server, capDir, browserPath, key, say }) {
  await rm(capDir, { recursive: true, force: true });
  await mkdir(capDir, { recursive: true });
  const phoneTour = need.phone === 2;
  const devices = [...(need.phone ? ['phone'] : []), ...(need.desktop ? ['desktop'] : [])];
  const browser = await launch(browserPath);
  try {
    const url = `${server.url}site/index.html`, tours = {}, problems = [];
    let info = null, stops = null;
    for (const dev of devices) {
      const d = DEVICES[dev];
      say(`Opening the site on a ${dev === 'phone' ? 'phone' : 'computer'} screen (${d.w} x ${d.h})`);
      const s = await openPage(browser, url, dev);
      problems.push(...s.problems.map((p) => `${dev}: ${p}`));
      if (!info) {
        info = { ...s.info, device: s.device };
        const parts = sampleIn(info);
        if (parts.length && !o.sample) throw refuseSample(parts);
        info.sample = parts;
        stops = chooseStops(s.device.sections, { want: o.stops, max: o.maxStops }).map(({ uid, type, heading }) => ({ uid, type, heading }));
        say(`Stops: ${stops.map((x) => x.type).join(', ')}`);
      }
      const dir = join(capDir, dev);
      if (dev === 'phone' && !phoneTour) {
        const r = await firstScreen(s, dir);
        tours.phone = { dir: `capture/${dev}/`, files: r.files, plan: { cuts: [], holds: [] }, words: [] };
      } else {
        const plan = tourPlan(s.device, stops, { ...TIMING, hold: o.seconds });
        say(`Photographing the tour on the ${dev === 'phone' ? 'phone' : 'computer'}: ${plan.frames.length} frames (${(plan.frames.length / FPS).toFixed(1)} s of video)`);
        const t0 = Date.now();
        const r = await shootTour(s, plan, dir, { onFrame: meter(say, 'frames') });
        say(`  photographed in ${took(t0)}`);
        tours[dev] = { dir: `capture/${dev}/`, files: r.files, plan: { cuts: plan.cuts, holds: plan.holds }, words: tourWords(plan, stops, r.chapters) };
      }
      await s.ctx.close();
    }
    // The site's fonts are read from where this tool serves the site, whatever port it has next time.
    info.fonts = info.fonts.map((f) => ({ ...f, path: decodeURIComponent(new URL(f.url).pathname.slice(1)) }));
    const meta = { key, phone: need.phone, desktop: need.desktop, info, stops, tours, problems };
    await keepPhotographs(capDir, meta);
    // The site's photographs are kept first, so a failure with the 3D phone does not cost them.
    for (const [m, shoot] of Object.entries(MODELS)) if (need[m]) { await shoot(browser, { server, capDir, say }, meta); await keepPhotographs(capDir, meta); }
    return meta;
  } finally {
    await browser.close();
  }
}

/**
 * Open the site; photograph it, or take the photographs made earlier of this same export; and serve both on
 * 127.0.0.1 for the videos to read. Returns the videos asked for, with their props. Close `server` when done.
 */
async function prepare(o, say) {
  checkRemotion(ROOT);
  say(`Reading ${o.input}`);
  const site = await openSite(o.input, join(ROOT, '.work'));
  const browser = findBrowser({ browser: o.browser });
  say(`Browser: ${browser.path} (${browser.from})`);
  const capDir = join(site.work, 'capture');
  const key = JSON.stringify({ v: VERSION, code: CODE_HASH, hash: site.hash, stops: o.stops, max: o.maxStops, seconds: o.seconds });
  // The product's film (D-071): needed by the product style and --with-product; "all" leaves that style out without one.
  let product = null;
  if (o.styles.includes('product') || o.withProduct) {
    product = await findProduct(site.site, site.dir);
    if (!product) {
      if (o.withProduct || !o.allStyles) throw new Error(NO_PRODUCT);
      o = { ...o, styles: o.styles.filter((s) => s !== 'product') };
    }
  }
  // What the styles need photographed: the phone tour (2) or first screen (1), the computer and the 3D phone.
  const need = { phone: o.styles.some((s) => s === 'combined' || s === 'phone' || s === 'device') ? 2 : o.styles.includes('kinetic') || o.styles.includes('product') ? 1 : 0, desktop: o.styles.includes('camera') || o.styles.includes('laptop'), device: o.styles.includes('device'), laptop: o.styles.includes('laptop') };
  let meta = null;
  if (!o.fresh) {
    try { meta = JSON.parse(await readFile(join(capDir, 'meta.json'), 'utf8')); } catch { meta = null; }
  }
  const hasFile = (dev, file) => {
    if (basename(file) !== file) return false;
    try { return statSync(join(capDir, dev, file)).isFile(); } catch { return false; }
  };
  const capture = captureDecision(meta, key, need, hasFile);
  const server = await serve({ '/site/': site.dir, '/capture/': capDir, '/src/': join(REPO, 'src'), '/vendor/': join(REPO, 'vendor'), '/device.html': join(REPO, 'device.html') });
  try {
    if (capture === 'all') meta = await photograph({ o, need, server, capDir, browserPath: browser.path, key, say });
    else {
      say('Using the photographs made earlier of this same export (--fresh makes them again).');
      if (meta.info.sample.length && !o.sample) throw refuseSample(meta.info.sample);
      if (capture === 'device') {
        const missing = Object.keys(MODELS).filter((m) => need[m] && captureDecision(meta, key, { ...need, device: false, laptop: false, [m]: true }, hasFile) === 'device');
        for (const m of missing) delete meta.tours[m];
        await writeFile(join(capDir, 'meta.json'), JSON.stringify(meta));
        const b = await launch(browser.path);
        try { for (const m of missing) { await MODELS[m](b, { server, capDir, say }, meta); await keepPhotographs(capDir, meta); } } finally { await b.close(); }
      }
    }
    for (const p of meta.problems.slice(0, 6)) say(`  Note, the site in the browser: ${p}`);
    let productSample = false;
    if (product) {
      const lang = meta.info.look.lang;
      if (lang && lang !== site.site.lang) product = (await findProduct(site.site, site.dir, lang)) || product;
      // The chapters' words are below the first screen, so the page's own check may not have read them.
      const parts = sampleParts([{ name: 'the product film\'s chapters', text: [product.label, ...product.chapters.flatMap((c) => [c.title, c.body])].join(' ') }]);
      if (parts.length && !o.sample) {
        if (o.withProduct || !o.allStyles) throw refuseSample(parts);
        say('Leaving out the product style: its chapters still have sample copy (--sample includes it).');
        o = { ...o, styles: o.styles.filter((s) => s !== 'product') }; product = null;
      } else {
        productSample = parts.length > 0;
        say(`Product film: ${product.film.frames} frames, ${product.chapters.length || product.film.chapters.length} chapters`);
        product = { ...product, bounds: await productBounds({ product, server, capDir, browserPath: browser.path }) };
      }
    }
    const sample = meta.info.sample.length > 0 || productSample, url = shownUrl(site.site.url);
    const hooks = hookLines({ look: meta.info.look, sections: meta.info.device.sections, title: meta.info.title }, o.hooks);
    const common = { site: site.name, formats: o.formats, hooks, info: meta.info, tours: meta.tours, sample, assets: server.url, url };
    const videos = o.styles.flatMap((style) => {
      const withIt = !!product && (style === 'product' || !!o.withProduct);
      // Without a product scene, a video is marked as sample only for what it shows.
      return videoList({ ...common, styles: [style], product: withIt ? product : null, sample: withIt ? sample : meta.info.sample.length > 0 });
    });
    return { site, browser, meta, server, sample, url, videos };
  } catch (e) {
    await server.close();
    throw e;
  }
}

/** The words for the post that goes with the videos: the site's title, its description and its address. */
const writePost = (outDir, info, site) =>
  writeFile(join(outDir, 'post.txt'), `${[info.title, info.description, site.site.url ? String(site.site.url).trim() : ''].filter(Boolean).join('\n\n')}\n`);

/** What to remember about the videos, whoever makes them. */
function remind(say, sample) {
  if (sample) say('These videos show sample content and say so on every frame: they are not for publishing.');
  say("The site in a video belongs to its owner: get the client's OK before you publish it.");
}

/**
 * Make the videos. Returns what was made (also written to video.json in the output folder).
 * @param {ReturnType<typeof parseCli>} o
 */
export async function makeVideos(o, say = (...a) => console.log(...a)) {
  const { site, browser, meta, server, sample, url, videos } = await prepare(o, say);
  try {
    say('Preparing the videos (Remotion bundles the compositions)');
    const serveUrl = await bundleVideos(ROOT, ((m) => (p) => m(p, 100))(meter(say, 'bundle')));
    const outDir = resolve(o.out || join(ROOT, 'out', site.name));
    await mkdir(outDir, { recursive: true });
    const made = [];
    const renderer = await openRenderer(browser.path);
    const outputs = o.outputs || ['mp4'];
    let encoder = null, encoderPage = null;
    try {
      for (const { name: base, style, format, props } of videos) {
        const comp = await composition(serveUrl, props, browser.path, renderer);
        const seconds = comp.durationInFrames / FPS;
        if (FORMATS[format].maxSeconds && seconds > FORMATS[format].maxSeconds) say(`  Note: ${base} is ${seconds.toFixed(1)} s, longer than ${FORMATS[format].label} takes (${FORMATS[format].maxSeconds} s).`);
        const video = { style, format, hook: props.hook ? props.hook.text : null, width: Math.round(comp.width * o.scale), height: Math.round(comp.height * o.scale),
          fps: FPS, frames: comp.durationInFrames, seconds: Number(seconds.toFixed(2)) };
        if (o.preview) {
          say(`A quick look at ${base}: ${seconds.toFixed(1)} s`);
          video.stills = [];
          for (const frame of previewFrames(props)) {
            const file = `${base}-${String(frame).padStart(4, '0')}.png`;
            await renderCover({ serveUrl, comp, props, out: join(outDir, file), frame, browserExecutable: browser.path, renderer, scale: o.scale });
            video.stills.push({ file, second: Number((frame / FPS).toFixed(2)) });
          }
          made.push({ name: base, ...video });
          continue;
        }
        const cover = join(outDir, `${base}.png`);
        const job = { serveUrl, comp, props, browserExecutable: browser.path, renderer, concurrency: o.concurrency };
        const progress = () => ((m) => (p) => m(Math.min(1, p), 1))(meter(say, 'frames'));
        const files = [];
        for (const kind of outputs) {
          const file = `${base}.${kind}`, out = join(outDir, file), t0 = Date.now();
          if (kind === 'mp4') {
            say(`Rendering ${file}: ${seconds.toFixed(1)} s, ${video.width} x ${video.height}`);
            await renderVideo({ ...job, out, scale: o.scale, onProgress: progress() });
            files.push({ kind, file, width: video.width, height: video.height, fps: FPS, bytes: (await stat(out)).size });
          } else {
            const scale = animScale(kind, comp.width, comp.height, o.scale), width = Math.round(comp.width * scale), height = Math.round(comp.height * scale);
            say(`Rendering ${file}: ${seconds.toFixed(1)} s, ${width} x ${height}`);
            if (kind === 'gif') await renderGif({ ...job, out, scale, onProgress: progress() });
            else {
              if (!encoder) { encoder = await launch(browser.path); encoderPage = await encoder.newPage(); }
              await renderWebp({ ...job, out, scale, page: encoderPage, onProgress: progress() });
            }
            const bytes = (await stat(out)).size;
            files.push({ kind, file, width, height, fps: FPS / ANIM.every, bytes });
            if (bytes > ANIM.warnBytes[kind]) say(`  Note: ${file} is ${(bytes / 2 ** 20).toFixed(1)} MB, heavy for a message. Fewer stops (--max-stops) or a shorter rest (--seconds) make it lighter.`);
          }
          say(`  rendered in ${took(t0)}`);
        }
        await renderCover({ serveUrl, comp, props, out: cover, frame: coverFrame(props), browserExecutable: browser.path, renderer, scale: o.scale });
        const [main] = files;
        made.push({ name: base, file: main.file, cover: `${base}.png`, ...video, width: main.width, height: main.height, fps: main.fps, bytes: main.bytes,
          ...(outputs.some((k) => k !== 'mp4') ? { files } : {}) });
      }
    } finally {
      if (encoder) await encoder.close();
      await renderer.close({ silent: true }).catch(() => {});
    }
    const info = meta.info;
    await writePost(outDir, info, site);
    const summary = { tool: `form-video ${VERSION}`, made: new Date().toISOString(), site: { name: site.name, title: info.title, url: url || null, export: site.hash },
      sample, preview: o.preview, stops: meta.stops, photographed: meta.made, videos: made, problems: meta.problems };
    await writeFile(join(outDir, 'video.json'), `${JSON.stringify(summary, null, 2)}\n`);
    if (o.preview) {
      await writeFile(join(outDir, 'preview.html'), previewPage(summary));
      say(`\nDone: a quick look at ${made.length} video${made.length === 1 ? '' : 's'}, in ${join(outDir, 'preview.html')}`);
      say('Nothing was rendered as video: run again without --preview to make them.');
    } else {
      say(`\nDone: ${made.length} video${made.length === 1 ? '' : 's'} in ${outDir}`);
      for (const v of made) for (const f of v.files || [v]) say(`  ${f.file}  ${v.seconds} s, ${f.width} x ${f.height}, ${(f.bytes / 2 ** 20).toFixed(1)} MB`);
    }
    remind(say, sample);
    return summary;
  } finally {
    await server.close();
  }
}

/**
 * Open the videos in Remotion's Studio (lib/studio.mjs), to watch them and render them there; the photographs stay
 * served until it is closed. Resolves then, with how it ended.
 * @param {ReturnType<typeof parseCli>} o
 */
export async function openStudio(o, say = (...a) => console.log(...a)) {
  const { site, browser, meta, server, sample, videos } = await prepare(o, say);
  try {
    // The Studio renders where make.mjs would (the videos' defaultOutName): out/<site>/ here.
    const outDir = join(ROOT, 'out', site.name);
    await mkdir(outDir, { recursive: true });
    await writePost(outDir, meta.info, site);
    const propsFile = join(site.work, 'studio.json');
    await writeFile(propsFile, JSON.stringify({ videos: videos.map(({ id, style, props }) => ({ id, style, props })) }));
    say(`\n${videos.length} video${videos.length === 1 ? '' : 's'} of ${site.name}. ${studioNote(outDir)}`);
    remind(say, sample);
    say('');
    const { done } = runStudio({ root: ROOT, propsFile, browser: browser.path, open: o.open });
    const end = await done;
    say('\nThe Studio is closed.');
    return end;
  } finally {
    await server.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const o = parseCli(process.argv.slice(2));
    if (o.help) console.log(HELP);
    else {
      if (!o.input) {
        // No site given (as when studio.cmd is double-clicked): the newest export in the Downloads folder.
        const downloads = join(homedir(), 'Downloads');
        o.input = await newestExport(downloads);
        if (!o.input) {
          throw new Error([`No site was given, and there is no studio-site*.zip in ${downloads}.`,
            'Export the site in the composer ("Export site"), or give its ZIP or its folder: on studio.cmd, drop it on the file.'].join('\n'));
        }
      }
      if (o.studio) {
        // A Studio closed with Ctrl+C (130, or Windows' STATUS_CONTROL_C_EXIT) ended as it should: studio.cmd then
        // closes its window. Otherwise the window stays open, to show what went wrong.
        const { code, signal } = await openStudio(o);
        const ctrlC = code === 130 || code === 0xc000013a || signal === 'SIGINT';
        if (!ctrlC && (code || signal)) process.exitCode = code || 1;
      } else await makeVideos(o);
    }
  } catch (e) {
    console.error(`\n${e && e.message ? e.message : e}`);
    process.exitCode = 1;
  }
}
