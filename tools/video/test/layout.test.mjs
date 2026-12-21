// Formats, safe areas and where things go in each format (D-066).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMATS, FORMAT_NAMES, insideSafe, safeArea } from '../src/formats.js';
import { geometry, PHONE } from '../src/geometry.js';

test('the 9:16 safe area is the one clear on TikTok, Reels and Shorts at once, and WhatsApp Status scales it', () => {
  assert.deepEqual(safeArea('9x16'), { top: 288, bottom: 672, left: 192, right: 192, lowerFrom: 840, lowerSide: 300 });
  assert.deepEqual(safeArea('status'), { top: 192, bottom: 448, left: 128, right: 128, lowerFrom: 560, lowerSide: 200 });
  assert.equal(FORMATS.status.w, 720);
  assert.equal(FORMATS.status.maxSeconds, 90);
});

test('below y 840 a 9:16 frame keeps 300 px clear on both sides, for left-to-right and right-to-left apps', () => {
  assert.equal(insideSafe('9x16', { x: 200, y: 300, w: 600, h: 400 }), true);
  assert.equal(insideSafe('9x16', { x: 200, y: 900, w: 600, h: 100 }), false);
  assert.equal(insideSafe('9x16', { x: 300, y: 900, w: 480, h: 100 }), true);
  assert.equal(insideSafe('9x16', { x: 300, y: 900, w: 481, h: 100 }), false);
  assert.equal(insideSafe('9x16', { x: 300, y: 1200, w: 480, h: 49 }), false);
  assert.equal(insideSafe('9x16', { x: 191, y: 300, w: 100, h: 100 }), false);
  assert.equal(insideSafe('9x16', { x: 191, y: 300, w: 100, h: 100 }, 2), true);
});

const within = (r, W, H) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;

for (const format of FORMAT_NAMES) {
  for (const dir of ['ltr', 'rtl']) {
    for (const sample of [false, true]) {
      test(`${format}, ${dir}${sample ? ', with the sample label' : ''}: every box for words lies inside the safe area`, () => {
        const g = geometry(format, dir, { sample });
        for (const [name, box] of [['words', g.words], ['hookWords', g.hookWords], ...g.end.map((b, i) => [`end ${i}`, b])]) {
          assert.ok(box.w > 200 * (g.W / 1080) && box.h > 0, `${name} has room: ${JSON.stringify(box)}`);
          assert.ok(insideSafe(format, box), `${name} ${JSON.stringify(box)} is inside the safe area`);
        }
      });
    }
    test(`${format}, ${dir}: the phone and the window are as wide as the frame allows and keep the screen's shape`, () => {
      const g = geometry(format, dir);
      const { screen, body } = g.phone;
      assert.ok(body.x >= 0 && body.x + body.w <= g.W, `phone inside the frame across: ${JSON.stringify(body)}`);
      assert.ok(Math.abs(screen.h / screen.w - PHONE.h / PHONE.w) < 0.01);
      if (format === '9x16' || format === 'status' || format === '16x9') assert.ok(body.y + body.h <= g.H, 'the whole phone is seen');
      const win = g.window.frame;
      if (format === '9x16' || format === 'status') {
        // a little wider than the frame, centred, and wholly between the words and the frame's foot
        assert.ok(win.w > g.W && win.w < g.W * 1.15 && Math.abs(win.x + win.w / 2 - g.W / 2) <= 1, `window across the frame: ${JSON.stringify(win)}`);
        assert.ok(win.y > g.words.y + g.words.h && win.y + win.h < g.H, `window below the words: ${JSON.stringify(win)}`);
      } else assert.ok(within(win, g.W, g.H), `window inside the frame: ${JSON.stringify(win)}`);
      if (g.wide) {
        const words = g.words, win = g.window.frame;
        assert.ok(words.x + words.w <= win.x || win.x + win.w <= words.x, 'in 16:9 the words and the window do not overlap');
        assert.equal(dir === 'rtl', words.x > g.W / 2, 'the words take the reading side');
      }
    });
  }
}

test('the opening\'s words end above the narrower lower part, and its card starts below them', () => {
  for (const format of FORMAT_NAMES) {
    const g = geometry(format, 'rtl');
    assert.ok(g.hookCard.y >= g.hookWords.y + g.hookWords.h || g.wide, `${format}: card below the words`);
  }
});
