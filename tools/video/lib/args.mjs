// The command line of make.mjs (D-066).
import { parseArgs } from 'node:util';
import { FORMAT_NAMES } from '../src/formats.js';
import { REEL_STYLES, STYLES } from '../src/timeline.js';
import { REEL, REEL_TIMING } from './reel.mjs';
import { OUTPUTS } from './anim.mjs';

export const HELP = `Promo videos of a site exported by the FORM composer. Everything runs on this computer.

  node make.mjs [site.zip | site folder] [options]
      with no site: the newest studio-site*.zip in your Downloads folder

  --studio            open the videos in Remotion's Studio, to watch them and render each one there into
                      out/<site name>: every style in every format, unless --style or --formats says otherwise
  --no-open           with --studio: print the Studio's address instead of opening it in the browser
  --style <list>      combined, phone, camera, kinetic, device, laptop, product, or all (default: combined; with --studio, all)
                      combined: the opening line, then the site in a phone, then the closing card
                      phone: the site in a phone; camera: the computer layout in a window the camera moves around;
                      kinetic: the opening line and the closing card only
                      device: the opening line, then the site on a 3D phone under studio light, then the closing card
                      laptop: the opening line, then the computer layout on a 3D laptop that opens, then the closing card
                      product: the opening line, the site's product film with its chapter titles, the closing card
                      ("all" includes product only when a 3D story of the site shows a film)
  --with-product      play a shorter cut of the product film before the tour, in the other styles too
  --output <list>     mp4, gif, webp, or all (default: mp4). gif and webp are smaller moving pictures for
                      messages, 15 frames a second, looping
  --formats <list>    9x16, status, 4x5, 1x1, 16x9, or all (default: all)
  --pages <list>      the pages the tour goes through, in order: all, or addresses such as home,services,about
                      (default: the home page only). By default two stops a page, ten in all
  --stops <list>      the parts the tour stops at, by type (hero3d, story, features...) or id (default: chosen)
  --max-stops <n>     at most this many stops when the tool chooses them, 1 to 8 (default: 5); with --pages, up to 16 in all
  --seconds <s>       how long the tour rests at each stop, 1.2 to 6 (default: 2)
  --hooks <n>         1 to 3 versions with different opening lines from the site's words (default: 1)
  --sample            allow a site that still has sample copy: every frame then says "Sample content"
  --preview           a quick look: a few frames of each video as pictures, and preview.html to see them,
                      instead of the videos (a few times quicker)
  --out <folder>      where the videos go (default: out/<site name>)
  --browser <path>    the Chrome Headless Shell to use (default: the newest one Playwright downloaded)
  --scale <0.25-1>    render smaller, for a quick look (default: 1)
  --concurrency <n>   frames rendered at once (default: Remotion's choice)
  --fresh             photograph the site again even if this export was photographed before
  --help

A portfolio reel of several sites, in the order given (${REEL.min} to ${REEL.max}):
  node make.mjs --reel one.zip two.zip three.zip [options]
  --title <words>     the opening line (default: "Selected work", in the sites' language)
  --brand <name>      your studio's name, on the opening and the closing card
  --cta <words>       a line under your name on the closing card
  --contact <list>    up to three of an address, a phone number, an email or a wa.me link, separated by commas
  --accent <#rrggbb>  your colour on the opening and the closing card
  --lang <he|en>      the reel's language (default: the one most of its sites are in)
  --style <list>      ${REEL_STYLES.join(', ')}, or all (default: combined, also with --studio)
  --max-stops <n>     stops in each site, 1 to ${REEL.mostStops} (default: ${REEL.stops}); --seconds rests ${REEL_TIMING.hold} s at each by default
`;

/** The options, checked; or {help: true}. Throws with a message for the person at the keyboard. */
export function parseCli(argv) {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true, options: {
      style: { type: 'string', default: '' }, formats: { type: 'string', default: 'all' }, output: { type: 'string', default: 'mp4' }, stops: { type: 'string', default: '' },
      'max-stops': { type: 'string' }, seconds: { type: 'string' }, hooks: { type: 'string', default: '1' },
      sample: { type: 'boolean', default: false }, 'with-product': { type: 'boolean', default: false }, preview: { type: 'boolean', default: false }, out: { type: 'string', default: '' }, browser: { type: 'string', default: '' },
      scale: { type: 'string', default: '1' }, concurrency: { type: 'string', default: '' }, fresh: { type: 'boolean', default: false },
      pages: { type: 'string', default: '' }, reel: { type: 'boolean', default: false }, title: { type: 'string', default: '' }, brand: { type: 'string', default: '' },
      cta: { type: 'string', default: '' }, contact: { type: 'string', default: '' }, accent: { type: 'string', default: '' }, lang: { type: 'string', default: '' },
      studio: { type: 'boolean', default: false }, 'no-open': { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
    },
  });
  if (values.help) return { help: true };
  const reel = values.reel, pages = values.pages.split(',').map((x) => x.trim()).filter(Boolean);
  const own = ['title', 'brand', 'cta', 'contact', 'accent', 'lang'].filter((k) => values[k]);
  if (!reel && positionals.length > 1) throw new Error('Give one site: the ZIP that "Export site" made, or its folder. For one reel of several sites, add --reel. (--help lists the options.)');
  if (!reel && own.length) throw new Error(`--${own[0]} is for a reel of several sites (--reel). A video of one site takes its words and colours from the site.`);
  if (reel) {
    if (positionals.length < REEL.min || positionals.length > REEL.max) throw new Error(`--reel takes ${REEL.min} to ${REEL.max} sites: node make.mjs --reel one.zip two.zip three.zip`);
    const not = [values.stops && '--stops', pages.length && '--pages', values['with-product'] && '--with-product', values.hooks !== '1' && '--hooks'].filter(Boolean);
    if (not.length) throw new Error(`${not.join(', ')} ${not.length > 1 ? 'are' : 'is'} for a video of one site, not for a reel.`);
    if (values.accent && !/^#?[0-9a-f]{6}$/i.test(values.accent)) throw new Error('--accent must be a colour such as "#d8fc83"');
    if (values.lang && !['he', 'en'].includes(values.lang)) throw new Error('--lang must be he or en');
    for (const [k, most] of [['title', 72], ['brand', 40], ['cta', 90], ['contact', 160]]) if ([...values[k].trim()].length > most) throw new Error(`--${k} takes up to ${most} characters`);
  }
  if (values['no-open'] && !values.studio) throw new Error('--no-open goes with --studio.');
  if (values.studio && values.preview) throw new Error('--studio and --preview do not go together: the Studio shows every frame.');
  if (values.studio && (values.out || values.scale !== '1' || values.concurrency)) throw new Error('--out, --scale and --concurrency are for rendering here; in the Studio they are set in its Render dialog.');
  if (values.studio && values.output !== 'mp4') throw new Error('--output is for rendering here; in the Studio the kind of file is chosen in its Render dialog.');
  const list = (v, all, name) => {
    const xs = v.trim() === 'all' ? all : v.split(',').map((x) => x.trim()).filter(Boolean), bad = xs.filter((x) => !all.includes(x));
    if (bad.length || !xs.length) throw new Error(`--${name}: "${bad.join(', ') || v}" is not one of ${all.join(', ')}, all`);
    return [...new Set(xs)];
  };
  const num = (v, name, lo, hi) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`--${name} must be a number from ${lo} to ${hi}`);
    return n;
  };
  const asked = values.style || (values.studio && !reel ? 'all' : 'combined');
  const maxStops = values['max-stops'], seconds = values.seconds ?? (reel ? String(REEL_TIMING.hold) : '2');
  return {
    ...(pages.length ? { pages, maxGiven: maxStops != null } : {}),
    ...(reel ? { reel: { inputs: positionals, title: values.title.trim(), brand: values.brand.trim(), cta: values.cta.trim(), contact: values.contact.trim(),
      accent: values.accent ? `#${values.accent.replace('#', '')}` : '', lang: values.lang } } : {}),
    allStyles: asked.trim() === 'all', outputs: list(values.output, OUTPUTS, 'output'), withProduct: values['with-product'],
    input: positionals[0] || '', studio: values.studio, open: !values['no-open'],
    styles: list(asked, reel ? REEL_STYLES : STYLES, 'style'), formats: list(values.formats, FORMAT_NAMES, 'formats'),
    stops: values.stops.split(',').map((x) => x.trim()).filter(Boolean), maxStops: reel ? Math.round(num(maxStops ?? String(REEL.stops), 'max-stops', 1, REEL.mostStops)) : Math.round(num(maxStops ?? '5', 'max-stops', 1, pages.length ? 16 : 8)),
    seconds: num(seconds, 'seconds', 1.2, 6), hooks: Math.round(num(values.hooks, 'hooks', 1, 3)), sample: values.sample, preview: values.preview,
    out: values.out, browser: values.browser, scale: num(values.scale, 'scale', 0.25, 1), fresh: values.fresh,
    concurrency: values.concurrency ? Math.round(num(values.concurrency, 'concurrency', 1, 64)) : null,
  };
}
