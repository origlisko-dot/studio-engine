// The device plan (D-068): where the 3D phone points on each frame of the tour it shows, and what its screen
// shows. The phone rests at each stop, leaning a little to one side and then the other, swings a few degrees
// further out while the screen scrolls between stops, and sways slowly all the way so its reflections move.
// Where the tour jumps, the phone turns across the jump and the screen cross-fades. Plain functions of the tour
// plan, so the tests check them without a browser.
import { CROSSFADE } from '../src/timeline.js';

export const DEVICE = {
  rest: 12, // degrees the phone leans at a stop, alternating sides
  drift: 9, // degrees it swings further out between stops, towards the side it is leaving
  sway: 3, // degrees of sway, so reflections move while the phone rests
  swayPeriod: 240, // frames per full sway
  turn: 24, // frames the phone takes to turn to the next side where the tour jumps
};

/** The 3D laptop (D-074) turns as the phone does, a little less, and opens its lid over `opening` frames. */
export const LAPTOP = { rest: 11, drift: 6, sway: 2.5, swayPeriod: 260, turn: 26, opening: 36, shut: 0.08 };

const rad = (d) => (d * Math.PI) / 180;
const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * The phone's yaw on each frame of a tour, in radians. `mirror` swaps the sides (a right-to-left page).
 * @param {{frames:unknown[], holds:{from:number,to:number}[]}} plan  the frames and holds of a live or cached tour
 * @param {typeof DEVICE} t  DEVICE
 * @returns {number[]}
 */
export function deviceYaw(plan, t = DEVICE, mirror = false) {
  const holds = plan.holds || [], sign = mirror ? -1 : 1;
  const side = (s) => (s % 2 ? 1 : -1) * sign;
  // Each move from one stop to the next: over the scroll between them, or around the jump when there is none.
  const moves = holds.slice(1).map((h, s) => {
    const gap = h.from - holds[s].to, half = Math.min(t.turn / 2, (holds[s].to - holds[s].from) / 2, (h.to - h.from) / 2);
    return gap > 0 ? { from: holds[s].to, to: h.from, s, drift: t.drift } : { from: h.from - half, to: h.from + half, s, drift: 0 };
  });
  return plan.frames.map((_, k) => {
    const sway = t.sway * Math.sin((k / t.swayPeriod) * Math.PI * 2);
    let lean = side(0) * t.rest;
    for (const m of moves) {
      if (k < m.from) break;
      const x = clamp01((k - m.from) / Math.max(1, m.to - m.from)), a = side(m.s) * t.rest, b = side(m.s + 1) * t.rest;
      lean = a + (b - a) * easeInOut(x) + side(m.s) * m.drift * Math.sin(Math.PI * x);
    }
    return rad(lean + sway);
  });
}

/**
 * What the screen shows on each frame: the tour's photograph, and after a jump the one before it fading out.
 * @param {string[]} files  the tour's photograph per frame
 * @param {number[]} cuts  frames where the tour jumps
 * @returns {{screen:string, from?:string, fade?:number}[]}
 */
export function deviceScreens(files, cuts = []) {
  return files.map((screen, k) => {
    const cut = [...cuts].reverse().find((c) => c > 0 && c <= k && k < c + CROSSFADE);
    return cut == null ? { screen } : { screen, from: files[cut - 1], fade: 1 - (k - cut) / CROSSFADE };
  });
}

/**
 * The laptop opening before its tour: `t.opening` frames from nearly shut to fully open, turning in to the
 * tour's first yaw. The frame after the last is the tour's first.
 * @returns {{yaw:number, lid:number}[]}
 */
export function laptopOpening(firstYaw, t = LAPTOP) {
  const from = firstYaw + (firstYaw < 0 ? -1 : 1) * rad(8);
  return Array.from({ length: t.opening }, (_, k) => {
    const x = k / t.opening, e = 1 - (1 - x) ** 3;
    return { yaw: from + (firstYaw - from) * e, lid: t.shut + (1 - t.shut) * e };
  });
}
