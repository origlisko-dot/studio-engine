// The device plan (D-068): where the 3D phone points on each frame of the tour it shows. The phone
// rests at each stop, drifts a few degrees while the screen scrolls between stops, and sways slowly
// all the way so its reflections move. Plain functions of the tour plan, so the tests check them
// without a browser.
export const DEVICE = {
  rest: 9, // degrees the phone leans at a stop, alternating sides
  drift: 16, // degrees it swings through between stops, towards the side it is leaving
  sway: 4, // degrees of sway, so reflections move while the phone rests
  swayPeriod: 240, // frames per full sway
};

const rad = (d) => (d * Math.PI) / 180;
const easeInOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * The phone's yaw on each frame of a tour, in radians.
 * @param {{frames:unknown[], holds:{from:number,to:number}[]}} plan  the frames and holds of a live or cached tour
 * @param {{rest:number, drift:number, sway:number, swayPeriod:number}} t  DEVICE
 * @returns {number[]}
 */
export function deviceYaw(plan, t = DEVICE) {
  const holds = plan.holds.map((h, s) => ({ ...h, side: s % 2 ? 1 : -1 }));
  return plan.frames.map((_, k) => {
    const sway = rad(t.sway * Math.sin((k / t.swayPeriod) * Math.PI * 2));
    const cur = holds.find((s) => k >= s.from && k < s.to);
    if (cur) return sway + rad(cur.side * t.rest);
    const prev = [...holds].reverse().find((s) => s.to <= k) || holds[0];
    const next = holds.find((s) => s.from > k);
    if (!next) return sway + rad(prev.side * t.rest);
    const x = (k - prev.to) / Math.max(1, next.from - prev.to);
    const from = prev.side * t.rest, to = next.side * t.rest;
    return sway + rad(from + (to - from) * easeInOut(x) + prev.side * t.drift * Math.sin(Math.PI * x));
  });
}
