// Which parts the tour stops at, where the page is on every frame, and the words over it (D-066).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseStops, hookLines, moveFrames, playsThrough, shownUrl, steady, TIMING, tourPlan, tourWords } from '../lib/plan.mjs';
import { FPS } from '../src/timeline.js';

// The demo template on a phone (390 x 844), as the capture reads it with motion on (21 Dec 2026).
const SECTIONS = [
  ['header', 0, 96, ''], ['hero3d', 96, 810, 'A product page, composed from parts'], ['statement', 907, 294, 'Built to move.'],
  ['story', 1200, 4221, 'Out of the dark', 5], ['features', 5421, 642, 'Sample feature grid'], ['compare', 6064, 574, 'Concept to render'],
  ['counter', 6637, 568, 'Sample figures'], ['marquee', 7206, 182, ''], ['cta', 7387, 506, 'Sample call to action'],
  ['access', 7893, 903, 'Accessibility statement'], ['footer', 8796, 139, ''],
].map(([type, top, height, heading, chapters = 0], index) => ({ index, uid: `s${index}`, type, top, height, heading, text: heading, chapters }));
const PHONE = { name: 'phone', h: 844, height: 8935, header: 96, sections: SECTIONS };

test('the tool chooses the opening first, the call to action last, and the most telling parts between, in page order', () => {
  assert.deepEqual(chooseStops(SECTIONS).map((s) => s.type), ['hero3d', 'story', 'features', 'compare', 'cta']);
  assert.deepEqual(chooseStops(SECTIONS, { max: 3 }).map((s) => s.type), ['hero3d', 'story', 'cta']);
  assert.deepEqual(chooseStops(SECTIONS, { max: 1 }).map((s) => s.type), ['hero3d']);
});

test('stops asked for by type or id are taken in page order; none found says which parts there are', () => {
  assert.deepEqual(chooseStops(SECTIONS, { want: ['cta', 's2', 'counter'] }).map((s) => s.uid), ['s2', 's6', 's8']);
  assert.throws(() => chooseStops(SECTIONS, { want: ['gallery'] }), /None of the parts asked for \(gallery\).*hero3d \(s1\)/s);
});

test('the tour starts at the top, rests at each stop under the header, plays through the 3D story, and never leaves the page', () => {
  const stops = chooseStops(SECTIONS), plan = tourPlan(PHONE, stops);
  const hold = Math.round(TIMING.hold * FPS);
  assert.equal(plan.frames[0].y, 0);
  assert.ok(plan.frames.every((f) => f.y >= 0 && f.y <= PHONE.height - PHONE.h));
  assert.equal(plan.holds.length, stops.length);
  assert.equal(plan.holds[0].to - plan.holds[0].from, TIMING.intro + hold);
  // features rests with its top just under the header
  const feat = plan.holds[2];
  assert.ok(plan.frames.slice(feat.from, feat.to).every((f) => f.y === 5421 - 96));
  // the story is played through from its top to its end, steadily and never backwards
  const story = plan.frames.slice(plan.holds[1].from, plan.holds[1].to);
  assert.equal(story.length, Math.round(5 * TIMING.perChapter * FPS));
  assert.equal(story[0].y, 1200 - 96);
  assert.equal(story[story.length - 1].y, 1200 + 4221 - 844);
  assert.ok(story.every((f, i) => f.scrub && (i === 0 || f.y >= story[i - 1].y)));
});

test('a stop far away is reached by a cross-fade, not by a fast scroll through everything between', () => {
  const plan = tourPlan(PHONE, chooseStops(SECTIONS, { want: ['hero3d', 'cta'] }));
  assert.deepEqual(plan.cuts, [plan.holds[1].from]);
  assert.equal(plan.holds[1].from, plan.holds[0].to);
  const near = tourPlan(PHONE, chooseStops(SECTIONS, { want: ['features', 'compare'] }));
  assert.deepEqual(near.cuts, []);
  const moves = near.frames.slice(near.holds[0].to, near.holds[1].from);
  assert.equal(moves.length, moveFrames(6064 - 5421, 844));
  assert.ok(moves.every((f, i) => i === 0 || f.y >= moves[i - 1].y));
});

test('scrolling through a story speeds up and slows down smoothly, and is steady in between', () => {
  assert.equal(steady(0), 0);
  assert.equal(steady(1), 1);
  assert.ok(Math.abs(steady(0.5) - 0.5) < 1e-9);
  const v = (x) => (steady(x + 1e-4) - steady(x)) / 1e-4;
  assert.ok(Math.abs(v(0.3) - v(0.7)) < 1e-6 && v(0.01) < v(0.3) / 5);
});

test('the words follow the stops; through the story they follow its chapters, without flashing a chapter seen for a moment', () => {
  const stops = chooseStops(SECTIONS), plan = tourPlan(PHONE, stops);
  const chapters = plan.frames.map((f, i) => {
    if (!f.scrub) return null;
    const k = i - plan.holds[1].from;
    return k < 60 ? { index: 0, title: 'Out of the dark' } : k < 64 ? { index: 1, title: 'A blink' } : { index: 2, title: 'Pearl under gallery light' };
  });
  const words = tourWords(plan, stops, chapters);
  assert.deepEqual(words.map((w) => w.text), ['A product page, composed from parts', 'Out of the dark', 'Pearl under gallery light', 'Sample feature grid', 'Concept to render', 'Sample call to action']);
  assert.ok(words.every((w) => w.to - w.from >= 20 && w.count === 5));
  assert.ok(words.every((w, i) => i === 0 || w.from >= words[i - 1].to));
});

test('opening lines come from the site\'s own words, 2 to 10 words each', () => {
  const info = { title: 'T', look: { h1: 'A product page, composed from parts' }, sections: SECTIONS };
  assert.deepEqual(hookLines(info, 3), ['A product page, composed from parts', 'Built to move.', 'Sample call to action']);
  assert.deepEqual(hookLines({ title: 'Only a title here', look: { h1: '' }, sections: [] }, 2), ['Only a title here']);
});

test('the site\'s address is shown without its scheme and last slash, and only http(s)', () => {
  assert.equal(shownUrl('https://www.example.co.il/'), 'example.co.il');
  assert.equal(shownUrl('https://site.example/shop/index.html'), 'site.example/shop');
  assert.equal(shownUrl('javascript:alert(1)'), '');
  assert.equal(shownUrl(''), '');
});

test('a 3D phone section is worth a stop, can open the page, and is played through when its screens follow the scroll', () => {
  const phone = { uid: 'a', type: 'phone', hero: true, heading: 'App', text: 'App', chapters: 3, height: 2400, top: 0 };
  const rest = [{ uid: 'b', type: 'story', heading: 'S', text: 'S' }, { uid: 'c', type: 'cta', heading: 'C', text: 'C' }];
  assert.deepEqual(chooseStops([phone, ...rest], { max: 2 }).map((s) => s.uid), ['a', 'c']);
  assert.equal(playsThrough(phone, 844), true);
  assert.equal(playsThrough({ ...phone, chapters: 0 }, 844), false);
});
