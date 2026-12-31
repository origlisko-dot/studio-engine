// A static file server on 127.0.0.1 for the site and its photographs while the videos are made (D-066): GET and
// HEAD only, mounted files and files below mounted folders only, nothing cached, and no other computer can reach it. Any page
// may read the files (the videos are rendered from another local address, and the site's fonts are read there),
// but only by this server's own address.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.wasm': 'application/wasm',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
};

/**
 * Serve folders by URL prefix and files by exact path on a free port of 127.0.0.1:
 * `{ '/site/': dir, '/device.html': file }`, or pass one folder to serve at "/".
 * @returns {Promise<{url:string, close:()=>Promise<void>}>}  url ends with "/"
 */
export async function serve(mounts) {
  const table = await Promise.all(Object.entries(typeof mounts === 'string' ? { '/': mounts } : mounts)
    .map(async ([prefix, target]) => {
      const base = resolve(target);
      // A directory such as /capture/ may be created after the server starts.
      const isFile = (await stat(base).catch(() => null))?.isFile() ?? false;
      return { prefix: isFile || prefix.endsWith('/') ? prefix : `${prefix}/`, base, isFile };
    }));
  table.sort((a, b) => b.prefix.length - a.prefix.length);
  const server = createServer(async (req, res) => {
    // Only by its own address: a web page that points another name at 127.0.0.1 gets nothing.
    const port = server.address().port;
    if (req.headers.host !== `127.0.0.1:${port}` && req.headers.host !== `localhost:${port}`) { res.writeHead(421).end(); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { res.writeHead(400).end(); return; }
    const indexPath = path.endsWith('/') ? `${path}index.html` : path;
    const hit = table.find(({ prefix, isFile }) => isFile ? path === prefix : indexPath.startsWith(prefix));
    if (!hit || path.includes('\0')) { res.writeHead(404).end(); return; }
    const { prefix, base, isFile } = hit;
    const file = isFile ? base : resolve(base, `./${indexPath.slice(prefix.length)}`);
    if (!isFile && !file.startsWith(base + sep)) { res.writeHead(403).end(); return; }
    let st;
    try { st = await stat(file); } catch { st = null; }
    if (!st || !st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => ok({
      url: `http://127.0.0.1:${server.address().port}/`,
      close: () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); }),
    }));
  });
}
