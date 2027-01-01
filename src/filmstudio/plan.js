// What the film studio renders (v0.26, D-070): the choices, the ready-made camera moves, and where the camera
// is on each frame. Plain functions, with no page and no 3D code.

export const SHAPES = ['cylinder', 'bottle', 'vase', 'capsule', 'torus', 'knot', 'sphere'];
/** Shapes whose parts can come apart. */
export const PARTS = ['cylinder', 'bottle'];
// Glass is left out: it shows what is behind it, and behind a film's product there is nothing.
export const MATERIALS = ['carpaint', 'metal', 'brushed', 'gold', 'pearl', 'obsidian', 'ceramic', 'rubber', 'fabric', 'iridescent', 'satin', 'clay'];
export const LIGHTINGS = ['softbox', 'threepoint', 'rim', 'gallery', 'noir', 'sunset', 'room'];
export const MIN_CHAPTERS = 2, MAX_CHAPTERS = 8;

/** Each camera setting's range: [min, max, step]. az and el in degrees, dist in framing distances, ty in framing sizes. */
export const RANGES = { az: [-360, 720, 1], el: [2, 80, 1], dist: [0.6, 1.8, 0.01], ty: [-0.3, 0.4, 0.01], explode: [0, 1, 0.05] };
/** A chapter's own light (D-073): `light`, one of LIGHTINGS or '' for the film's, and `gain`, its strength. */
export const GAIN = [0.4, 1.8, 0.05];

/** How a film is rendered. `frames` counts both ends. */
export const QUALITIES = {
  draft: { wide: [960, 540], tall: [432, 768], frames: 48, tier: 'medium', samples: 1 },
  standard: { wide: [1280, 720], tall: [720, 1280], frames: 90, tier: 'high', samples: 4 },
  fine: { wide: [1600, 900], tall: [720, 1280], frames: 120, tier: 'high', samples: 12 },
};
/** In the tall shape the product sits higher, above the words, and nearer. AIM scales `ty` to the stage's units. */
export const TALL_UP = 0.26, TALL_NEAR = 0.78, AIM = 0.5;

const clamp = (v, [lo, hi], d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
/** A chapter's camera and light, each value inside its range. */
export function cleanShot(s = {}) {
  const o = s && typeof s === 'object' ? s : {};
  return { az: clamp(o.az, RANGES.az, 30), el: clamp(o.el, RANGES.el, 12), dist: clamp(o.dist, RANGES.dist, 1), ty: clamp(o.ty, RANGES.ty, 0), explode: clamp(o.explode, RANGES.explode, 0),
    light: LIGHTINGS.includes(o.light) ? o.light : '', gain: clamp(o.gain, GAIN, 1) };
}

// Ready-made moves, as keys over the whole film (0..1). Any number of chapters is spread along them.
const K = (az, el, dist, ty = 0, explode = 0) => ({ az, el, dist, ty, explode });
export const MOVES = {
  descend: [K(40, 62, 1.15), K(10, 14, 1), K(-40, 8, 0.95, 0.04), K(-80, 18, 0.72, 0.22), K(-130, 10, 1.08)],
  turn: [K(0, 12, 1), K(360, 12, 1)],
  sweep: [K(-50, 10, 1.05), K(-15, 16, 0.92, 0.05), K(20, 8, 0.92, 0.02), K(50, 12, 1.05)],
  rise: [K(20, 3, 0.85, -0.15), K(60, 10, 0.9, 0), K(100, 22, 0.9, 0.18), K(140, 40, 1.1, 0.05)],
  apart: [K(30, 14, 1.05), K(0, 10, 1), K(-30, 16, 1.5, 0.2, 1), K(-60, 20, 1.3, 0.25, 1), K(-90, 10, 1.08)],
};
const FIELDS = Object.keys(RANGES);
const mix = (a, b, x) => Object.fromEntries(FIELDS.map((f) => [f, a[f] + (b[f] - a[f]) * x]));
function along(keys, x) {
  const p = Math.min(1, Math.max(0, x)) * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(p));
  return mix(keys[i], keys[i + 1], p - i);
}
const tidy = (s) => cleanShot({ az: Math.round(s.az), el: Math.round(s.el), dist: +s.dist.toFixed(2), ty: +s.ty.toFixed(2), explode: +s.explode.toFixed(2) });
export const countOf = (n) => Math.min(MAX_CHAPTERS, Math.max(MIN_CHAPTERS, Math.round(Number(n)) || 5));
/** `n` chapters spread along a list of shots. */
export const spread = (keys, n) => { const c = countOf(n); return Array.from({ length: c }, (_, i) => tidy(along(keys, i / (c - 1)))); };
/** The chapters of a ready-made move. */
export const moveShots = (name, n) => spread(MOVES[name] || MOVES.descend, n);
/** `shots` with the light of the chapters `from`, each taking that of the chapter nearest it along the film. */
export function keepLight(shots, from) {
  if (!from || !from.length) return shots;
  return shots.map((s, i) => { const o = cleanShot(from[Math.round((i / Math.max(1, shots.length - 1)) * (from.length - 1))]); return { ...s, light: o.light, gain: o.gain }; });
}

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
/**
 * The camera at `t`, where chapter i is at t = i. Angles are followed as written, so 0 to 360 is a whole turn.
 * The camera eases into each chapter and rests there.
 */
export function shotAt(shots, t) {
  if (shots.length < 2) return cleanShot(shots[0]);
  const p = Math.min(shots.length - 1, Math.max(0, t)), i = Math.min(shots.length - 2, Math.floor(p));
  return mix(shots[i], shots[i + 1], ease(p - i));
}

/**
 * The light at `t`: {a, b, x, gain}, `x` of the way from preset `a` to preset `b`. `base` is the film's own.
 * The change is spread over the whole move between two chapters, and each chapter rests in its own light.
 */
export function lightAt(shots, t, base) {
  const of = (s) => (s && s.light) || base, g = (s) => (s && typeof s.gain === 'number' ? s.gain : 1);
  if (shots.length < 2) return { a: of(shots[0]), b: of(shots[0]), x: 0, gain: g(shots[0]) };
  const p = Math.min(shots.length - 1, Math.max(0, t)), i = Math.min(shots.length - 2, Math.floor(p)), u = p - i, x = u * u * (3 - 2 * u);
  const a = of(shots[i]), b = of(shots[i + 1]), gain = g(shots[i]) + (g(shots[i + 1]) - g(shots[i])) * x;
  if (a === b || x <= 0) return { a, b: a, x: 0, gain };
  return x >= 1 ? { a: b, b, x: 0, gain } : { a, b, x, gain };
}

/** The frame each of `n` chapters falls on, in a film of `frames` frames. */
export const chapterFrames = (n, frames) => Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * (frames - 1)));
/** The time (in chapters) of frame f, so that each chapter's frame shows exactly its shot. */
export function timeAt(f, marks) {
  let i = 0;
  while (i < marks.length - 2 && f > marks[i + 1]) i++;
  return i + Math.min(1, Math.max(0, (f - marks[i]) / (marks[i + 1] - marks[i])));
}

/** Seconds left, from the time `done` frames took. */
export const secondsLeft = (ms, done, total) => (done > 0 ? Math.max(0, Math.round(((ms / done) * (total - done)) / 1000)) : 0);

const pick = (v, list, d) => (list.includes(v) ? v : d);
/**
 * Everything a film was made from, kept with it so it can be edited (D-073). `model` is the name of the GLB
 * kept beside it, or ''. Returns null for anything that is not such a record.
 */
export function cleanRecipe(r) {
  if (!r || typeof r !== 'object' || r.v !== 1 || !Array.isArray(r.shots) || r.shots.length < MIN_CHAPTERS || r.shots.length > MAX_CHAPTERS) return null;
  const model = typeof r.model === 'string' ? r.model.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 60) : '';
  const material = model && r.material === '' ? '' : pick(r.material, MATERIALS, 'carpaint');
  return {
    v: 1, shape: pick(r.shape, SHAPES, 'cylinder'), model, material,
    color: material && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '',
    lighting: pick(r.lighting, LIGHTINGS, 'softbox'),
    move: r.move === 'custom' || Object.hasOwn(MOVES, r.move) ? r.move : 'custom',
    quality: Object.hasOwn(QUALITIES, r.quality) ? r.quality : 'standard',
    shots: r.shots.map(cleanShot),
  };
}
/** What decides a film's pixels: two renders with the same key (and the same model) make the same frames. */
export function recipeKey(r, q) {
  const c = cleanRecipe(r);
  return JSON.stringify([c.model ? '' : c.shape, c.material, c.color, c.lighting, c.shots, q.wide, q.tall, q.frames, q.tier, q.samples]);
}
