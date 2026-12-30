// The device plan (D-068): where the 3D phone points on each frame of the tour it shows. Pure
// functions of the tour plan, checked without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEVICE, deviceYaw } from '../lib/device.mjs';
import { parseCli } from '../lib/args.mjs';
import { promoProps, videoList } from '../lib/props.mjs';
import { scenes, STYLES } from '../src/timeline.js';

const plan = {
  frames: [ { y: 0, stop: 0 }, { y: 0, stop: 0 }, { y: 1, stop: 0 }, { y: 2, stop: 1 }, { y: 2, stop: 1 }, { y: 3, stop: 1 } ],
  holds: [ { from: 0, to: 2 }, { from: 4, to: 6 } ],
};
const rad = (d) => (d * Math.PI) / 180;

test('the phone rests at each stop, leaning to alternating sides, and turns slowly all the way', () => {
  const yaw = deviceYaw(plan);
  assert.equal(yaw.length, plan.frames.length);
  assert.ok(Math.abs(yaw[0] - rad(-DEVICE.rest)) < 1e-9, 'first stop leans to one side');
  assert.ok(Math.abs(yaw[4] - (rad(DEVICE.spin * 4) + rad(DEVICE.rest))) < 1e-9, 'second stop leans to the other, plus the slow turn');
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
  assert.ok(Math.abs(yaw[1] - (rad(DEVICE.spin) + rad(-DEVICE.rest))) < 1e-9);
});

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
