// A tour through several pages, and a portfolio reel of several sites (D-078).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseCli } from '../lib/args.mjs';
import { joinEnd, joinPlans, pagePlan, pageStops, pickPages, shareStops, sitePages, stopsOn } from '../lib/pages.mjs';
import { TIMING } from '../lib/plan.mjs';
import { coverFrame, previewFrames, promoProps } from '../lib/props.mjs';
import { contacts, REEL_LOOK, REEL_TIMING, reelFolder, reelLang, reelList, reelName, reelPlan, reelPost, reelProps, reelStops } from '../lib/reel.mjs';
import { openSite } from '../lib/site.mjs';
import { FORMAT_NAMES, insideSafe } from '../src/formats.js';
import { geometry, reelAreas, reelStage, wallTiles } from '../src/geometry.js';
import { hookFrames, REEL_END, REEL_STYLES, scenes, WIPE } from '../src/timeline.js';

const device = (rows) => {
  let y = 0;
  const sections = rows.map(([uid, type, height, heading = '', chapters = 0], index) => { const s = { index, uid, type, top: y, height, heading, text: heading, chapters }; y += height; return s; });
  return { name: 'phone', h: 844, height: y, header: 80, sections };
};
const HOME = device([['h', 'header', 80], ['a', 'hero3d', 800, 'Fresh bread daily'], ['b', 'features', 900, 'What we bake'], ['c', 'cta', 500, 'Order now'], ['f', 'footer', 120]]);
const ABOUT = device([['h', 'header', 80], ['#1', 'pagehead', 120, 'About'], ['d', 'text', 700, 'Who we are'], ['e', 'gallery', 900, 'Our ovens'], ['q', 'quote', 500, 'A customer'], ['f', 'footer', 120]]);
const SHORT = device([['h', 'header', 80], ['#1', 'pagehead', 120, 'Contact'], ['k', 'contact', 500, 'Find us'], ['f', 'footer', 120]]);
const secs = (d) => d.sections.filter((s) => !['header', 'footer', 'pagehead'].includes(s.type)).map(({ uid, type }) => ({ uid, type }));
const SITE = { lang: 'en', sections: secs(HOME), pages: [
  { uid: 'p1', slug: 'about', name: { en: 'About', he: 'אודות' }, sections: secs(ABOUT) },
  { uid: 'p2', slug: 'contact', name: { en: 'Contact' }, sections: secs(SHORT) },
  { uid: 'p3', slug: 'accessibility', name: { en: 'Accessibility' }, sections: [{ uid: 'x', type: 'access' }] },
  { uid: 'p4', slug: '../evil', name: { en: 'Evil' }, sections: secs(SHORT) },
] };
const [home, about, contact] = sitePages(SITE);
const VISITS = [{ page: home, device: HOME }, { page: about, device: ABOUT }, { page: contact, device: SHORT }];

test('the command line for several pages and for a reel', () => {
  const p = parseCli(['s', '--pages', 'home, about']);
  assert.deepEqual([p.pages, p.maxGiven, p.maxStops], [['home', 'about'], false, 5]);
  assert.deepEqual([parseCli(['s', '--pages', 'all', '--max-stops', '12']).maxStops, parseCli(['s', '--pages', 'all', '--max-stops', '12']).maxGiven], [12, true]);
  assert.equal('pages' in parseCli(['s']), false);
  const r = parseCli(['--reel', 'a.zip', 'b.zip', '--brand', ' Studio ', '--accent', 'ff8800', '--studio']);
  assert.deepEqual([r.styles, r.maxStops, r.seconds, r.reel.inputs, r.reel.brand, r.reel.accent], [['combined'], 2, REEL_TIMING.hold, ['a.zip', 'b.zip'], 'Studio', '#ff8800']);
  assert.deepEqual(parseCli(['--reel', 'a', 'b', '--style', 'all']).styles, REEL_STYLES);
  assert.throws(() => parseCli(['a', 'b']), /add --reel/);
  assert.throws(() => parseCli(['--reel', 'a']), /--reel takes 2 to 10 sites/);
  assert.throws(() => parseCli(['--reel', ...Array.from({ length: 11 }, (_, i) => `s${i}`)]), /--reel takes/);
  assert.throws(() => parseCli(['a', '--brand', 'x']), /--brand is for a reel/);
  for (const [args, re] of [[['--style', 'kinetic'], /--style/], [['--pages', 'all'], /--pages is for a video of one site/], [['--stops', 'cta'], /--stops/], [['--with-product'], /--with-product/],
    [['--accent', 'red'], /--accent/], [['--lang', 'fr'], /--lang/], [['--title', 'x'.repeat(80)], /--title takes up to 72/], [['--max-stops', '6'], /--max-stops/]]) {
    assert.throws(() => parseCli(['--reel', 'a', 'b', ...args]), re, args.join(' '));
  }
});

test('pages: "all" leaves out pages with nothing to show; named pages keep their order; an unknown one lists the pages', () => {
  assert.deepEqual(sitePages(SITE).map((p) => p.file), ['index.html', 'about.html', 'contact.html', 'accessibility.html']);
  assert.deepEqual(pickPages(SITE, ['all']).map((p) => p.id), ['home', 'about', 'contact']);
  assert.deepEqual(pickPages(SITE, ['contact.html', 'אודות', 'index', 'about']).map((p) => p.id), ['contact', 'about', 'home']);
  assert.equal(sitePages(SITE, 'he')[1].name, 'אודות');
  assert.throws(() => pickPages(SITE, ['shop']), /"shop" is not a page.*about \(About\)/);
  assert.throws(() => pickPages({ sections: [] }, ['all']), /only its home page/);
});

test('pages share the stops: one each at least, and an inner page starts at its top under its own name', () => {
  assert.deepEqual(shareStops([5, 1, 3, 0], 6), [3, 1, 2, 0]);
  assert.deepEqual(shareStops([2, 2, 2], 1), [1, 1, 1]);
  const stops = pageStops(VISITS);
  assert.deepEqual(stops.map((s) => `${s.page}/${s.uid}`), ['home/a', 'home/b', 'home/c', 'about/#1', 'about/e', 'contact/#1']);
  assert.deepEqual([stops[3].heading, stops[3].entry, stops[4].heading, stops[4].pageName], ['About', true, 'Our ovens', 'About']);
  assert.deepEqual(pageStops(VISITS, { want: ['gallery', 'cta'] }).map((s) => s.uid), ['c', 'e']);
  assert.throws(() => pageStops(VISITS, { want: ['story'] }), /about: .*gallery \(e\)/);
  // A story right under the page's name is entered directly.
  const told = device([['h', 'header', 80], ['#1', 'pagehead', 120, 'About'], ['s', 'story', 3000, 'Told', 4]]);
  assert.deepEqual(pageStops([{ page: about, device: told }]).map((s) => s.uid), ['s']);
});

test('the pages join into one tour, with a turn where each later page begins', () => {
  const stops = pageStops(VISITS);
  const parts = VISITS.map(({ page, device: d }, i) => { const own = stops.filter((s) => s.page === page.id); return { page, stops: own, plan: pagePlan(d, own, TIMING, i === 0) }; });
  assert.equal(parts[1].plan.frames[0].y, 0);
  assert.equal(stopsOn(ABOUT, parts[1].stops).length, 2);
  assert.equal(stopsOn({ ...ABOUT, h: 2000 }, parts[1].stops).length, 1, 'a taller screen that shows the whole page stops once');
  assert.equal(stopsOn({ ...HOME, h: 4000 }, parts[0].stops).length, 3);
  assert.equal(parts[1].plan.holds[0].to, TIMING.hold * 30, 'no wait for the device on a later page');
  const j = joinPlans(parts), n0 = parts[0].plan.frames.length, n1 = parts[1].plan.frames.length;
  assert.deepEqual(j.turns, [n0, n0 + n1]);
  assert.ok(j.turns.every((t) => j.cuts.includes(t)));
  assert.deepEqual(j.cuts, [...j.cuts].sort((a, b) => a - b));
  assert.equal(j.holds.length, stops.length);
  assert.equal(j.holds.at(-1).to, j.frames);
  assert.deepEqual(j.words.map((w) => [w.stop, w.count, w.tag || '']), [[0, 6, 'Home'], [1, 6, 'Home'], [2, 6, 'Home'], [3, 6, ''], [4, 6, 'About'], [5, 6, '']]);
  assert.deepEqual(joinEnd({ brand: 'B', heading: '', button: '', phone: '', whatsapp: '1' }, [{ brand: 'X', heading: 'Call', button: 'Go', phone: '2', whatsapp: '3' }]),
    { brand: 'B', heading: 'Call', button: 'Go', phone: '2', whatsapp: '1' });
  const tour = { dir: 'capture/desktop/', files: Array(j.frames).fill('0.jpg'), plan: j, words: j.words };
  const props = promoProps({ style: 'camera', format: '16x9', info: INFO, tours: { desktop: tour }, hook: '', sample: false, assets: 'http://x/', url: 'bloom.co' });
  assert.deepEqual(props.tour.pages.map((p) => p.address), ['bloom.co', 'bloom.co/about.html', 'bloom.co/contact.html']);
  assert.deepEqual(props.tour.turns, j.turns);
});

const INFO = { title: 'Bloom | Flowers in Haifa', look: { lang: 'he', dir: 'rtl', bg: '#111312', ink: '#f0f0eb', accent: '#c8f560', font: 'Rubik', display: 'Rubik', weight: 700, h1: 'פרחים טריים' },
  fonts: [{ family: 'Rubik', weight: '300 900', style: 'normal', path: 'site/vendor/fonts/rubik.woff2' }, { family: 'Assistant', weight: '200 800', style: 'normal', path: 'site/vendor/fonts/assistant.woff2' }],
  end: { brand: 'Bloom Bakery', heading: 'Call', button: 'Go', phone: '050-1111111', whatsapp: '' } };
const stretch = (dir) => { const plan = reelPlan(HOME, reelStops(HOME.sections)); return { dir, files: plan.frames.map((_, i) => `${i}.jpg`), plan, words: [] }; };
const SITES = [0, 1, 2].map((i) => ({ name: `Site ${i}`, url: i ? '' : 'bloom.co', info: INFO, at: `s${i}/`,
  tours: { phone: stretch('capture/phone/'), desktop: stretch('capture/desktop/'), device: stretch('capture/device/'), laptop: stretch('capture/laptop/') } }));
const reel = (extra = {}) => reelProps({ style: 'combined', format: '9x16', lang: 'he', sample: false, assets: 'http://x/', sites: SITES, ...extra });

test('a reel\'s words: its language, each site\'s name, and the studio\'s contact details', () => {
  assert.deepEqual([reelLang(['he', 'en', 'he']), reelLang(['en', 'he']), reelLang(['he', 'he'], 'en')], ['he', 'en', 'en']);
  assert.equal(reelName({ business: { name: { he: 'בלום' } } }, INFO), 'בלום');
  assert.equal(reelName({}, INFO), 'Bloom Bakery');
  assert.equal(reelName({}, { ...INFO, end: {} }), 'Bloom');
  assert.deepEqual(contacts('studio.co.il, 050-123 4567, me@studio.co.il, extra'), [{ kind: 'link', text: 'studio.co.il' }, { kind: 'phone', text: '050-123 4567' }, { kind: 'mail', text: 'me@studio.co.il' }]);
  assert.deepEqual(contacts('https://wa.me/972501234567,@studio'), [{ kind: 'chat', text: '+972501234567' }, { kind: '', text: '@studio' }]);
  assert.deepEqual(contacts(''), []);
  assert.match(reelFolder('My/Studio', ['a', 'b']), /^My-Studio-reel-[0-9a-f]{6}$/);
  assert.notEqual(reelFolder('', ['a', 'b']), reelFolder('', ['b', 'a']));
});

test('a site\'s stretch is short, starts at its opening, prefers its telling parts to its call to action, and holds on for the wipe', () => {
  assert.deepEqual(reelStops(HOME.sections).map((s) => s.uid), ['a', 'b']);
  assert.deepEqual(reelStops(HOME.sections, 3).map((s) => s.uid), ['a', 'b', 'c']);
  const plan = reelPlan(HOME, reelStops(HOME.sections));
  assert.ok(plan.frames.length < 6 * 30, `${plan.frames.length} frames`);
  assert.equal(plan.holds[1].to - plan.holds[1].from, Math.round(REEL_TIMING.hold * 30) + WIPE);
  assert.equal(plan.holds[1].to, plan.frames.length);
  const empty = reelPlan(device([['h', 'header', 80]]), []);
  assert.ok(empty.frames.length > WIPE && empty.frames.every((f) => f.y === 0));
});

test('a reel\'s props: every site from its own folder, fonts once, and no client\'s details on the closing card', () => {
  const p = reel();
  assert.deepEqual([p.dir, p.hook.text, p.hook.card, p.tour], ['rtl', 'עבודות נבחרות', 's0/capture/phone/0.jpg', null]);
  assert.deepEqual(p.reel.parts.map((x) => x.tour.dir), ['s0/capture/phone/', 's1/capture/phone/', 's2/capture/phone/']);
  assert.deepEqual(p.look.fonts.map((f) => f.url), ['http://x/vendor/fonts/rubik.woff2', 'http://x/s0/site/vendor/fonts/assistant.woff2']);
  assert.deepEqual(p.end, { brand: 'עבודות נבחרות', heading: '', contacts: [] });
  const q = reel({ lang: 'en', title: 'Our year', brand: 'Studio', cta: 'Let us talk', contact: 'studio.co', accent: '#ff8800', style: 'laptop' });
  assert.deepEqual([q.dir, q.hook.text, q.end.brand, q.end.heading, q.end.contacts[0].text, q.look.accent], ['ltr', 'Our year', 'Studio', 'Let us talk', 'studio.co', '#ff8800']);
  assert.deepEqual([q.reel.shape, q.reel.parts[1].tour.device, q.reel.parts[1].card], ['desktop', 'laptop', 's1/capture/desktop/0.jpg']);
  assert.equal(reel({ accent: '#151515' }).look.accent, REEL_LOOK.accent);
  assert.equal(reel({ style: 'phone' }).hook, null);
  assert.equal(reelPost(q, 'studio.co'), 'Studio · Our year\n\n• Site 0 · bloom.co\n• Site 1\n• Site 2\n\nLet us talk\nstudio.co\n');
});

test('a reel\'s scenes overlap by the wipe; its cover and quick look fall inside it; its files are named for it', () => {
  const p = reel(), n = p.reel.parts[0].tour.frames.length, { scenes: list, total } = scenes(p);
  assert.deepEqual(list.map((s) => s.kind), ['hook', 'part', 'part', 'part', 'end']);
  assert.equal(total, hookFrames(p.hook.text) + 3 * n - 2 * WIPE + REEL_END);
  const frames = previewFrames(p);
  assert.equal(frames.length, 5);
  assert.ok(frames.includes(coverFrame(p)) && frames.at(-1) < total);
  const [v] = reelList({ site: 'reel-abc123', styles: ['camera'], formats: ['1x1'], lang: 'en', sample: true, assets: 'http://x/', sites: SITES });
  assert.deepEqual([v.id, v.name, v.props.outName, v.props.sample], ['reel-camera-1x1', 'reel-abc123-camera-1x1', 'reel-abc123/reel-abc123-camera-1x1', true]);
});

test('a reel\'s layout: words inside the safe area, and every site\'s picture inside its wall', () => {
  for (const f of FORMAT_NAMES) for (const dir of ['ltr', 'rtl']) for (const sample of [false, true]) {
    const g = geometry(f, dir, { sample }), { words, wall } = reelAreas(g);
    assert.ok(insideSafe(f, words), `${f} ${dir} ${sample}`);
    const st = reelStage(g);
    assert.ok(insideSafe(f, st.words) && st.words.h >= 200 * Math.min(1, g.W / 1080), `${f}: room for a site's name`);
    if (!g.wide) assert.ok(st.phone.body.y > st.words.y + st.words.h && st.window.frame.y > st.words.y + st.words.h && st.window.frame.y + st.window.frame.h <= g.H);
    assert.ok(wall.x >= 0 && wall.y >= 0 && wall.x + wall.w <= g.W && wall.y + wall.h <= g.H);
    assert.ok(g.wide ? words.x + words.w <= wall.x || wall.x + wall.w <= words.x : words.y + words.h <= wall.y, `${f}: apart`);
    for (let n = 2; n <= 10; n++) for (const ratio of [844 / 390, 900 / 1440]) {
      const tiles = wallTiles(wall, n, ratio, 20, dir === 'rtl', 0.62);
      assert.equal(tiles.length, n);
      for (const t of tiles) assert.ok(t.w > 40 && t.x >= wall.x - 1 && t.y >= wall.y - 1 && t.x + t.w <= wall.x + wall.w + 1 && t.y + t.h <= wall.y + wall.h + 1, `${f} ${n}`);
    }
  }
});

test('two sites of one name in a reel get work folders of their own', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-reel-'));
  try {
    for (const d of ['a', 'b']) { await mkdir(join(dir, d, 'shop'), { recursive: true }); await writeFile(join(dir, d, 'shop', 'site.json'), '{"sections":[]}'); await writeFile(join(dir, d, 'shop', 'index.html'), d); }
    const taken = new Set();
    const one = await openSite(join(dir, 'a', 'shop'), join(dir, 'w'), taken), two = await openSite(join(dir, 'b', 'shop'), join(dir, 'w'), taken);
    assert.deepEqual([one.name, two.name], ['shop', 'shop-2']);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
