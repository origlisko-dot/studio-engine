// The site to make videos of (D-066): the ZIP that the composer's "Export site" makes, or its folder unpacked.
// A ZIP is read with the composer's own reader (src/composer/zip.js: CRC-checked, no ZIP bombs) and unpacked into
// the work folder; an entry whose path would land outside it, or could not be written as itself, stops the tool.
import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { readZip } from '../../../src/composer/zip.js';

const MAX_FILES = 20000, MAX_FILE = 300 * 2 ** 20, MAX_TOTAL = 3 * 2 ** 30;
// Windows keeps these names for devices, and drops a name's last dots and spaces: a file named so is not itself.
const DEVICE = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i;
const BAD_SEGMENT = /[\\:*?"<>|\x00-\x1f]|^\.{1,2}$|[. ]$/;
// "Export site" always names its file studio-site.zip, and a browser adds " (1)" to the next one.
const EXPORT_NAME = /^studio-site(\s*\(\d+\)|[-_ ]\d+)?$/i;

/**
 * Where a ZIP entry goes below the site's folder ("a/b.js"), or null when its path is not safe there: absolute,
 * "..", a drive letter, a backslash, or a name Windows would write as another. `top` is a folder that holds
 * everything (the composer's "studio-site").
 */
export function entryPath(name, top = '') {
  let rel = String(name);
  if (top && rel.startsWith(`${top}/`)) rel = rel.slice(top.length + 1);
  const parts = rel.split('/');
  if (!rel || parts.some((p) => !p || BAD_SEGMENT.test(p) || DEVICE.test(p))) return null;
  return parts.join('/');
}

/**
 * A name for the files made from `input`: its file or folder name; or, when that is the name every export gets
 * (studio-site), the site's title, so one client's videos do not replace another's. Letters, digits, "-", "_"
 * and "." only.
 */
export function nameOf(input, title = '') {
  const file = basename(resolve(input), extname(input)).normalize('NFC');
  const pick = EXPORT_NAME.test(file) && String(title || '').trim() ? String(title).normalize('NFC') : file;
  const name = pick.replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/^[-.]+/, '').slice(0, 60).replace(/[-.]+$/, '');
  return !name ? 'site' : DEVICE.test(name) ? `site-${name}` : name;
}

/**
 * The site's title in its own language: site.json keeps one per language ({en, he}), or, in an older file, one
 * string. '' when it has none.
 */
export function siteTitle(site) {
  const t = site && site.title;
  if (typeof t === 'string') return t;
  if (!t || typeof t !== 'object') return '';
  return [t[site.lang], t.he, t.en, ...Object.values(t)].find((v) => typeof v === 'string' && v.trim()) || '';
}

/**
 * The newest export in `dir`, a browser's downloads folder: studio-site.zip, "studio-site (1).zip" and the like.
 * Null when there is none.
 */
export async function newestExport(dir) {
  const names = await readdir(dir).catch(() => []);
  let best = null;
  for (const n of names) {
    const ext = extname(n);
    if (ext.toLowerCase() !== '.zip' || !EXPORT_NAME.test(basename(n, ext))) continue;
    const st = await stat(join(dir, n)).catch(() => null);
    if (st && st.isFile() && (!best || st.mtimeMs > best.mtimeMs)) best = { path: join(dir, n), mtimeMs: st.mtimeMs };
  }
  return best ? best.path : null;
}

/** Every file below `dir`, by its path there, into `hash`: a changed photo or script is a different site. */
async function hashFolder(dir, hash) {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name)).sort();
  for (const f of files) hash.update(relative(dir, f).split(sep).join('/')).update('\0').update(await readFile(f));
}

/**
 * Open the site. Returns its folder, its data (site.json), a name for the files, the work folder for that name
 * below `workRoot`, and a fingerprint of everything read (so photographs of an older export are not reused).
 * @returns {Promise<{dir:string, site:Object, name:string, work:string, hash:string}>}
 */
export async function openSite(input, workRoot, taken = null) {
  // `taken`: names other sites of the same run already have (D-078); a second of one name gets its own folder.
  const free = (n) => { if (!taken) return n; let m = n; for (let i = 2; taken.has(m.toLowerCase()); i++) m = `${n}-${i}`; taken.add(m.toLowerCase()); return m; };
  const st = await stat(input).catch(() => null);
  if (!st) throw new Error(`Not found: ${input}`);
  const notSite = () => new Error('This is not a site exported by the composer: its site.json is missing or cannot be read.');
  const parse = (data) => { try { return JSON.parse(Buffer.from(data).toString('utf8')); } catch { throw notSite(); } };
  const hash = createHash('sha256');
  let dir, site, name, work;
  if (st.isDirectory()) {
    dir = resolve(input);
    site = parse(await readFile(join(dir, 'site.json')).catch(() => { throw notSite(); }));
    name = free(nameOf(input, siteTitle(site)));
    work = join(workRoot, name);
    await hashFolder(dir, hash);
  } else {
    let entries;
    try { entries = await readZip(await openAsBlob(input), { maxEntries: MAX_FILES }); } catch (e) {
      throw new Error(`${input} is not a ZIP this tool can read (${e.code || e.message}). Use the file that "Export site" makes.`);
    }
    const tops = new Set(entries.map((e) => (e.name.includes('/') ? e.name.split('/')[0] : '')));
    const top = tops.size === 1 && !tops.has('') ? [...tops][0] : '';
    const unsafe = entries.find((e) => !entryPath(e.name, top));
    if (unsafe) throw new Error(`The ZIP holds a file with an unsafe path, so nothing was unpacked from it: ${unsafe.name}`);
    if (entries.reduce((n, e) => n + e.size, 0) > MAX_TOTAL) throw new Error('The ZIP unpacks to more than 3 GB, so nothing was unpacked from it.');
    const json = entries.find((e) => entryPath(e.name, top) === 'site.json');
    if (!json) throw notSite();
    site = parse(await json.read(MAX_FILE));
    name = free(nameOf(input, siteTitle(site)));
    work = join(workRoot, name);
    dir = join(work, 'site');
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    for (const e of entries) {
      const rel = entryPath(e.name, top);
      const data = await e.read(MAX_FILE);
      hash.update(rel).update('\0').update(data);
      const dest = join(dir, ...rel.split('/'));
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, data);
    }
  }
  if (!site || typeof site !== 'object') throw notSite();
  if (!(await stat(join(dir, 'index.html')).catch(() => null))) throw new Error('The site has no index.html.');
  if (!Array.isArray(site.sections)) throw new Error("The site's site.json has no sections.");
  return { dir, site, name, work, hash: hash.digest('hex').slice(0, 16) };
}
