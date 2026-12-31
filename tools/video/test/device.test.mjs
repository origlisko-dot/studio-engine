// The device plan (D-068): where the 3D phone points on each frame of the tour it shows. Pure
// functions of the tour plan, checked without a browser.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEVICE, deviceScreens, deviceYaw } from '../lib/device.mjs';
import { parseCli } from '../lib/args.mjs';
import { captureDecision } from '../lib/cache.mjs';
import { promoProps, videoList } from '../lib/props.mjs';
import { FORMAT_NAMES } from '../src/formats.js';
import { DEVICE_SHOT, deviceRect, geometry } from '../src/geometry.js';
import { CROSSFADE, scenes, STYLES } from '../src/timeline.js';

const tour = (holds, n = holds.at(-1).to) => ({ frames: Array.from({ length: n }, (_, k) => k), holds });
// Three stops: a scroll of 30 frames from the first to the second, a jump from the second to the third.
const plan = tour([{ from: 0, to: 60 }, { from: 90, to: 150 }, { from: 150, to: 210 }]);
const rad = (d) => (d * Math.PI) / 180;
const swayAt = (k) => rad(DEVICE.sway * Math.sin((k / DEVICE.swayPeriod) * Math.PI * 2));
const lean = (yaw, k) => yaw[k] - swayAt(k);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);

test('the phone rests at each stop, leaning to alternating sides with a gentle sway', () => {
  const yaw = deviceYaw(plan);
  assert.equal(yaw.length, plan.frames.length);
  near(lean(yaw, 0), rad(-DEVICE.rest), 'first stop');
  near(lean(yaw, 59), rad(-DEVICE.rest), 'end of the first stop');
  near(lean(yaw, 90), rad(DEVICE.rest), 'second stop');
  near(lean(yaw, 200), rad(-DEVICE.rest), 'third stop');
  const mirrored = deviceYaw(plan, DEVICE, true);
  for (const k of [0, 70, 100, 150]) near(lean(mirrored, k), -lean(yaw, k), `mirrored at frame ${k}`);
});

test('between stops the phone eases to the other side, swinging further out on the way', () => {
  const yaw = deviceYaw(plan);
  near(lean(yaw, 75), rad(-DEVICE.drift), 'half way: centred, plus the whole drift');
  const quarter = lean(yaw, 66) / rad(1), x = 6 / 30;
  near(quarter, -DEVICE.rest + 2 * DEVICE.rest * 4 * x ** 3 - DEVICE.drift * Math.sin(Math.PI * x), 'early in the move');
});

test('where the tour jumps, the phone turns across the jump and the screen cross-fades', () => {
  const yaw = deviceYaw(plan);
  for (let k = 130; k < 170; k++) assert.ok(Math.abs(yaw[k + 1] - yaw[k]) < rad(4), `no jump at frame ${k}`);
  near(lean(yaw, 150), 0, 'half way round at the jump');
  const files = plan.frames.map((k) => `${k}.jpg`), screens = deviceScreens(files, [150]);
  assert.deepEqual(screens[149], { screen: '149.jpg' });
  assert.deepEqual(screens[150], { screen: '150.jpg', from: '149.jpg', fade: 1 });
  assert.deepEqual(screens[155], { screen: '155.jpg', from: '149.jpg', fade: 1 - 5 / CROSSFADE });
  assert.deepEqual(screens[150 + CROSSFADE], { screen: `${150 + CROSSFADE}.jpg` });
});

test('a tour of one stop only rests', () => {
  const yaw = deviceYaw(tour([{ from: 0, to: 40 }]));
  near(lean(yaw, 39), rad(-DEVICE.rest), 'the only stop');
});

test('the phone keeps facing forward over a long tour and still moves within a hold', () => {
  const yaw = deviceYaw(tour(Array.from({ length: 8 }, (_, s) => ({ from: s * 215, to: s * 215 + 180 })), 1700));
  const max = Math.max(...yaw.map(Math.abs));
  assert.ok(max <= rad(DEVICE.rest + DEVICE.drift + DEVICE.sway + 0.001), `maximum yaw: ${max * 180 / Math.PI}°`);
  assert.ok(max <= rad(25), 'the screen stays readable');
  assert.ok(Math.abs(yaw[60] - yaw[0]) >= rad(0.1), 'the phone sways while it holds on the first stop');
});

test('in every format the 3D phone stands where the flat phone does, undistorted', () => {
  for (const f of FORMAT_NAMES) for (const dir of ['ltr', 'rtl']) {
    const { body } = geometry(f, dir).phone, r = deviceRect(body);
    assert.ok(Math.abs(r.width / r.height - DEVICE_SHOT.w / DEVICE_SHOT.h) < 0.002, `${f}: the photograph keeps its shape`);
    assert.ok(Math.abs(r.left + r.width / 2 - (body.x + body.w / 2)) <= 1 && Math.abs(r.top + r.height / 2 - (body.y + body.h / 2)) <= 1, `${f}: centred`);
    const tall = r.height * DEVICE_SHOT.fill;
    assert.ok(tall > body.h * 0.9 && tall <= body.h, `${f}: about as tall as the flat phone`);
  }
});

test('the cache keeps the site photographs when only the 3D phone is missing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  const key = 'capture-key', need = { phone: 2, desktop: true, device: true };
  const phone = { files: ['00000.jpg', '00001.jpg'] }, desktop = { files: ['00000.jpg', '00001.jpg'] };
  const device = { files: ['00000.png', '00001.png', '00002.png'] };
  const meta = { key, phone: 2, desktop: true, tours: { phone, desktop } };
  const decide = (requested = need) => captureDecision(meta, key, requested, (dev, file) => existsSync(join(dir, dev, file)));
  try {
    for (const [dev, tour] of Object.entries({ phone, desktop, device })) {
      await mkdir(join(dir, dev));
      for (const file of tour.files) await writeFile(join(dir, dev, file), 'photo');
    }
    assert.equal(decide(), 'device', 'metadata lacks the device tour');
    meta.tours.device = device;
    assert.equal(decide(), 'reuse', 'all requested stages are intact');

    await rm(join(dir, 'device', device.files[1]));
    assert.equal(decide(), 'device', 'a missing middle PNG invalidates only the device');
    assert.equal(decide({ ...need, device: false }), 'reuse', 'a flat style does not need the device');
    assert.equal(captureDecision(meta, 'changed-key', need, () => true), 'all', 'a stale key invalidates all stages');
    for (const [dev, file] of [['phone', phone.files[0]], ['desktop', desktop.files.at(-1)]]) {
      await rm(join(dir, dev, file));
      assert.equal(decide(), 'all', `a missing ${dev} endpoint requires site photography`);
      await writeFile(join(dir, dev, file), 'photo');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

for (const source of ['phone', 'desktop']) {
  test(`a missing interior ${source} photograph requires a full rebuild even without device metadata`, async () => {
    const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
    const key = 'capture-key', need = { phone: 2, desktop: true, device: true };
    const files = ['00000.jpg', '00001.jpg', '00002.jpg'];
    const meta = { key, phone: 2, desktop: true, tours: { phone: { files }, desktop: { files } } };
    const decide = () => captureDecision(meta, key, need, (dev, file) => existsSync(join(dir, dev, file)));
    try {
      for (const dev of ['phone', 'desktop']) {
        await mkdir(join(dir, dev));
        for (const file of files) await writeFile(join(dir, dev, file), 'photo');
      }
      assert.equal(decide(), 'device', 'intact sources allow device-only recovery');
      await rm(join(dir, source, files[1]));
      assert.ok(existsSync(join(dir, source, files[0])), 'first photograph is intact');
      assert.ok(existsSync(join(dir, source, files.at(-1))), 'last photograph is intact');
      assert.equal(decide(), 'all', 'a missing interior source invalidates device-only recovery');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
}

const info = {
  title: 'Demo', description: 'A demo site',
  look: { bg: '#101211', ink: '#f3f1ea', accent: '#e0b15c', font: 'Rubik', display: 'Rubik', weight: 700, dir: 'ltr', lang: 'en', h1: 'A demo site' },
  fonts: [], end: { brand: 'Demo', heading: 'Call us', button: 'Call', phone: '', whatsapp: '' },
};
const tours = {
  phone: { dir: 'capture/phone/', files: ['00000.jpg', '00001.jpg'], plan: { cuts: [], holds: [{ from: 0, to: 2 }] }, words: [{ stop: 0, count: 1, from: 0, to: 2, text: 'Hello' }] },
  device: { dir: 'capture/device/', files: ['00000.png', '00001.png'], plan: { cuts: [], holds: [{ from: 0, to: 2 }] } },
};

test('the style list and the command line know the device', () => {
  assert.ok(STYLES.includes('device'));
  assert.deepEqual(parseCli(['x.zip', '--style', 'device']).styles, ['device']);
  assert.ok(parseCli(['x.zip', '--style', 'all']).styles.includes('device'));
});

test('the device style: the tour prop carries the phone frames and the phone tour\'s words', () => {
  const p = promoProps({ style: 'device', format: '9x16', info, tours, hook: 'Hello', sample: false, assets: 'http://x/', url: 'demo.com' });
  assert.equal(p.tour.device, 'device');
  assert.equal(p.tour.dir, 'capture/device/');
  assert.deepEqual(p.tour.frames, ['00000.png', '00001.png']);
  assert.deepEqual(p.tour.words, tours.phone.words);
  assert.equal(p.hook.card, 'capture/device/00000.png');
  const { scenes: list, total } = scenes(p);
  assert.deepEqual(list.map((s) => s.kind), ['hook', 'tour', 'end']);
  assert.equal(list[1].frames, 2);
  assert.ok(total > 0);
});

test('videoList makes a device video per format, named like the others', () => {
  const videos = videoList({ site: 'demo', styles: ['device'], formats: ['9x16', '16x9'], hooks: ['Hello'], info, tours, sample: false, assets: 'http://x/', url: '' });
  assert.deepEqual(videos.map((v) => v.id), ['device-9x16', 'device-16x9']);
  assert.equal(videos[0].props.outName, 'demo/demo-device-9x16');
  const two = videoList({ site: 'demo', styles: ['device'], formats: ['9x16'], hooks: ['Hello', 'Again'], info, tours, sample: false, assets: 'http://x/', url: '' });
  assert.deepEqual(two.map((v) => [v.id, v.props.hook.text]), [['device-9x16', 'Hello'], ['device-9x16-hook2', 'Again']]);
});
