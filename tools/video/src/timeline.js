// The scenes of a promo video and their lengths (D-066). Shared by the compositions and the Node tool, so what
// the tool reports and what the video shows agree. Every length is in frames at FPS.

export const FPS = 30;
export const STYLES = ['combined', 'phone', 'camera', 'kinetic', 'device', 'laptop', 'product'];
/** Styles that open with a line of the site. */
export const WITH_HOOK = ['combined', 'kinetic', 'device', 'laptop', 'product'];
/** Styles whose tour is on a 3D device (D-068, D-074). */
export const ON_DEVICE = ['device', 'laptop'];
export const END = 96; // the closing card
export const CROSSFADE = 10; // where the tour jumps between parts of the page far apart
export const EXIT = 14; // the phone or the page leaves while the closing card arrives

export const WORD_START = 6, WORD_STEP = 5; // the opening line: its first word, then one more every WORD_STEP frames

export const wordsOf = (text) => String(text || '').split(/\s+/).filter(Boolean);
/** The opening line's scene: long enough to read every word, and its card. */
export const hookFrames = (text) => Math.min(132, Math.max(90, 46 + wordsOf(text).length * 8));

/** The scenes of a video, in order, each with its first frame and length; and the whole length. */
export function scenes(props) {
  const list = [];
  if (props.hook) list.push({ kind: 'hook', frames: hookFrames(props.hook.text) });
  if (props.product) list.push({ kind: 'product', frames: Math.max(1, props.product.map.length) });
  if (props.tour) list.push({ kind: 'tour', frames: Math.max(1, props.tour.frames.length) });
  list.push({ kind: 'end', frames: END });
  let from = 0;
  for (const s of list) { s.from = from; from += s.frames; }
  return { scenes: list, total: from };
}
