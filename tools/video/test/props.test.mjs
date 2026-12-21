// What each video is given (D-066): its props from what the capture read, and the frames picked for its cover and
// for a quick look.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverFrame, previewFrames, promoProps, videoList } from '../lib/props.mjs';
import { END, hookFrames, scenes } from '../src/timeline.js';

const tour = (dir, n) => ({
  dir, files: Array.from({ length: n }, (_, i) => `${String(i).padStart(5, '0')}.jpg`),
  plan: { cuts: [80], holds: [{ from: 0, to: 78 }, { from: 80, to: 140 }, { from: 160, to: n }] },
  words: [{ from: 0, to: 78, stop: 0, count: 3, text: 'A product page, composed from parts' }, { from: 80, to: 140, stop: 1, count: 3, text: 'Out of the dark' }],
});
const INFO = {
  title: 'Demo', look: { lang: 'he', dir: 'rtl', bg: 'rgb(17, 19, 18)', ink: 'rgb(240, 240, 235)', accent: '#c8f560', font: 'Rubik', display: 'Rubik', weight: 700 },
  fonts: [{ family: 'Rubik', weight: '400 900', style: 'normal', path: 'site/vendor/fonts/rubik.woff2' }],
  end: { brand: 'Studio', heading: 'Call us', button: 'Order', phone: '050-000-0000', whatsapp: '' },
};
const TOURS = { phone: tour('capture/phone/', 220), desktop: tour('capture/desktop/', 200) };
const make = (style, extra = {}) => promoProps({ style, format: '9x16', info: INFO, tours: TOURS, hook: 'A product page, composed from parts', sample: false, assets: 'http://127.0.0.1:5000/', url: 'example.co.il', ...extra });

test('each style gets the parts it shows: the opening, the tour on its device, the closing card', () => {
  const combined = make('combined'), phone = make('phone'), camera = make('camera'), kinetic = make('kinetic');
  assert.deepEqual([combined.hook && combined.hook.card, combined.tour.device], ['capture/phone/00000.jpg', 'phone']);
  assert.deepEqual([phone.hook, phone.tour.device, phone.tour.frames.length], [null, 'phone', 220]);
  assert.deepEqual([camera.hook, camera.tour.device, camera.tour.frames[0], camera.tour.address], [null, 'desktop', '00000.jpg', 'example.co.il']);
  assert.deepEqual([kinetic.tour, kinetic.hook.text], [null, 'A product page, composed from parts']);
  for (const p of [combined, phone, camera, kinetic]) {
    assert.deepEqual([p.dir, p.lang, p.text.sample, p.end.url, p.end.brand], ['rtl', 'he', 'תוכן לדוגמה', 'example.co.il', 'Studio']);
    assert.equal(p.look.fonts[0].url, 'http://127.0.0.1:5000/site/vendor/fonts/rubik.woff2');
  }
  assert.equal(scenes(combined).total, hookFrames(combined.hook.text) + 220 + END);
  assert.equal(scenes(kinetic).total, hookFrames(kinetic.hook.text) + END);
  assert.throws(() => make('combined', { format: '3x2' }), /Unknown format: 3x2/);
  assert.equal(make('phone', { info: { ...INFO, look: { ...INFO.look, lang: 'en', dir: 'ltr' } } }).text.sample, 'Sample content');
});

test('the videos of a run: each style in each format, an opening line each, named alike for make.mjs and the Studio', () => {
  const list = videoList({ site: 'דמו', styles: ['combined', 'camera'], formats: ['9x16', '16x9'], hooks: ['One line', 'Another line'],
    info: INFO, tours: TOURS, sample: false, assets: 'http://127.0.0.1:5000/', url: 'example.co.il' });
  assert.deepEqual(list.map((v) => v.id), ['combined-9x16', 'combined-9x16-hook2', 'combined-16x9', 'combined-16x9-hook2', 'camera-9x16', 'camera-16x9']);
  for (const v of list) {
    // Remotion's rule for a composition's id; the name is the files' (out/<site>/<site>-<id>.mp4).
    assert.match(v.id, /^[a-zA-Z0-9-]+$/);
    assert.deepEqual([v.name, v.props.id, v.props.outName, v.props.style, v.props.format], [`דמו-${v.id}`, v.id, `דמו/דמו-${v.id}`, v.style, v.format]);
  }
  assert.deepEqual(list.map((v) => v.props.hook && v.props.hook.text), ['One line', 'Another line', 'One line', 'Another line', null, null]);
  assert.deepEqual(list[4].props.tour, make('camera').tour);
});

test('the cover shows the opening line in full, or the tour\'s first stop when there is no opening', () => {
  const combined = make('combined'), phone = make('phone');
  const c = coverFrame(combined);
  assert.ok(c > 6 + 6 * 5 && c < hookFrames(combined.hook.text), `combined: ${c}`);
  assert.equal(coverFrame(phone), 40);
});

test('a quick look takes the cover, each stop and the closing card, half a second apart at least', () => {
  for (const style of ['combined', 'phone', 'camera', 'kinetic']) {
    const p = make(style), frames = previewFrames(p), { scenes: list, total } = scenes(p);
    assert.ok(frames.every((f, i) => f >= 0 && f < total && (i === 0 || f - frames[i - 1] >= 15)), `${style}: ${frames}`);
    assert.ok(frames.includes(coverFrame(p)), `${style}: the cover`);
    const end = list.find((s) => s.kind === 'end');
    assert.ok(frames[frames.length - 1] >= end.from, `${style}: the closing card`);
    if (p.tour) assert.equal(frames.filter((f) => f >= list.find((s) => s.kind === 'tour').from && f < end.from).length >= 2, true, `${style}: the stops`);
  }
});
