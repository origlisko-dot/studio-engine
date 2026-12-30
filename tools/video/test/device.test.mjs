// The device plan (D-068): where the 3D phone points on each frame of the tour it shows. Pure
// functions of the tour plan, checked without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEVICE, deviceYaw } from '../lib/device.mjs';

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
