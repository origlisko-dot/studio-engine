// Motion helpers for the promo scenes (D-066). Every movement follows the frame number only.
import { Easing, interpolate } from 'remotion';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

/** A value moved between keys [[frame, value], ...], eased in each step and held before the first and after the last. */
export function keyed(frame, keys, easing = Easing.inOut(Easing.cubic)) {
  if (!keys.length) return 0;
  if (keys.length === 1) return keys[0][1];
  return interpolate(frame, keys.map((k) => k[0]), keys.map((k) => k[1]), { ...CLAMP, easing });
}

/** 0 before a, rising to 1 at b, 1 until c, falling to 0 at d. */
export const fade = (frame, a, b, c, d) => interpolate(frame, [a, b, c, d], [0, 1, 1, 0], CLAMP);

/** 0 before a, 1 from b, eased. */
export const rise = (frame, a, b, easing = Easing.out(Easing.cubic)) => interpolate(frame, [a, b], [0, 1], { ...CLAMP, easing });
