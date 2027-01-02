#!/usr/bin/env node
// Promo videos of a site exported by the FORM composer (D-066). The site is photographed in a browser on this
// computer and the videos are rendered here with Remotion; nothing is uploaded, and no account is needed.
//   node make.mjs [site.zip | site folder] [options]      (node make.mjs --help)
//   node make.mjs --reel a.zip b.zip [options]            one portfolio reel of several sites (D-078)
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
import { joinEnd, joinPlans, pagePlan, pageStops, pickPages, sitePages, stopsOn } from './lib/pages.mjs';
import { chooseStops, hookLines, shownUrl, TIMING, tourPlan, tourWords } from './lib/plan.mjs';
import { previewPage } from './lib/preview.mjs';
import { findProduct, measureBounds, productMarks } from './lib/product.mjs';
import { frameName } from '../../src/render/film.js';
import { coverFrame, previewFrames, videoList } from './lib/props.mjs';
import { reelFolder, reelLang, reelList, reelName, reelPlan, reelPost, reelStops, REEL_TIMING } from './lib/reel.mjs';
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
for (const f of ['lib/browser.mjs', 'lib/capture.mjs', 'lib/device.mjs', 'lib/plan.mjs', 'lib/pages.mjs', 'lib/reel.mjs', 'src/geometry.js', 'src/timeline.js']) CODE.update(await readFile(join(ROOT, f)));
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

function refuseSample(parts, who = 'The site') {
  return new Error([
    `${who} still has sample copy, in: ${parts.slice(0, 8).join(', ')}${parts.length > 8 ? ` and ${parts.length - 8} more` : ''}.`,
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
  const opening = meta.stretch ? [] : laptopOpening(yaw[0]); // in a reel the laptop arrives open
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

const screenOf = (dev) => (dev === 'phone' ? 'phone' : 'computer');

/**
 * Photograph a tour through several pages (D-078). The home page gives the look, the opening line and the closing
 * card, also when the tour leaves it out.
 */
async function photographPages(browser, { o, need, server, capDir, say, pages, site }) {
  const tours = {}, problems = [], t = { ...TIMING, hold: o.seconds };
  const devices = [...(need.phone ? ['phone'] : []), ...(need.desktop ? ['desktop'] : [])];
  let info = null, stops = null;
  for (const dev of devices) {
    // One page is open at a time: what is read from each is kept, and a page is opened again to be photographed.
    const d = DEVICES[dev], read = new Map();
    const visit = async (p) => {
      if (!read.has(p.id)) say(`Opening ${p.file} on a ${screenOf(dev)} screen (${d.w} x ${d.h})`);
      const s = await openPage(browser, `${server.url}site/${p.file}`, dev);
      if (!read.has(p.id)) { problems.push(...s.problems.map((x) => `${dev}, ${p.file}: ${x}`)); read.set(p.id, { info: s.info, device: s.device }); }
      return s;
    };
    const homePage = sitePages(site.site)[0];
    let home = await visit(homePage);
    const named = sitePages(site.site, home.info.look.lang), chosen = pages.map((p) => named.find((x) => x.id === p.id));
    const touring = !(dev === 'phone' && need.phone !== 2);
    if (!info) {
      for (const p of chosen) if (!p.home) await (await visit(p)).ctx.close();
      info = { ...home.info, device: home.device };
      const seen = chosen.filter((p) => !p.home).map((p) => ({ p, s: read.get(p.id) }));
      const parts = [...sampleIn(info), ...seen.flatMap(({ p, s }) => sampleParts([{ name: `${p.id}: the page title`, text: s.info.title }, { name: `${p.id}: the page description`, text: s.info.description },
        ...s.device.sections.filter((x) => x.type !== 'header' && x.type !== 'footer').map((x) => ({ name: `${p.id}: ${x.type} (${x.uid})`, text: x.text }))]))];
      if (parts.length && !o.sample) throw refuseSample(parts);
      info.sample = parts;
      info.end = joinEnd(info.end, seen.map(({ s }) => s.info.end));
      stops = pageStops(chosen.map((page) => ({ page, device: read.get(page.id).device })), { want: o.stops, max: o.maxGiven ? o.maxStops : null });
      if (!stops.length) throw new Error('The pages chosen have nothing for the tour to stop at.');
      const left = chosen.filter((p) => !stops.some((s) => s.page === p.id));
      say(`Stops: ${stops.map((x) => `${x.page}/${x.type}`).join(', ')}`);
      if (left.length && !o.stops.length) say(`  Left out, with nothing to stop at: ${left.map((p) => p.id).join(', ')}`);
    }
    const dir = join(capDir, dev);
    if (!touring) {
      const r = await firstScreen(home, dir);
      tours.phone = { dir: `capture/${dev}/`, files: r.files, plan: { cuts: [], holds: [] }, words: [] };
    } else {
      const parts = chosen.map((page) => ({ page, stops: stops.filter((s) => s.page === page.id) })).filter((x) => x.stops.length);
      const files = [], t0 = Date.now();
      say(`Photographing the tour of ${parts.length} page${parts.length === 1 ? '' : 's'} on the ${screenOf(dev)}`);
      for (const [i, x] of parts.entries()) {
        if (home && !x.page.home) { await home.ctx.close(); home = null; }
        const s = home || await visit(x.page);
        home = null;
        x.stops = stopsOn(s.device, x.stops);
        x.plan = pagePlan(s.device, x.stops, t, i === 0);
        const r = await shootTour(s, x.plan, dir, { start: files.length, keep: i > 0, onFrame: meter(say, x.page.id) });
        files.push(...r.files); x.chapters = r.chapters;
        await s.ctx.close();
      }
      const j = joinPlans(parts);
      say(`  ${j.frames} frames (${(j.frames / FPS).toFixed(1)} s of video) photographed in ${took(t0)}`);
      tours[dev] = { dir: `capture/${dev}/`, files, plan: { cuts: j.cuts, holds: j.holds, turns: j.turns, pages: j.pages }, words: j.words };
    }
    if (home) await home.ctx.close();
  }
  return { info, stops, tours, problems };
}

/** Photograph the site: on the phone its tour or its first screen, and on the computer its tour, as `need` says. */
async function photograph({ o, need, server, capDir, browserPath, key, say, pages = null, site = null, stretch = false }) {
  await rm(capDir, { recursive: true, force: true });
  await mkdir(capDir, { recursive: true });
  const phoneTour = need.phone === 2;
  const devices = [...(need.phone ? ['phone'] : []), ...(need.desktop ? ['desktop'] : [])];
  const browser = await launch(browserPath);
  try {
    const url = `${server.url}site/index.html`;
    let { tours, problems, info, stops } = pages ? await photographPages(browser, { o, need, server, capDir, say, pages, site }) : { tours: {}, problems: [], info: null, stops: null };
    for (const dev of pages ? [] : devices) {
      const d = DEVICES[dev];
      say(`Opening the site on a ${dev === 'phone' ? 'phone' : 'computer'} screen (${d.w} x ${d.h})`);
      const s = await openPage(browser, url, dev);
      problems.push(...s.problems.map((p) => `${dev}: ${p}`));
      if (!info) {
        info = { ...s.info, device: s.device };
        const parts = sampleIn(info);
        if (parts.length && !o.sample) throw refuseSample(parts, stretch ? `${o.input}: the site` : undefined);
        info.sample = parts;
        stops = (stretch ? reelStops(s.device.sections, o.maxStops) : chooseStops(s.device.sections, { want: o.stops, max: o.maxStops })).map(({ uid, type, heading }) => ({ uid, type, heading }));
        say(`Stops: ${stops.map((x) => x.type).join(', ')}`);
      }
      const dir = join(capDir, dev);
      if (dev === 'phone' && !phoneTour) {
        const r = await firstScreen(s, dir);
        tours.phone = { dir: `capture/${dev}/`, files: r.files, plan: { cuts: [], holds: [] }, words: [] };
      } else {
        const plan = stretch ? reelPlan(s.device, stops, { ...REEL_TIMING, hold: o.seconds }) : tourPlan(s.device, stops, { ...TIMING, hold: o.seconds });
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
    const meta = { key, phone: need.phone, desktop: need.desktop, info, stops, tours, problems, ...(stretch ? { stretch } : {}) };
    await keepPhotographs(capDir, meta);
    // The site's photographs are kept first, so a failure with the 3D phone does not cost them.
    for (const [m, shoot] of Object.entries(MODELS)) if (need[m]) { await shoot(browser, { server, capDir, say }, meta); await keepPhotographs(capDir, meta); }
    return meta;
  } finally {
    await browser.close();
  }
}

/** The photographs of one site: those made earlier when they hold what `need` asks for, else new ones. */
async function captured({ o, need, server, capDir, browser, key, say }, how = {}) {
  let meta = null;
  if (!o.fresh) {
    try { meta = JSON.parse(await readFile(join(capDir, 'meta.json'), 'utf8')); } catch { meta = null; }
  }
  const hasFile = (dev, file) => {
    if (basename(file) !== file) return false;
    try { return statSync(join(capDir, dev, file)).isFile(); } catch { return false; }
  };
  const capture = captureDecision(meta, key, need, hasFile);
  if (capture === 'all') meta = await photograph({ o, need, server, capDir, browserPath: browser.path, key, say, ...how });
  else {
    say('Using the photographs made earlier of this same export (--fresh makes them again).');
    if (meta.info.sample.length && !o.sample) throw refuseSample(meta.info.sample, how.stretch ? `${o.input}: the site` : undefined);
    if (capture === 'device') {
      const missing = Object.keys(MODELS).filter((m) => need[m] && captureDecision(meta, key, { ...need, device: false, laptop: false, [m]: true }, hasFile) === 'device');
      for (const m of missing) delete meta.tours[m];
      await writeFile(join(capDir, 'meta.json'), JSON.stringify(meta));
      const b = await launch(browser.path);
      try { for (const m of missing) { await MODELS[m](b, { server, capDir, say }, meta); await keepPhotographs(capDir, meta); } } finally { await b.close(); }
    }
  }
  return meta;
}
/** The fonts whose files the export holds. A style's list of fonts may name a spare one that is not shipped. */
const shippedFonts = (site, fonts) => fonts.filter((f) => {
  if (!f.path.startsWith('site/')) return true;
  try { return statSync(join(site.dir, ...f.path.slice(5).split('/'))).isFile(); } catch { return false; }
});
const mountsOf = (site, capDir) => ({ '/site/': site.dir, '/capture/': capDir, '/src/': join(REPO, 'src'), '/vendor/': join(REPO, 'vendor'), '/device.html': join(REPO, 'device.html') });
// What the styles need photographed: the phone tour (2) or first screen (1), the computer and the 3D phone.
const needOf = (styles) => ({ phone: styles.some((s) => s === 'combined' || s === 'phone' || s === 'device') ? 2 : styles.includes('kinetic') || styles.includes('product') ? 1 : 0, desktop: styles.includes('camera') || styles.includes('laptop'), device: styles.includes('device'), laptop: styles.includes('laptop') });

/** One portfolio reel of several sites (D-078): each site photographed by itself, then all served together. */
async function prepareReel(o, say) {
  checkRemotion(ROOT);
  const browser = findBrowser({ browser: o.browser });
  say(`Browser: ${browser.path} (${browser.from})`);
  const taken = new Set(), sites = [];
  for (const input of o.reel.inputs) {
    say(`Reading ${input}`);
    const site = await openSite(input, join(ROOT, '.work'), taken);
    const twin = sites.find((s) => s.hash === site.hash);
    if (twin) throw new Error(`${input} is the same site as ${twin.input}. Give each site once.`);
    sites.push({ ...site, input, capDir: join(site.work, 'reel-capture') });
  }
  const need = needOf(o.styles);
  for (const [i, site] of sites.entries()) {
    say(`\nSite ${i + 1} of ${sites.length}: ${site.name}`);
    // Kept apart from a single site's photographs, so neither replaces the other.
    const key = JSON.stringify({ v: VERSION, code: CODE_HASH, hash: site.hash, reel: true, max: o.maxStops, seconds: o.seconds });
    const own = await serve(mountsOf(site, site.capDir));
    try { site.meta = await captured({ o: { ...o, input: site.input }, need, server: own, capDir: site.capDir, browser, key, say }, { stretch: true }); } finally { await own.close(); }
    for (const p of site.meta.problems.slice(0, 6)) say(`  Note, the site in the browser: ${p}`);
    site.meta.info.fonts = shippedFonts(site, site.meta.info.fonts);
  }
  say('');
  const mounts = { '/vendor/fonts/': join(REPO, 'vendor', 'fonts') };
  sites.forEach((s, i) => { mounts[`/s${i}/site/`] = s.dir; mounts[`/s${i}/capture/`] = s.capDir; });
  const server = await serve(mounts);
  try {
    const r = o.reel, lang = reelLang(sites.map((s) => s.meta.info.look.lang), r.lang), sample = sites.some((s) => s.meta.info.sample.length > 0);
    const name = reelFolder(r.brand, sites.map((s) => s.hash)), work = join(ROOT, '.work', '.reels', name);
    await mkdir(work, { recursive: true });
    const parts = sites.map((s, i) => ({ name: reelName(s.site, s.meta.info) || s.name, url: shownUrl(s.site.url), info: s.meta.info, tours: s.meta.tours, at: `s${i}/` }));
    const videos = reelList({ site: name, styles: o.styles, formats: o.formats, ...r, lang, sample, assets: server.url, sites: parts });
    const props = videos[0].props;
    if (!r.brand && !r.contact) say('Note: the closing card has no name or contact of yours. Add them with --brand and --contact.');
    if (r.accent && props.look.accent !== r.accent) say(`Note: ${r.accent} is too dark on the reel's ground, so ${props.look.accent} is used.`);
    const meta = { info: { title: props.title }, made: sites.map((s) => s.meta.made).sort().pop(),
      stops: sites.flatMap((s) => s.meta.stops.map((x) => ({ ...x, site: s.name }))), problems: sites.flatMap((s) => s.meta.problems.map((p) => `${s.name}: ${p}`)) };
    const reel = { lang, sites: sites.map((s, i) => ({ name: s.name, shown: parts[i].name, url: parts[i].url || null, export: s.hash, sample: s.meta.info.sample.length > 0 })) };
    return { site: { name, work, hash: null, site: {} }, browser, meta, server, sample, url: '', videos, reel, post: reelPost(props, r.contact) };
  } catch (e) {
    await server.close();
    throw e;
  }
}

/**
 * Open the site; photograph it, or take the photographs made earlier of this same export; and serve both on
 * 127.0.0.1 for the videos to read. Returns the videos asked for, with their props. Close `server` when done.
 */
async function prepare(o, say) {
  if (o.reel) return prepareReel(o, say);
  checkRemotion(ROOT);
  say(`Reading ${o.input}`);
  const site = await openSite(o.input, join(ROOT, '.work'));
  const browser = findBrowser({ browser: o.browser });
  say(`Browser: ${browser.path} (${browser.from})`);
  const capDir = join(site.work, 'capture');
  // The pages the tour goes through (D-078); without --pages, the home page.
  const pages = o.pages && o.pages.length ? pickPages(site.site, o.pages) : null;
  if (pages) for (const p of pages) if (!(await stat(join(site.dir, p.file)).catch(() => null))) throw new Error(`The site's ${p.file} is missing. Export the site again.`);
  const key = JSON.stringify({ v: VERSION, code: CODE_HASH, hash: site.hash, stops: o.stops, max: pages && !o.maxGiven ? 'pages' : o.maxStops, seconds: o.seconds, ...(pages ? { pages: pages.map((p) => p.id) } : {}) });
  // The product's film (D-071): needed by the product style and --with-product; "all" leaves that style out without one.
  let product = null;
  if (o.styles.includes('product') || o.withProduct) {
    product = await findProduct(site.site, site.dir);
    if (!product) {
      if (o.withProduct || !o.allStyles) throw new Error(NO_PRODUCT);
      o = { ...o, styles: o.styles.filter((s) => s !== 'product') };
    }
  }
  const need = needOf(o.styles);
  const server = await serve(mountsOf(site, capDir));
  try {
    const meta = await captured({ o, need, server, capDir, browser, key, say }, pages ? { pages, site } : {});
    for (const p of meta.problems.slice(0, 6)) say(`  Note, the site in the browser: ${p}`);
    meta.info.fonts = shippedFonts(site, meta.info.fonts);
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
const writePost = (outDir, info, site, post) =>
  writeFile(join(outDir, 'post.txt'), post || `${[info.title, info.description, site.site.url ? String(site.site.url).trim() : ''].filter(Boolean).join('\n\n')}\n`);

/** What to remember about the videos, whoever makes them. */
function remind(say, sample, reel) {
  if (sample) say('These videos show sample content and say so on every frame: they are not for publishing.');
  say(reel ? "Each site in the reel belongs to its owner: get every client's OK before you publish it." : "The site in a video belongs to its owner: get the client's OK before you publish it.");
}

/**
 * Make the videos. Returns what was made (also written to video.json in the output folder).
 * @param {ReturnType<typeof parseCli>} o
 */
export async function makeVideos(o, say = (...a) => console.log(...a)) {
  const { site, browser, meta, server, sample, url, videos, reel, post } = await prepare(o, say);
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
    await writePost(outDir, info, site, post);
    const summary = { tool: `form-video ${VERSION}`, made: new Date().toISOString(), site: { name: site.name, title: info.title, url: url || null, export: site.hash }, ...(reel ? { reel } : {}),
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
    remind(say, sample, reel);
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
  const { site, browser, meta, server, sample, videos, reel, post } = await prepare(o, say);
  try {
    // The Studio renders where make.mjs would (the videos' defaultOutName): out/<site>/ here.
    const outDir = join(ROOT, 'out', site.name);
    await mkdir(outDir, { recursive: true });
    await writePost(outDir, meta.info, site, post);
    const propsFile = join(site.work, 'studio.json');
    await writeFile(propsFile, JSON.stringify({ videos: videos.map(({ id, style, props }) => ({ id, style, props })) }));
    say(`\n${videos.length} video${videos.length === 1 ? '' : 's'} of ${site.name}. ${studioNote(outDir)}`);
    remind(say, sample, reel);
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
