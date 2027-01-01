// The product's film as a scene (D-071).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseCli } from '../lib/args.mjs';
import { findProduct, framing, PRODUCT, productPlan, productProps, setFor } from '../lib/product.mjs';
import { coverFrame, previewFrames, promoProps, videoList } from '../lib/props.mjs';
import { checkFilm } from '../../../src/render/film.js';
import { FORMATS, FORMAT_NAMES } from '../src/formats.js';
import { geometry, productArea, productRect } from '../src/geometry.js';
import { FPS, scenes } from '../src/timeline.js';

const MANIFEST = { format: 'studio-film', version: 1, frames: 21, ext: 'webp', digits: 2, chapters: [{ frame: 0 }, { frame: 8 }, { frame: 20 }],
  sets: { wide: { size: [160, 90], path: 'wide/' }, tall: { size: [90, 160], path: 'tall/' } } };
const film = checkFilm(MANIFEST);
const chapters = ['One', 'Two', 'Three'].map((title) => ({ title, body: '' }));
const product = { dir: 'assets/films/film-abcdefgh/', film, chapters, label: '' };
const info = { title: 'Demo', look: { bg: '#101211', ink: '#f3f1ea', accent: '#e0b15c', font: 'A', display: 'A', weight: 700, dir: 'ltr', lang: 'en' }, fonts: [], end: {} };
const tours = { phone: { dir: 'capture/phone/', files: Array(60).fill('0.jpg'), plan: { cuts: [], holds: [{ from: 0, to: 60 }] }, words: [] } };
const base = { info, tours, hook: 'Hello there', sample: false, assets: 'http://x/', url: '' };

test('the film rests on each chapter, moves forward between them, and names each chapter', () => {
  const p = productPlan(film, chapters);
  assert.deepEqual(p.holds.map((h) => p.map[h.from]), [0, 8, 20]);
  for (const h of p.holds) assert.ok(p.map.slice(h.from, h.to).every((f) => f === p.map[h.from]));
  assert.ok(p.map.every((f, i) => !i || f >= p.map[i - 1]));
  assert.equal(p.at.length, p.map.length);
  assert.deepEqual(p.words.map((w) => w.text), ['One', 'Two', 'Three']);
  assert.ok(p.words.every((w, i) => !i || w.from === p.words[i - 1].to), 'one title follows the other');
});

test('a long film is shortened, the cut before a tour is briefer, and built-in sample chapters give no titles', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ title: `T${i}` }));
  assert.ok(productPlan(film, many).map.length <= (PRODUCT.full.max + 1.5) * FPS);
  assert.ok(productPlan(film, chapters, PRODUCT.brief).map.length < productPlan(film, chapters).map.length);
  const bare = productPlan(film, []);
  assert.equal(bare.holds.length, 3);
  assert.deepEqual(bare.words, []);
});

test('tall formats take the tall shape, and the product is fitted into its room in every format', () => {
  assert.deepEqual(FORMAT_NAMES.map((f) => setFor(film, FORMATS[f].w, FORMATS[f].h)), ['tall', 'tall', 'tall', 'wide', 'wide']);
  assert.equal(setFor({ sets: { wide: {} } }, 9, 16), 'wide');
  const b = { x: 0.4, y: 0.2, w: 0.2, h: 0.5 };
  for (const f of FORMAT_NAMES) for (const dir of ['ltr', 'rtl']) {
    const g = geometry(f, dir, { sample: true }), area = productArea(g);
    const p = productProps({ ...product, bounds: { wide: [b, b, b], tall: [b, b, b] } }, g.W, g.H);
    const r = productRect(p, area, 1.5), k = r.width / p.w;
    const x = r.left + b.x * r.width, y = r.top + b.y * r.height;
    assert.ok(x >= area.x - 2 && y >= area.y - 2 && x + b.w * p.w * k <= area.x + area.w + 2 && y + b.h * p.h * k <= area.y + area.h + 2, `${f} ${dir}`);
    assert.ok(g.wide ? x + b.w * r.width <= g.words.x || x >= g.words.x + g.words.w : area.y >= g.words.y + g.words.h, `${f} ${dir}: clear of the words`);
  }
  assert.deepEqual(framing([{ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, { x: 0.2, y: 0.2, w: 0.6, h: 0.6 }])[0], { x: 0.3, y: 0.3, w: 0.4, h: 0.4 });
});

test('the product style, and the product before a tour', () => {
  const p = promoProps({ ...base, style: 'product', format: '9x16', product });
  assert.deepEqual(scenes(p).scenes.map((s) => s.kind), ['hook', 'product', 'end']);
  assert.equal(p.hook.card, 'site/assets/films/film-abcdefgh/tall/00.webp');
  assert.ok(previewFrames(p).length >= 5);
  const both = promoProps({ ...base, style: 'phone', format: '16x9', product });
  assert.deepEqual(scenes(both).scenes.map((s) => s.kind), ['product', 'tour', 'end']);
  assert.ok(coverFrame(both) < both.product.map.length);
  assert.equal('product' in promoProps({ ...base, style: 'phone', format: '16x9' }), false);
  assert.throws(() => promoProps({ ...base, style: 'product', format: '16x9' }), /product film/);
  assert.equal(videoList({ ...base, site: 's', styles: ['product'], formats: ['1x1'], hooks: ['a b', 'c d'], product }).length, 2);
  assert.deepEqual([parseCli(['s', '--with-product']).withProduct, parseCli(['s']).allStyles, parseCli(['s', '--style', 'all']).allStyles], [true, false, true]);
});

test('the film is found in the export, on any page, in the site\'s language; a broken one is passed over', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-product-'));
  try {
    const at = join(dir, 'assets/films/film-abcdefgh');
    for (const s of ['wide', 'tall']) { await mkdir(join(at, s), { recursive: true }); for (let f = 0; f < 21; f++) await writeFile(join(at, s, `${String(f).padStart(2, '0')}.webp`), 'x'); }
    await writeFile(join(at, 'film.json'), JSON.stringify(MANIFEST));
    const story = (id) => ({ type: 'story', params: { film: id }, copy: { en: { chapters: [{ title: 'One' }] }, he: { chapters: [{ title: ' אחד ' }] } } });
    const site = { lang: 'he', sections: [story('cylinder'), story('../../etc')], pages: [{ sections: [story('film-abcdefgh')] }] };
    const found = await findProduct(site, dir);
    assert.equal(found.dir, 'assets/films/film-abcdefgh/');
    assert.deepEqual(found.chapters, [{ title: 'אחד', body: '' }]);
    await rm(join(at, 'tall/07.webp'));
    assert.equal(await findProduct(site, dir), null);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
