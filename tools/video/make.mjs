#!/usr/bin/env node
// Promo videos of a site exported by the FORM composer (D-066). The site is photographed in a browser on this
// computer and the videos are rendered here with Remotion; nothing is uploaded, and no account is needed.
//   node make.mjs <site.zip | site folder> [options]      (node make.mjs --help)
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELP, parseCli } from './lib/args.mjs';
import { findBrowser } from './lib/browser.mjs';
import { DEVICES, firstScreen, launch, openPage, shootTour } from './lib/capture.mjs';
import { chooseStops, hookLines, shownUrl, TIMING, tourPlan, tourWords } from './lib/plan.mjs';
import { previewPage } from './lib/preview.mjs';
import { coverFrame, previewFrames, promoProps } from './lib/props.mjs';
import { bundleVideos, composition, openRenderer, renderCover, renderVideo } from './lib/render.mjs';
import { sampleParts } from './lib/sample.mjs';
import { serve } from './lib/serve.mjs';
import { openSite } from './lib/site.mjs';
import { FORMATS } from './src/formats.js';
import { FPS } from './src/timeline.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const VERSION = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version;
// Photographs kept from an earlier run are used again only if the code that made them is the same.
const CODE = createHash('sha256');
for (const f of ['lib/capture.mjs', 'lib/plan.mjs', 'src/timeline.js']) CODE.update(await readFile(join(ROOT, f)));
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
    const meta = { key, phone: need.phone, desktop: need.desktop, made: new Date().toISOString(), info, stops, tours, problems };
    await writeFile(join(capDir, 'meta.json'), JSON.stringify(meta));
    return meta;
  } finally {
    await browser.close();
  }
}

/**
 * Make the videos. Returns what was made (also written to video.json in the output folder).
 * @param {ReturnType<typeof parseCli>} o
 */
export async function makeVideos(o, say = (...a) => console.log(...a)) {
  say(`Reading ${o.input}`);
  const site = await openSite(o.input, join(ROOT, '.work'));
  const browser = findBrowser({ browser: o.browser });
  say(`Browser: ${browser.path} (${browser.from})`);
  const capDir = join(site.work, 'capture');
  const key = JSON.stringify({ v: VERSION, code: CODE_HASH, hash: site.hash, stops: o.stops, max: o.maxStops, seconds: o.seconds });
  // What the styles need photographed: on the phone, the tour (2) or only the first screen (1); and the computer.
  const need = { phone: o.styles.some((s) => s === 'combined' || s === 'phone') ? 2 : o.styles.includes('kinetic') ? 1 : 0, desktop: o.styles.includes('camera') };
  let meta = null;
  if (!o.fresh) {
    try { meta = JSON.parse(await readFile(join(capDir, 'meta.json'), 'utf8')); } catch { meta = null; }
    // Photographs of this same export, made the same way, that hold what these styles need (perhaps more).
    if (meta && !(meta.key === key && meta.phone >= need.phone && (meta.desktop || !need.desktop))) meta = null;
  }
  const server = await serve({ '/site/': site.dir, '/capture/': capDir });
  try {
    if (meta) {
      say('Using the photographs made earlier of this same export (--fresh makes them again).');
      if (meta.info.sample.length && !o.sample) throw refuseSample(meta.info.sample);
    } else meta = await photograph({ o, need, server, capDir, browserPath: browser.path, key, say });
    for (const p of meta.problems.slice(0, 6)) say(`  Note, the site in the browser: ${p}`);
    const sample = meta.info.sample.length > 0;
    const url = shownUrl(site.site.url);
    const hooks = hookLines({ look: meta.info.look, sections: meta.info.device.sections, title: meta.info.title }, o.hooks);
    say('Preparing the videos (Remotion bundles the compositions)');
    const serveUrl = await bundleVideos(ROOT, ((m) => (p) => m(p, 100))(meter(say, 'bundle')));
    const outDir = resolve(o.out || join(ROOT, 'out', site.name));
    await mkdir(outDir, { recursive: true });
    const made = [];
    // Each style in each format; the styles with an opening line once per line (--hooks).
    const jobs = o.styles.flatMap((style) => o.formats.flatMap((format) =>
      (style === 'combined' || style === 'kinetic' ? hooks : [null]).map((hook, h) => ({ style, format, hook, h }))));
    const renderer = await openRenderer(browser.path);
    try {
      for (const { style, format, hook, h } of jobs) {
        const props = promoProps({ style, format, info: meta.info, tours: meta.tours, hook, sample, assets: server.url, url });
        const base = `${site.name}-${style}-${format}${h ? `-hook${h + 1}` : ''}`;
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
        say(`Rendering ${base}.mp4: ${seconds.toFixed(1)} s, ${video.width} x ${video.height}`);
        const out = join(outDir, `${base}.mp4`), cover = join(outDir, `${base}.png`), t0 = Date.now();
        await renderVideo({ serveUrl, comp, props, out, browserExecutable: browser.path, renderer, concurrency: o.concurrency, scale: o.scale, onProgress: ((m) => (p) => m(p, 1))(meter(say, 'frames')) });
        await renderCover({ serveUrl, comp, props, out: cover, frame: coverFrame(props), browserExecutable: browser.path, renderer, scale: o.scale });
        say(`  rendered in ${took(t0)}`);
        made.push({ name: base, file: `${base}.mp4`, cover: `${base}.png`, ...video, bytes: (await stat(out)).size });
      }
    } finally {
      await renderer.close({ silent: true }).catch(() => {});
    }
    const info = meta.info;
    await writeFile(join(outDir, 'post.txt'), `${[info.title, info.description, site.site.url ? String(site.site.url).trim() : ''].filter(Boolean).join('\n\n')}\n`);
    const summary = { tool: `form-video ${VERSION}`, made: new Date().toISOString(), site: { name: site.name, title: info.title, url: url || null, export: site.hash },
      sample, preview: o.preview, stops: meta.stops, photographed: meta.made, videos: made, problems: meta.problems };
    await writeFile(join(outDir, 'video.json'), `${JSON.stringify(summary, null, 2)}\n`);
    if (o.preview) {
      await writeFile(join(outDir, 'preview.html'), previewPage(summary));
      say(`\nDone: a quick look at ${made.length} video${made.length === 1 ? '' : 's'}, in ${join(outDir, 'preview.html')}`);
      say('Nothing was rendered as video: run again without --preview to make them.');
    } else {
      say(`\nDone: ${made.length} video${made.length === 1 ? '' : 's'} in ${outDir}`);
      for (const v of made) say(`  ${v.file}  ${v.seconds} s, ${v.width} x ${v.height}, ${(v.bytes / 2 ** 20).toFixed(1)} MB`);
    }
    if (sample) say('These videos show sample content and say so on every frame: they are not for publishing.');
    say("The site in a video belongs to its owner: get the client's OK before you publish it.");
    return summary;
  } finally {
    await server.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const o = parseCli(process.argv.slice(2));
    if (o.help) console.log(HELP); else await makeVideos(o);
  } catch (e) {
    console.error(`\n${e && e.message ? e.message : e}`);
    process.exitCode = 1;
  }
}
