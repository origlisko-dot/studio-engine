// Remotion's Studio as this tool starts it (D-067): its command line, no licence key, the Remotion version it was
// checked with, and the guard that keeps it to this computer. The Studio itself runs in e2e.test.mjs.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { allowedRequest, localListen } from '../lib/guard.mjs';
import { checkRemotion, PACKAGES, REMOTION } from '../lib/remotion.mjs';
import { studioArgs } from '../lib/studio.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = promisify(execFile);

test('the Studio starts with the videos, our browser, make.mjs\'s render settings, the guard, and no licence key', () => {
  const args = studioArgs({ root: ROOT, propsFile: 'C:/w/studio.json', browser: 'C:/b/chrome-headless-shell.exe' });
  assert.equal(args[0], `--import=${pathToFileURL(join(ROOT, 'lib', 'guard-preload.mjs')).href}`);
  assert.equal(args[1], join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'));
  for (const a of ['studio', '--props=C:/w/studio.json', '--browser-executable=C:/b/chrome-headless-shell.exe', '--pixel-format=yuv420p',
    '--color-space=bt709', '--crf=18', '--muted', '--jpeg-quality=92', '--disable-ask-ai', '--force-new']) assert.ok(args.includes(a), a);
  assert.ok(!args.includes('--no-open'));
  assert.ok(studioArgs({ root: ROOT, propsFile: 'p', browser: 'b', open: false }).includes('--no-open'));
  assert.deepEqual(args.filter((a) => /licen[cs]e|api-?key/i.test(a)), []);
});

test('no Remotion config file, so the Studio has nowhere to save a licence key', async () => {
  assert.deepEqual((await readdir(ROOT)).filter((f) => /^remotion\.config\./i.test(f)), []);
});

test('package.json pins the Remotion the tool was checked with', async () => {
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  for (const p of PACKAGES) assert.equal(pkg.dependencies[p], REMOTION, p);
  for (const [p, v] of Object.entries(pkg.dependencies)) if (p === 'remotion' || p.startsWith('@remotion/')) assert.equal(v, REMOTION, p);
});

test('another Remotion installed (as the Studio\'s update would) stops the tool, and says how to go back', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'form-video-'));
  try {
    const put = async (p, version) => {
      await mkdir(join(dir, 'node_modules', ...p.split('/')), { recursive: true });
      await writeFile(join(dir, 'node_modules', ...p.split('/'), 'package.json'), JSON.stringify({ name: p, version }));
    };
    for (const p of PACKAGES) await put(p, REMOTION);
    checkRemotion(dir);
    await put('@remotion/cli', '5.0.0');
    await rm(join(dir, 'node_modules', '@remotion', 'renderer'), { recursive: true });
    assert.throws(() => checkRemotion(dir), (e) => /checked with Remotion 4\.0\.550, and here there is @remotion\/cli 5\.0\.0, @remotion\/renderer not installed/.test(e.message) && /npm ci/.test(e.message));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the guard: a server asked to listen everywhere listens on 127.0.0.1; pipes and given hosts are left alone', () => {
  const cb = () => {};
  assert.deepEqual(localListen([{ port: 3000, host: '::' }]), [{ port: 3000, host: '127.0.0.1' }]);
  assert.deepEqual(localListen([{ port: 0, host: '0.0.0.0' }, cb]), [{ port: 0, host: '127.0.0.1' }, cb]);
  assert.deepEqual(localListen([{ port: 3000 }]), [{ port: 3000, host: '127.0.0.1' }]);
  assert.deepEqual(localListen([3000, cb]), [3000, '127.0.0.1', cb]);
  assert.deepEqual(localListen(['3000', '::', 511, cb]), ['3000', '127.0.0.1', 511, cb]);
  assert.deepEqual(localListen([3000, '::1']), [3000, '::1']);
  assert.deepEqual(localListen([{ port: 3000, host: 'localhost' }]), [{ port: 3000, host: 'localhost' }]);
  assert.deepEqual(localListen([{ path: '\\\\.\\pipe\\x' }]), [{ path: '\\\\.\\pipe\\x' }]);
  assert.deepEqual(localListen(['\\\\.\\pipe\\x', cb]), ['\\\\.\\pipe\\x', cb]);
  assert.deepEqual(localListen([{ fd: 3 }]), [{ fd: 3 }]);
  // Any free port: listen(), listen(callback), listen(null, ...), {port: undefined}.
  assert.deepEqual(localListen([]), [0, '127.0.0.1']);
  assert.deepEqual(localListen([cb]), [0, '127.0.0.1', cb]);
  assert.deepEqual(localListen([null, cb]), [0, '127.0.0.1', cb]);
  assert.deepEqual(localListen([undefined, '::', cb]), [0, '127.0.0.1', cb]);
  assert.deepEqual(localListen([{ port: undefined, host: '::' }]), [{ port: undefined, host: '127.0.0.1' }]);
  // IPv6 only does not go with 127.0.0.1.
  assert.deepEqual(localListen([{ port: 3000, host: '::', ipv6Only: true }]), [{ port: 3000, host: '127.0.0.1' }]);
});

test('the guard: only this computer\'s names, and the Studio protocol from the Studio\'s own page only', () => {
  const req = (host, url = '/', origin) => ({ headers: origin === undefined ? { host } : { host, origin }, url });
  for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000', 'LOCALHOST:3001', 'localhost']) assert.ok(allowedRequest(req(host)), host);
  for (const host of ['evil.example:3000', '192.168.1.5:3000', 'localhost.evil.example:3000', '127.0.0.1.nip.io:3000', '', undefined]) assert.ok(!allowedRequest(req(host)), String(host));
  assert.ok(allowedRequest(req('localhost:3000', '/api/studio-protocol', 'http://localhost:3000')));
  assert.ok(allowedRequest(req('localhost:3000', '/api/studio-protocol/license-key')), 'no Origin: not a web page');
  for (const origin of ['https://www.remotion.dev', 'https://evil.example', 'null', 'http://evil.example:3000', 'file://']) {
    assert.ok(!allowedRequest(req('localhost:3000', '/api/studio-protocol/license-key', origin)), origin);
    assert.ok(!allowedRequest(req('localhost:3000', '/api/studio-protocol?x=1', origin)), origin);
    // Other ways of writing the path, read as the Studio reads them.
    for (const url of ['/x/../api/studio-protocol/install', '/api\\studio-protocol\\license-key', '/./api/studio-protocol', 'http://evil.example/api/studio-protocol/license-key']) {
      assert.ok(!allowedRequest(req('localhost:3000', url, origin)), `${url} from ${origin}`);
    }
  }
  assert.ok(allowedRequest(req('localhost:3000', '/api/render', 'https://evil.example')), 'the Studio checks the origin of its other calls itself');
});

test('the guard, preloaded as the Studio is: an http server meant for every interface is on 127.0.0.1 and answers this computer only', async () => {
  const script = `
    const http = require('node:http');
    const s = http.createServer((q, r) => r.end('ok'));
    s.listen({ port: 0, host: '::' }, async () => {
      const { address, port } = s.address();
      const ask = (headers, path = '/', method = 'GET') => new Promise((ok, fail) => {
        http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => { res.resume(); ok(res.statusCode); }).on('error', fail).end();
      });
      const out = { address, own: await ask({}), other: await ask({ host: 'evil.example:' + port }),
        web: await ask({ origin: 'https://evil.example' }, '/api/studio-protocol/license-key', 'POST'),
        page: await ask({ origin: 'http://localhost:' + port }, '/api/studio-protocol', 'POST') };
      const bare = http.createServer();
      bare.listen(() => { out.bare = bare.address().address; bare.close(); s.close(); console.log(JSON.stringify(out)); });
    });`;
  const { stdout } = await run(process.execPath, [`--import=${pathToFileURL(join(ROOT, 'lib', 'guard-preload.mjs')).href}`, '-e', script], { timeout: 30000 });
  assert.deepEqual(JSON.parse(stdout), { address: '127.0.0.1', own: 200, other: 403, web: 403, page: 200, bare: '127.0.0.1' });
});
