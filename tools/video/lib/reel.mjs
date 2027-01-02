// A portfolio reel of several sites (D-078, --reel): an opening with the sites fanned out, a short stretch of each
// site in its own colours and fonts, and a closing card with all of them and the studio's own details. Each site's
// words come from that site; the studio's come only from the command line.
import { createHash } from 'node:crypto';
import { contrast, inkOn, parse } from '../src/color.js';
import { FORMATS } from '../src/formats.js';
import { ON_DEVICE, WIPE, WITH_HOOK } from '../src/timeline.js';
import { canStop, shownUrl, TIMING, tourPlan, WORTH } from './plan.mjs';
import { UI } from './props.mjs';
import { nameOf } from './site.mjs';

export const REEL = { min: 2, max: 10, stops: 2, mostStops: 4 };
/** A stretch of a reel moves quicker than a tour of one site. */
export const REEL_TIMING = { ...TIMING, intro: 16, hold: 1.6, perChapter: 0.6, scrubMin: 2.4, scrubMax: 3.2, cutAt: 1.6, moveMin: 14, moveMax: 24 };
/** The few words of the tool's own in a reel. */
export const REEL_UI = { en: { title: 'Selected work' }, he: { title: 'עבודות נבחרות' } };
export const REEL_LOOK = { bg: '#111312', ink: '#f3f1ea', accent: '#d8fc83', font: 'Rubik, Arial, sans-serif', display: 'Rubik, Arial, sans-serif', weight: 700 };
const REEL_FONT = { family: 'Rubik', weight: '300 900', style: 'normal', path: 'vendor/fonts/rubik.woff2' };

const clean = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
const inLang = (v, lang) => (typeof v === 'string' ? clean(v) : v && typeof v === 'object' ? clean(v[lang] || v.en || v.he) : '');

/** The reel's language: the one asked for, else the one most of its sites are in (the first site's on a tie). */
export function reelLang(langs, asked = '') {
  if (asked) return asked;
  const ls = langs.map((l) => (l === 'he' ? 'he' : 'en')), he = ls.filter((l) => l === 'he').length;
  return he * 2 === ls.length ? ls[0] : he * 2 > ls.length ? 'he' : 'en';
}

/** What a site is called in the reel: its business name, its header's brand, or the first part of its title. */
export function reelName(site, info) {
  const title = clean(info.title) || inLang(site.title, info.look.lang);
  return inLang(site.business && site.business.name, info.look.lang) || clean(info.end && info.end.brand) || clean(title.split(/\s+[|–—-]\s+/)[0]) || title;
}

/** The stops of one site's stretch: its opening, then its most telling parts. Calls to action come last in worth. */
export function reelStops(sections, max = REEL.stops) {
  const cands = sections.filter(canStop);
  if (!cands.length) return [];
  const worth = (s) => (['cta', 'contact', 'form'].includes(s.type) ? 1 : WORTH[s.type]);
  const [first, ...rest] = cands;
  const more = rest.sort((a, b) => worth(b) - worth(a) || sections.indexOf(a) - sections.indexOf(b)).slice(0, Math.max(0, max - 1));
  return [first, ...more.sort((a, b) => sections.indexOf(a) - sections.indexOf(b))];
}

/** The plan of one stretch, with WIPE frames more at its end for the next site to wipe in over. */
export function reelPlan(device, stops, t = REEL_TIMING) {
  const plan = stops.length ? tourPlan(device, stops, t) : tourPlan({ ...device, sections: [{ uid: '', top: 0, height: 0 }] }, [{ uid: '' }], t);
  const last = plan.frames[plan.frames.length - 1];
  for (let k = 0; k < WIPE; k++) plan.frames.push({ y: last.y, stop: last.stop });
  const h = plan.holds[plan.holds.length - 1];
  h.to += WIPE;
  return plan;
}

/** The studio's contact details, as given: up to three, separated by commas. Each {kind, text}. */
export function contacts(v) {
  return String(v || '').split(',').map(clean).filter(Boolean).slice(0, 3).map((c) => {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return { kind: 'mail', text: c };
    if (/^\+?[\d\s().-]{7,20}$/.test(c)) return { kind: 'phone', text: c };
    const wa = /^(?:https?:\/\/)?wa\.me\/(\d{6,15})/i.exec(c);
    if (wa) return { kind: 'chat', text: `+${wa[1]}` };
    const url = shownUrl(/^https?:\/\//i.test(c) ? c : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(c) ? `https://${c}` : '');
    return url ? { kind: 'link', text: url } : { kind: '', text: c };
  });
}

/** A folder name for a reel: after the studio when named, and a mark of which sites it holds. */
export function reelFolder(brand, hashes) {
  const mark = createHash('sha256').update(hashes.join(',')).digest('hex').slice(0, 6);
  return `${clean(brand) ? `${nameOf(`${clean(brand).replace(/[\\/]/g, ' ')}.x`).slice(0, 40)}-` : ''}reel-${mark}`;
}

/** The look of the opening and the closing card. An accent too faint on the dark ground is not used for words. */
export function reelLook(accent, assets) {
  const a = parse(accent) && contrast(accent, REEL_LOOK.bg) >= 3 ? accent : REEL_LOOK.accent;
  return { ...REEL_LOOK, accent: a, fonts: [{ family: REEL_FONT.family, weight: REEL_FONT.weight, style: REEL_FONT.style, url: assets + REEL_FONT.path }] };
}

const fontKey = (f) => `${f.family}|${f.weight}|${f.style}|${f.path.split('/').pop()}`;

/**
 * The props of one reel.
 * @param {{style:string, format:string, lang:string, title:string, brand:string, cta:string, contact:string, accent:string,
 *   sample:boolean, assets:string, sites:{name:string, url:string, info:Object, tours:Object, at:string}[]}} o
 *   at: where this site's files and photographs are served below `assets` ("s0/")
 */
export function reelProps({ style, format, lang, title, brand, cta, contact, accent, sample, assets, sites }) {
  if (!FORMATS[format]) throw new Error(`Unknown format: ${format}`);
  const device = style === 'camera' || style === 'laptop' ? 'desktop' : 'phone';
  const look = reelLook(accent, assets), fonts = new Map(look.fonts.map((f) => [fontKey({ ...f, path: f.url }), f]));
  const parts = sites.map(({ name, url, info, tours, at }) => {
    for (const f of info.fonts) if (!fonts.has(fontKey(f))) fonts.set(fontKey(f), { family: f.family, weight: f.weight, style: f.style, url: assets + at + f.path });
    const flat = tours[device], shown = ON_DEVICE.includes(style) ? tours[style] : flat;
    const line = clean(info.look.h1) || clean((flat.words[0] || {}).text);
    const { h1: _h1, ...own } = info.look;
    // A site whose accent cannot be read on its ground writes its number in its ink.
    const mark = parse(own.accent) && contrast(own.accent, own.bg) >= 2 ? own.accent : own.ink || inkOn(own.bg);
    return {
      name, line: line.toLowerCase() === name.toLowerCase() ? '' : line, url, dir: own.dir === 'rtl' ? 'rtl' : 'ltr', look: { ...own, mark },
      card: at + flat.dir + flat.files[0],
      tour: { device: ON_DEVICE.includes(style) ? style : device, dir: at + shown.dir, frames: shown.files, cuts: shown.plan.cuts, holds: shown.plan.holds, words: [], address: url },
    };
  });
  const head = clean(title) || REEL_UI[lang].title;
  return {
    style, format, dir: lang === 'he' ? 'rtl' : 'ltr', lang, look: { ...look, fonts: [...fonts.values()] },
    title: head, text: UI[lang], sample: !!sample, assets,
    hook: WITH_HOOK.includes(style) ? { text: head, card: parts[0].card } : null, tour: null,
    reel: { parts, shape: device, brand: clean(brand) },
    end: { brand: clean(brand) || head, heading: clean(cta), contacts: contacts(contact) },
  };
}

/** Every reel of a run, named as videoList() names videos. */
export function reelList({ site, styles, formats, ...rest }) {
  return styles.flatMap((style) => formats.map((format) => {
    const id = `reel-${style}-${format}`, name = `${site}-${style}-${format}`;
    return { id, name, style, format, props: { ...reelProps({ ...rest, style, format }), id, outName: `${site}/${name}` } };
  }));
}

/** The words for the post that goes with a reel. */
export function reelPost(props, given = '') {
  const lines = props.reel.parts.map((p) => `• ${[p.name, p.url].filter(Boolean).join(' · ')}`);
  return `${[[props.reel.brand, props.title].filter(Boolean).join(' · '), lines.join('\n'), [props.end.heading, clean(given)].filter(Boolean).join('\n')].filter(Boolean).join('\n\n')}\n`;
}
