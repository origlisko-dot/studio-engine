// The device plan (D-068): where the 3D phone points on each frame of the tour it shows. Pure
// functions of the tour plan, checked without a browser.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEVICE, deviceYaw } from '../lib/device.mjs';
import { parseCli } from '../lib/args.mjs';
import { captureDecision } from '../lib/cache.mjs';
import { promoProps, videoList } from '../lib/props.mjs';
import { scenes, STYLES } from '../src/timeline.js';

const plan = {
  frames: [ { y: 0, stop: 0 }, { y: 0, stop: 0 }, { y: 1, stop: 0 }, { y: 2, stop: 1 }, { y: 2, stop: 1 }, { y: 3, stop: 1 } ],
  holds: [ { from: 0, to: 2 }, { from: 4, to: 6 } ],
};
const rad = (d) => (d * Math.PI) / 180;
const swayAt = (k) => rad(DEVICE.sway * Math.sin((k / DEVICE.swayPeriod) * Math.PI * 2));

test('the phone rests at each stop, leaning to alternating sides with a gentle sway', () => {
  const yaw = deviceYaw(plan);
  assert.equal(yaw.length, plan.frames.length);
  for (const [k, side] of [[0, -1], [1, -1], [4, 1], [5, 1]]) {
    const sway = yaw[k] - rad(side * DEVICE.rest);
    assert.ok(Math.abs(sway) <= rad(DEVICE.sway), `frame ${k} stays near its resting angle`);
    assert.ok(Math.abs(sway - swayAt(k)) < 1e-9, `frame ${k} adds the bounded sway`);
  }
});

test('between stops the phone swings through, not past, its resting angles', () => {
  const yaw = deviceYaw(plan);
  const lo = Math.min(yaw[1], yaw[4]), hi = Math.max(yaw[1], yaw[4]);
  assert.ok(yaw[2] >= lo - rad(DEVICE.drift) && yaw[2] <= hi + rad(DEVICE.drift), `frame 2 inside the swing: ${yaw[2]}`);
  assert.ok(yaw[3] >= lo - rad(DEVICE.drift) && yaw[3] <= hi + rad(DEVICE.drift), `frame 3 inside the swing: ${yaw[3]}`);
});

test('a tour of one stop only rests', () => {
  const one = { frames: [ { y: 0, stop: 0 }, { y: 0, stop: 0 } ], holds: [ { from: 0, to: 2 } ] };
  const yaw = deviceYaw(one);
  assert.ok(Math.abs(yaw[1] - (swayAt(1) + rad(-DEVICE.rest))) < 1e-9);
});

test('the phone keeps facing forward over a long tour and still moves within a hold', () => {
  const long = {
    frames: Array.from({ length: 1700 }, (_, k) => ({ y: k, stop: Math.min(7, Math.floor(k / 215)) })),
    holds: Array.from({ length: 8 }, (_, s) => ({ from: s * 215, to: s * 215 + 180 })),
  };
  const yaw = deviceYaw(long);
  const max = Math.max(...yaw.map(Math.abs));
  assert.ok(max <= rad(DEVICE.rest + DEVICE.drift + DEVICE.sway + 0.001), `maximum yaw: ${max * 180 / Math.PI}°`);
  assert.ok(Math.abs(yaw[60] - yaw[0]) >= rad(0.1), 'the phone sways while it holds on the first stop');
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
});
