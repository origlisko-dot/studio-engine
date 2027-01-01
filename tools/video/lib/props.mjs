// The props of one video (D-066), from what the capture read and photographed. Plain data: Remotion hands it to
// the composition (src/Promo.jsx), which draws it frame by frame.
import { FORMATS } from '../src/formats.js';
import { ON_DEVICE, WITH_HOOK, WORD_START, WORD_STEP, hookFrames, scenes, wordsOf } from '../src/timeline.js';
import { productProps } from './product.mjs';

// The only words of the tool's own that a video shows, in the site's language.
export const UI = { en: { sample: 'Sample content' }, he: { sample: 'תוכן לדוגמה' } };

/**
 * @param {{style:string, format:string, info:Object, tours:Record<string, Object>, hook:string, sample:boolean,
 *   assets:string, url:string}} o  tours: per device, {dir, files, plan, words}; assets: where the photographs and
 *   the site's files are served, ending with "/"
 */
export function promoProps({ style, format, info, tours, hook, sample, assets, url, product = null }) {
  if (!FORMATS[format]) throw new Error(`Unknown format: ${format}`);
  const lang = info.look.lang === 'he' ? 'he' : 'en';
  const device = style === 'camera' || style === 'laptop' ? 'desktop' : 'phone', tour = tours[device], phone = tours.phone;
  const model = ON_DEVICE.includes(style) ? tours[style] : null, card = model || phone;
  const withHook = WITH_HOOK.includes(style);
  if (style === 'product' && !product) throw new Error('The product style needs a product film.');
  const shown = product ? productProps(product, FORMATS[format].w, FORMATS[format].h, style !== 'product') : null;
  return {
    ...(shown ? { product: shown } : {}),
    style, format, dir: info.look.dir === 'rtl' ? 'rtl' : 'ltr', lang,
    look: { ...info.look, fonts: info.fonts.map((f) => ({ family: f.family, weight: f.weight, style: f.style, url: assets + f.path })) },
    title: info.title, text: UI[lang], sample: !!sample, assets,
    hook: withHook ? { text: hook, card: shown ? shown.dir + shown.files[0] : card.dir + card.files[0] } : null,
    tour: style === 'kinetic' || style === 'product' ? null : model
      ? { device: style, dir: model.dir, frames: model.files, cuts: model.plan.cuts, holds: model.plan.holds, words: tour.words, address: url, ...(model.opening ? { opening: model.opening } : {}) }
      : { device, dir: tour.dir, frames: tour.files, cuts: tour.plan.cuts, holds: tour.plan.holds, words: tour.words, address: url,
        ...(tour.plan.pages ? { turns: tour.plan.turns, pages: tour.plan.pages.map((p) => ({ from: p.from, address: url && p.file ? `${url}/${p.file}` : url })) } : {}) },
    end: { ...info.end, url },
  };
}

/**
 * Every video of a run: each style in each format, and the styles with an opening line once per line. `id` names
 * its composition (src/index.jsx; letters, digits and "-" only) and `name` its files (`<site>-<id>`). Its props
 * carry both, so a render the Studio starts finds the composition and writes where make.mjs would:
 * out/<site>/<site>-<id>.mp4.
 * @param {{site:string, styles:string[], formats:string[], hooks:string[]}} o  and promoProps()'s other fields
 * @returns {{id:string, name:string, style:string, format:string, props:Object}[]}
 */
export function videoList({ site, styles, formats, hooks, ...rest }) {
  return styles.flatMap((style) => formats.flatMap((format) => (WITH_HOOK.includes(style) ? hooks : [null]).map((hook, h) => {
    const id = `${style}-${format}${h ? `-hook${h + 1}` : ''}`, name = `${site}-${id}`;
    return { id, name, style, format, props: { ...promoProps({ ...rest, style, format, hook }), id, outName: `${site}/${name}` } };
  })));
}

/** A frame for the video's cover: its opening line in full with the card in place, or the tour's first stop. */
export function coverFrame(props) {
  const { scenes: list, total } = scenes(props);
  const hook = list.find((s) => s.kind === 'hook');
  // The laptop's cover waits until its lid is open.
  if (hook && props.tour && props.tour.opening && !props.product) return hook.from + hook.frames - 22;
  if (hook) return Math.min(hook.from + hookFrames(props.hook.text) - 22, WORD_START + wordsOf(props.hook.text).length * WORD_STEP + 30);
  const tour = list.find((s) => s.kind === 'tour' || s.kind === 'product');
  return tour ? Math.min(total - 1, tour.from + 40) : 0;
}

/** Frames for a quick look at a video without rendering it (--preview): the cover, each stop, and the closing card. */
export function previewFrames(props) {
  const { scenes: list, total } = scenes(props);
  const more = [];
  const tour = list.find((s) => s.kind === 'tour'), end = list.find((s) => s.kind === 'end');
  const prod = list.find((s) => s.kind === 'product');
  if (prod) for (const h of props.product.holds) more.push(prod.from + Math.round((h.from + h.to) / 2));
  if (tour) for (const h of props.tour.holds) more.push(tour.from + Math.round((h.from + h.to) / 2));
  // A reel: each site once, at its first stop.
  for (const s of list) if (s.kind === 'part') { const h = props.reel.parts[s.part].tour.holds[0]; more.push(s.from + Math.round((h.from + h.to) / 2)); }
  more.push(Math.min(total - 1, end.from + 60));
  // The cover always; another frame only when it is half a second or more from every frame kept.
  const kept = [coverFrame(props)];
  for (const f of more) if (kept.every((k) => Math.abs(f - k) >= 15)) kept.push(f);
  return kept.sort((a, b) => a - b);
}
