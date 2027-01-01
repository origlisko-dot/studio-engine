// Project files (v0.16, D-054): the whole site in one file, with its photos, notes and status marks, to keep
// a copy outside the browser and to carry the work to another computer. A project file is a ZIP that
// Explorer, Finder and unzip open:
//   form-project.json   {format: 'form-project', version: 1, app, saved, site, images[]}
//   assets/…            the photos, named as in an exported site (imageref.js): <id>.<ext> and <id>-800.<ext>
//   assets/films/film-…/  the films made in the film studio that the site uses (D-070), with their settings and model (D-073)
//   README.txt          what the file is and how to open it, in English and Hebrew
// Opening also takes an exported site (its site.json and assets/) or a site.json on its own. The site inside
// is checked as a share link is (validateSite) and each photo as images.js checks one. Nothing in the file is
// run, and its words are shown as text, never as markup.
import { zipFiles, readZip } from './zip.js';
import { validateSite } from './share.js';
import { imageRef, imageFiles, refsIn, withFocus, IMG_ID_RE, SMALL_WIDTH } from './imageref.js';
import { getImage, importImage } from './images.js';
import { allSections } from './pages.js';
import { filmOf, ownFilmsIn, modelOf, modelsIn } from './sections.js';
import { getFilm, filmEntries, importFilm } from './films.js';
import { getModel, modelEntries, importModel } from './models.js';

export const PROJECT_JSON = 'form-project.json';
export const MAX_FILE = 300 * 1024 * 1024;
const MAX_JSON = 8 * 1024 * 1024, MAX_PHOTO = 40 * 1024 * 1024, MAX_SECTIONS = 200;
/** An error the composer can explain: code 'big' (over MAX_FILE), 'bad' (not a site file) or 'damaged'. */
const fail = (code) => Object.assign(new Error(`project: ${code}`), { code });

/** The site's name for people: the business name, else the page title, in the site's language first. */
export function siteName(site) {
  const lang = site && site.lang === 'he' ? 'he' : 'en';
  const pick = (v) => (v && typeof v === 'object' ? v[lang] || v.en || v.he || '' : '');
  return Array.from(String(pick(site && site.business && site.business.name) || pick(site && site.title) || '').replace(/\s+/g, ' ').trim()).slice(0, 80).join('');
}

/** A name for a project file saved at `date`: the site's name, "project", the date and the time. */
export function projectFileName(site, uiLang, date = new Date()) {
  // Characters Windows refuses in file names, and direction controls, which can disguise an extension.
  const clean = siteName(site).replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
  const name = Array.from(clean).slice(0, 60).join('').trim();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`;
  return `${name || (uiLang === 'he' ? 'אתר' : 'site')} - ${uiLang === 'he' ? 'פרויקט' : 'project'} ${stamp}.zip`;
}

function readme(site, photos, version, date) {
  const name = siteName(site) || '-', when = `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  return [
    'FORM project file', '',
    `Site: ${name}`, `Saved: ${when}`, `Photos: ${photos}`, `FORM ${version}`, '',
    'This file holds a whole site from the FORM composer: its pages, words, settings, photos, notes and status marks.',
    'It is a working copy, not the website. To publish, open it in the composer and use "Export site".',
    'To carry on, here or on another computer: in the composer choose "Open project…" and pick this file. There is no need to unzip it.',
    'Notes and status marks are for the team and the client. They are in this file, and never in an exported site.', '',
    '----', '',
    'קובץ פרויקט של FORM', '',
    `אתר: ${name}`, `נשמר: ${when}`, `תמונות: ${photos}`, `FORM ${version}`, '',
    'בקובץ הזה נמצא אתר שלם מבונה העמודים של FORM: העמודים, המילים, ההגדרות, התמונות, ההערות והסימונים.',
    'זה עותק עבודה ולא האתר עצמו. כדי לפרסם, פתחו אותו בבונה העמודים והשתמשו ב"ייצוא אתר".',
    'כדי להמשיך לעבוד, כאן או במחשב אחר: בבונה העמודים בחרו "פתיחת פרויקט…" ואת הקובץ הזה. אין צורך לחלץ אותו.',
    'ההערות והסימונים מיועדים לצוות וללקוח. הם נמצאים בקובץ הזה, ואף פעם לא באתר מיוצא.', '',
  ].join('\n');
}

/**
 * The project file of a site, and what went into it.
 * @param {Object} site  a snapshot of the site; it goes into the file as it is, notes and marks included
 * @param {{version?:string, date?:Date}} [opts]
 * @returns {Promise<{data:Uint8Array, photos:number, missing:number}>}  missing: photos the site uses that are not on this device
 */
export async function buildProject(site, { version = '', date = new Date() } = {}) {
  const files = [], images = [];
  let missing = 0;
  for (const ref of refsIn(allSections(site)).values()) {
    const rec = await getImage(ref.id);
    const own = rec && rec.full ? imageRef({ id: ref.id, w: rec.w, h: rec.h, ext: rec.ext }) : null;
    const f = own && imageFiles(own);
    if (!f || (f.small && !rec.small)) { missing++; continue; }
    files.push({ name: f.full, data: new Uint8Array(await rec.full.arrayBuffer()) });
    if (f.small) files.push({ name: f.small, data: new Uint8Array(await rec.small.arrayBuffer()) });
    images.push({ id: own.id, ext: own.ext, w: own.w, h: own.h, name: rec.name || '' });
  }
  let films = 0, filmsMissing = 0;
  for (const id of ownFilmsIn(allSections(site))) {
    const rec = await getFilm(id);
    if (rec) { files.push(...await filmEntries(rec, { withSource: true })); films++; } else filmsMissing++;
  }
  let models = 0, modelsMissing = 0;
  for (const id of modelsIn(allSections(site))) {
    const rec = await getModel(id);
    if (rec) { files.push(...await modelEntries(rec, { withFacts: true })); models++; } else modelsMissing++;
  }
  const manifest = { format: 'form-project', version: 1, app: version, saved: date.toISOString(), site, images };
  const data = zipFiles([{ name: PROJECT_JSON, data: JSON.stringify(manifest, null, 2) }, ...files, { name: 'README.txt', data: readme(site, images.length, version, date) }], date);
  return { data, photos: images.length, missing, films, filmsMissing, models, modelsMissing };
}

/** The site in a parsed file: a project manifest's `site`, or the object itself (a site.json). */
function fromJson(o) {
  const project = !!o && typeof o === 'object' && o.format === 'form-project' && !!o.site && typeof o.site === 'object';
  const site = validateSite(project ? o.site : o, { maxSections: MAX_SECTIONS });
  if (!site) throw fail('bad');
  const labels = new Map();
  if (project && Array.isArray(o.images)) for (const x of o.images) if (x && IMG_ID_RE.test(x.id) && typeof x.name === 'string') labels.set(x.id, x.name.slice(0, 120));
  const saved = project && typeof o.saved === 'string' && o.saved.length <= 40 && !Number.isNaN(Date.parse(o.saved)) ? o.saved : '';
  const app = project && typeof o.app === 'string' && /^[\w.-]{1,20}$/.test(o.app) ? o.app : '';
  return { site, project, labels, saved, app, used: refsIn(allSections(site)).size };
}

async function readArchive(file) {
  let entries;
  try { entries = await readZip(file); } catch { throw fail('bad'); }
  const byName = new Map(entries.filter((e) => !e.name.startsWith('__MACOSX/')).map((e) => [e.name, e]));
  // The manifest at the top, or inside the one folder that unzipping and zipping again often adds.
  let at = null;
  for (const want of [PROJECT_JSON, 'site.json']) {
    if (byName.has(want)) { at = { prefix: '', want }; break; }
    const nested = [...byName.keys()].filter((n) => n.split('/').length === 2 && n.endsWith(`/${want}`));
    if (nested.length === 1) { at = { prefix: nested[0].slice(0, -want.length), want }; break; }
  }
  if (!at) throw fail('bad');
  let o;
  try { o = JSON.parse(new TextDecoder().decode(await byName.get(at.prefix + at.want).read(MAX_JSON))); }
  catch (e) { throw fail(e && e.code === 'damaged' ? 'damaged' : 'bad'); }
  const r = fromJson(o);
  // Only the photos the site uses, looked up by the names an export gives them; any other entry is ignored.
  const photos = new Map();
  for (const ref of refsIn(allSections(r.site)).values()) {
    const full = byName.get(at.prefix + imageFiles(ref).full), small = byName.get(`${at.prefix}assets/${ref.id}-${SMALL_WIDTH}.${ref.ext}`);
    if (full) photos.set(ref.id, { full, small: small || null, name: r.labels.get(ref.id) || '' });
  }
  const films = new Map();
  for (const id of ownFilmsIn(allSections(r.site))) {
    const dir = at.prefix + filmOf(id).src;
    if (byName.has(`${dir}film.json`)) films.set(id, (name, max) => { const e = byName.get(dir + name); return e ? e.read(max) : null; });
  }
  const models = new Map();
  for (const id of modelsIn(allSections(r.site))) {
    const at2 = `${at.prefix}assets/models/${id}.`;
    if (byName.has(`${at2}glb`)) models.set(id, (ext, max) => { const e = byName.get(at2 + ext); return e ? e.read(max) : null; });
  }
  return { kind: at.want === PROJECT_JSON && r.project ? 'project' : 'export', site: r.site, photos, films, models, used: r.used, saved: r.saved, app: r.app };
}

/**
 * Read a file chosen to open: a project file, an exported site (ZIP) or a site.json. The photos are only
 * listed here; importProject reads them after the person has confirmed.
 * @param {Blob} file
 * @returns {Promise<{kind:'project'|'export'|'json', site:Object, photos:Map<string,{full:Object, small:Object|null, name:string}>, used:number, saved:string, app:string}>}
 *   used: how many photos the site uses; photos: those of them that the file has. Throws an error with a `code` (see fail).
 */
export async function readProject(file) {
  if (!file || !file.size) throw fail('bad');
  if (file.size > MAX_FILE) throw fail('big');
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) return readArchive(file);
  if (file.size > MAX_JSON) throw fail('bad');
  let o;
  try { o = JSON.parse(await file.text()); } catch { throw fail('bad'); }
  const r = fromJson(o);
  return { kind: 'json', site: r.site, photos: new Map(), films: new Map(), used: r.used, saved: r.saved, app: r.app };
}

/**
 * Store the photos of a file read by readProject on this device, and return the site to open. Each photo
 * reference then points at the stored photo, with its decoded size. Its id changes only when this device
 * had a different photo under it, or when the photo had to be resized.
 * @param {Awaited<ReturnType<typeof readProject>>} r
 * @param {(done:number, total:number)=>void} [onProgress]
 * @returns {Promise<{site:Object, stored:number, failed:number, missing:number}>}
 *   failed: photos in the file that could not be read or kept; missing: photos the site uses that the file does not have
 */
export async function importProject(r, onProgress) {
  const map = new Map();
  let failed = 0, done = 0;
  for (const [id, f] of r.photos) {
    if (onProgress) onProgress(done, r.photos.size);
    try {
      const full = await f.full.read(MAX_PHOTO);
      const small = f.small ? await f.small.read(MAX_PHOTO).catch(() => null) : null;
      map.set(id, await importImage({ id, full, small, name: f.name }));
    } catch { failed++; }
    done++;
  }
  const fix = (v) => (Array.isArray(v) ? v.map(fix) : v && typeof v === 'object'
    ? (imageRef(v) && map.has(v.id) ? withFocus({ ...map.get(v.id) }, v) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v);
  const site = fix(r.site), kept = new Map();
  for (const [id, read] of r.films || []) {
    try { kept.set(id, await importFilm(id, read)); } catch { /* counted below */ }
  }
  for (const s of allSections(site)) if (s.type === 'story' && s.params && kept.has(s.params.film)) s.params.film = kept.get(s.params.film);
  const keptModels = new Map();
  for (const [id, read] of r.models || []) {
    try { keptModels.set(id, await importModel(id, read)); } catch { /* counted below */ }
  }
  for (const s of allSections(site)) if (keptModels.has(modelOf(s))) s.params.model = keptModels.get(modelOf(s));
  return { models: keptModels.size, modelsLost: modelsIn(allSections(r.site)).length - keptModels.size, site, stored: map.size, failed, missing: r.used - r.photos.size, films: kept.size, filmsLost: ownFilmsIn(allSections(r.site)).length - kept.size };
}
