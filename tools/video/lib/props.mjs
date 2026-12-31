// The props of one video (D-066), from what the capture read and photographed. Plain data: Remotion hands it to
// the composition (src/Promo.jsx), which draws it frame by frame.
import { FORMATS } from '../src/formats.js';
import { WORD_START, WORD_STEP, hookFrames, scenes, wordsOf } from '../src/timeline.js';

// The only words of the tool's own that a video shows, in the site's language.
export const UI = { en: { sample: 'Sample content' }, he: { sample: 'תוכן לדוגמה' } };

/**
 * @param {{style:string, format:string, info:Object, tours:Record<string, Object>, hook:string, sample:boolean,
 *   assets:string, url:string}} o  tours: per device, {dir, files, plan, words}; assets: where the photographs and
 *   the site's files are served, ending with "/"
 */
export function promoProps({ style, format, info, tours, hook, sample, assets, url }) {
  if (!FORMATS[format]) throw new Error(`Unknown format: ${format}`);
  const lang = info.look.lang === 'he' ? 'he' : 'en';
  const device = style === 'camera' ? 'desktop' : 'phone', tour = tours[device], phone = tours.phone;
  const withHook = style === 'kinetic' || style === 'combined' || style === 'device';
  return {
    style, format, dir: info.look.dir === 'rtl' ? 'rtl' : 'ltr', lang,
    look: { ...info.look, fonts: info.fonts.map((f) => ({ family: f.family, weight: f.weight, style: f.style, url: assets + f.path })) },
    title: info.title, text: UI[lang], sample: !!sample, assets,
    hook: withHook ? { text: hook, card: (style === 'device' ? tours.device : phone).dir + (style === 'device' ? tours.device : phone).files[0] } : null,
    tour: style === 'kinetic' ? null : style === 'device'
      ? { device: 'device', dir: tours.device.dir, frames: tours.device.files, cuts: tours.device.plan.cuts, holds: tours.device.plan.holds, words: tour.words, address: url }
      : { device, dir: tour.dir, frames: tour.files, cuts: tour.plan.cuts, holds: tour.plan.holds, words: tour.words, address: url },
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
  return styles.flatMap((style) => formats.flatMap((format) => (style === 'combined' || style === 'kinetic' || style === 'device' ? hooks : [null]).map((hook, h) => {
    const id = `${style}-${format}${h ? `-hook${h + 1}` : ''}`, name = `${site}-${id}`;
    return { id, name, style, format, props: { ...promoProps({ ...rest, style, format, hook }), id, outName: `${site}/${name}` } };
  })));
}

/** A frame for the video's cover: its opening line in full with the card in place, or the tour's first stop. */
export function coverFrame(props) {
  const { scenes: list, total } = scenes(props);
  const hook = list.find((s) => s.kind === 'hook');
  if (hook) return Math.min(hook.from + hookFrames(props.hook.text) - 22, WORD_START + wordsOf(props.hook.text).length * WORD_STEP + 30);
  const tour = list.find((s) => s.kind === 'tour');
  return tour ? Math.min(total - 1, tour.from + 40) : 0;
}

/** Frames for a quick look at a video without rendering it (--preview): the cover, each stop, and the closing card. */
export function previewFrames(props) {
  const { scenes: list, total } = scenes(props);
  const more = [];
  const tour = list.find((s) => s.kind === 'tour'), end = list.find((s) => s.kind === 'end');
  if (tour) for (const h of props.tour.holds) more.push(tour.from + Math.round((h.from + h.to) / 2));
  more.push(Math.min(total - 1, end.from + 60));
  // The cover always; another frame only when it is half a second or more from every frame kept.
  const kept = [coverFrame(props)];
  for (const f of more) if (kept.every((k) => Math.abs(f - k) >= 15)) kept.push(f);
  return kept.sort((a, b) => a - b);
}
