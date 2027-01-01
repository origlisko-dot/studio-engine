// What the tool reads: the export ZIP, the command line, the sample check, and the local server (D-066).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { zipFiles } from '../../../src/composer/zip.js';
import { parseCli } from '../lib/args.mjs';
import { findBrowser } from '../lib/browser.mjs';
import { SAMPLE_RE, sampleParts } from '../lib/sample.mjs';
import { serve } from '../lib/serve.mjs';
import { entryPath, nameOf, newestExport, openSite, siteTitle } from '../lib/site.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('the sample rule is the composer\'s own (src/composer/audit.js)', async () => {
  const src = await readFile(join(REPO, 'src', 'composer', 'audit.js'), 'utf8');
  const m = /const SAMPLE_RE = (\/.+\/[a-z]*);/.exec(src);
  assert.ok(m, 'audit.js still defines SAMPLE_RE');
  assert.equal(String(SAMPLE_RE), m[1]);
  assert.deepEqual(sampleParts([{ name: 'a', text: 'Sample copy here' }, { name: 'b', text: 'Real words' }, { name: 'c', text: 'טקסט לדוגמה' }]), ['a', 'c']);
});

test('ZIP entries: the composer\'s top folder is dropped, and a path that could land outside the site is refused', () => {
  assert.equal(entryPath('studio-site/index.html', 'studio-site'), 'index.html');
  assert.equal(entryPath('studio-site/vendor/fonts/rubik.woff2', 'studio-site'), 'vendor/fonts/rubik.woff2');
  for (const bad of ['../x.js', 'a/../../x', '/etc/passwd', 'C:x', 'a\\b', 'a//b', '', 'a/./b', 'a/CON', 'nul.txt', 'a/com1.js', 'a./b', 'a /b', 'a\u0001b']) {
    assert.equal(entryPath(bad), null, JSON.stringify(bad));
  }
  assert.equal(entryPath('studio-site/.well-known/x.txt', 'studio-site'), '.well-known/x.txt');
});

test('the files are named after the ZIP, or after the site when the ZIP has the name every export gets', () => {
  assert.equal(nameOf('C:/x/studio-site.zip'), 'studio-site');
  assert.equal(nameOf('C:/x/studio-site.zip', 'דבח גז | אספקת גז'), 'דבח-גז-אספקת-גז');
  assert.equal(nameOf('C:/x/studio-site (2).zip', 'Bloom & Co.'), 'Bloom-Co');
  assert.equal(nameOf('C:/x/studio-site', 'Bloom'), 'Bloom');
  assert.equal(nameOf('C:/x/dabach.zip', 'Something else'), 'dabach');
  assert.equal(nameOf('/x/אתר הדגמה.zip'), 'אתר-הדגמה');
  assert.equal(nameOf('/x/<>.zip'), 'site');
  assert.equal(nameOf('/x/con.zip'), 'site-con');
  assert.equal(nameOf('/x/studio-site.zip', 'Aux. Power'), 'site-Aux.-Power');
});

test('the site\'s title, in its own language, from the title site.json keeps per language (or an older single one)', () => {
  assert.equal(siteTitle({ lang: 'he', title: { en: 'Bloom', he: 'בלום' } }), 'בלום');
  assert.equal(siteTitle({ lang: 'en', title: { en: 'Bloom', he: 'בלום' } }), 'Bloom');
  assert.equal(siteTitle({ lang: 'he', title: { en: 'Bloom', he: ' ' } }), 'Bloom');
  assert.equal(siteTitle({ title: { fr: 'Fleur' } }), 'Fleur');
  assert.equal(siteTitle({ title: 'Bloom' }), 'Bloom');
  for (const s of [{}, { title: {} }, { title: 7 }, null]) assert.equal(siteTitle(s), '');
});

test('an export ZIP opens into the work folder; one with an unsafe path unpacks nothing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  try {
    const good = join(dir, 'good.zip');
    await writeFile(good, zipFiles([{ name: 'studio-site/index.html', data: '<!doctype html>' }, { name: 'studio-site/site.json', data: '{"sections":[]}' }, { name: 'studio-site/src/a.js', data: 'x' }]));
    const s = await openSite(good, join(dir, 'work'));
    assert.equal(await readFile(join(s.dir, 'src', 'a.js'), 'utf8'), 'x');
    assert.deepEqual(s.site, { sections: [] });
    assert.deepEqual([s.name, s.work, s.dir], ['good', join(dir, 'work', 'good'), join(dir, 'work', 'good', 'site')]);
    assert.match(s.hash, /^[0-9a-f]{16}$/);
    // Every export is called studio-site.zip: its files are named after the site's title instead.
    const exported = join(dir, 'studio-site.zip');
    await writeFile(exported, zipFiles([{ name: 'studio-site/index.html', data: '<!doctype html>' }, { name: 'studio-site/site.json', data: '{"title":"Bloom Studio","sections":[]}' }]));
    assert.equal((await openSite(exported, join(dir, 'work'))).work, join(dir, 'work', 'Bloom-Studio'));
    // The composer keeps a title per language: the site's own language names it.
    const hebrew = join(dir, 'studio-site (3).zip');
    await writeFile(hebrew, zipFiles([{ name: 'studio-site/index.html', data: '<!doctype html>' }, { name: 'studio-site/site.json', data: '{"lang":"he","title":{"en":"Bloom","he":"בלום — סטודיו"},"sections":[]}' }]));
    assert.equal((await openSite(hebrew, join(dir, 'work'))).name, 'בלום-סטודיו');
    const bad = join(dir, 'bad.zip');
    await writeFile(bad, zipFiles([{ name: 'index.html', data: 'x' }, { name: '../escape.txt', data: 'x' }]));
    await assert.rejects(openSite(bad, join(dir, 'work2')), /unsafe path/);
    await assert.rejects(readFile(join(dir, 'escape.txt')));
    const notSite = join(dir, 'other.zip');
    await writeFile(notSite, zipFiles([{ name: 'readme.txt', data: 'x' }]));
    await assert.rejects(openSite(notSite, join(dir, 'work3')), /not a site exported by the composer/);
    await assert.rejects(openSite(join(dir, 'missing.zip'), join(dir, 'work4')), /Not found/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('an unpacked folder is used where it is, and any file changed in it makes it another site', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  try {
    const site = join(dir, 'client-a');
    await mkdir(join(site, 'assets'), { recursive: true });
    await writeFile(join(site, 'index.html'), '<!doctype html>');
    await writeFile(join(site, 'site.json'), '{"sections":[]}');
    await writeFile(join(site, 'assets', 'photo.jpg'), 'one');
    const a = await openSite(site, join(dir, 'work'));
    assert.deepEqual([a.dir, a.name, a.work], [site, 'client-a', join(dir, 'work', 'client-a')]);
    assert.equal((await openSite(site, join(dir, 'work'))).hash, a.hash);
    await writeFile(join(site, 'assets', 'photo.jpg'), 'two');
    assert.notEqual((await openSite(site, join(dir, 'work'))).hash, a.hash);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the command line: defaults, lists, "all", and clear refusals', () => {
  const o = parseCli(['site.zip']);
  // All five formats unless asked otherwise: the owner's choice of 21 Dec 2026.
  assert.deepEqual([o.input, o.styles, o.formats, o.stops, o.maxStops, o.seconds, o.hooks, o.sample, o.scale, o.studio],
    ['site.zip', ['combined'], ['9x16', 'status', '4x5', '1x1', '16x9'], [], 5, 2, 1, false, 1, false]);
  assert.deepEqual(parseCli(['s', '--style', 'all', '--formats', '1x1,16x9,1x1']).styles, ['combined', 'phone', 'camera', 'kinetic', 'device', 'laptop', 'product']);
  assert.deepEqual(parseCli(['s', '--formats', '1x1,16x9,1x1']).formats, ['1x1', '16x9']);
  assert.deepEqual(parseCli(['s', '--stops', 'hero3d, cta']).stops, ['hero3d', 'cta']);
  assert.throws(() => parseCli(['s', '--style', 'spin']), /--style: "spin" is not one of/);
  assert.throws(() => parseCli(['s', '--seconds', '30']), /--seconds must be a number from 1.2 to 6/);
  assert.throws(() => parseCli(['a.zip', 'b.zip']), /Give one site/);
  // No site: make.mjs takes the newest export in Downloads.
  assert.equal(parseCli([]).input, '');
  assert.deepEqual(parseCli(['--help']), { help: true });
});

test('the command line for the Studio: every style in every format, and nothing that only rendering here uses', () => {
  const s = parseCli(['site.zip', '--studio']);
  assert.deepEqual([s.studio, s.open, s.styles, s.formats.length], [true, true, ['combined', 'phone', 'camera', 'kinetic', 'device', 'laptop', 'product'], 5]);
  assert.deepEqual(parseCli(['--studio', '--style', 'kinetic', '--formats', '9x16']).styles, ['kinetic']);
  assert.equal(parseCli(['--studio', '--no-open']).open, false);
  assert.throws(() => parseCli(['--studio', '--preview']), /do not go together/);
  for (const flag of [['--out', 'x'], ['--scale', '0.5'], ['--concurrency', '2']]) assert.throws(() => parseCli(['--studio', ...flag]), /Render dialog/);
  assert.throws(() => parseCli(['s', '--no-open']), /goes with --studio/);
});

test('with no site given, the newest export in the folder: studio-site.zip or a numbered one, and nothing else', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  try {
    assert.equal(await newestExport(dir), null);
    assert.equal(await newestExport(join(dir, 'missing')), null);
    const at = (name, minutes) => writeFile(join(dir, name), 'x').then(() => utimes(join(dir, name), new Date(), new Date(Date.now() - minutes * 60000)));
    await at('studio-site.zip', 30);
    await at('studio-site (2).ZIP', 10);
    await at('studio-site (3).txt', 1);
    await at('other.zip', 1);
    await at('studio-site-old.zip', 1);
    await mkdir(join(dir, 'studio-site (4).zip'));
    assert.equal(await newestExport(dir), join(dir, 'studio-site (2).ZIP'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the browser: a given path must exist; none found says how to get one', () => {
  assert.throws(() => findBrowser({ browser: join(REPO, 'no-such-browser') }), /No browser at/);
  assert.throws(() => findBrowser({ env: { PLAYWRIGHT_BROWSERS_PATH: join(REPO, 'no-such-folder') } }), /npx playwright-core install chromium-headless-shell/);
});

test('the local server: only its folders, only GET and HEAD, types and no caching', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  await writeFile(join(dir, 'a.json'), '{}');
  const srv = await serve({ '/site/': dir });
  try {
    assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const ok = await fetch(`${srv.url}site/a.json`);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    for (const path of ['site/../a.json', 'site/%2e%2e/%2e%2e/package.json', 'site/..%5c..%5cpackage.json', 'other/a.json', 'site/missing.json']) {
      const r = await fetch(srv.url + path);
      assert.ok(r.status === 403 || r.status === 404, `${path}: ${r.status}`);
    }
    assert.equal((await fetch(`${srv.url}site/a.json`, { method: 'POST' })).status, 405);
    // asked by another name (a web page that points its own name at 127.0.0.1): nothing
    const port = new URL(srv.url).port;
    const status = await new Promise((ok, fail) => get({ host: '127.0.0.1', port, path: '/site/a.json', headers: { host: `example.com:${port}` } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', fail));
    assert.equal(status, 421);
  } finally {
    await srv.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('the local server: a file mount serves only its exact path, with the file type', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  const file = join(dir, 'phone.html');
  await writeFile(file, '<!doctype html>');
  const srv = await serve({ '/device.html': file });
  try {
    const ok = await fetch(`${srv.url}device.html?zoom=1.15`);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await ok.text(), '<!doctype html>');
    for (const path of ['device.html.bak', 'device.html/phone.html', 'device.html/..%2fphone.html']) {
      assert.equal((await fetch(srv.url + path)).status, 404, path);
    }
  } finally {
    await srv.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('the local server: exact files and the most specific directory win on overlapping paths', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  const nested = join(dir, 'nested');
  await mkdir(nested);
  await writeFile(join(dir, 'device.html'), 'from the general directory');
  await writeFile(join(dir, 'phone.html'), 'from the file mount');
  await writeFile(join(nested, 'index.html'), 'from the specific directory');
  const srv = await serve({ '/site': dir, '/site/device.html': join(dir, 'phone.html'), '/site/device.html/': nested });
  try {
    assert.equal(await (await fetch(`${srv.url}site/device.html`)).text(), 'from the file mount');
    assert.equal(await (await fetch(`${srv.url}site/device.html/`)).text(), 'from the specific directory');
  } finally {
    await srv.close();
    await rm(dir, { recursive: true, force: true });
  }
});
