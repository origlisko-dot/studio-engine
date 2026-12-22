// What keeps Remotion's Studio to this computer (D-067), as plain functions; lib/guard-preload.mjs applies them
// inside the Studio's process.
// - The Studio listens on every network interface, so another device on the same network could open it and use
//   it. Every server in that process that would listen on every interface listens on 127.0.0.1 instead.
// - Like this tool's own server (serve.mjs), it answers only to this computer's own names, so a web page that points
//   another name at this computer gets nothing from it.
// - Its "Studio protocol" lets any https website send it requests: to set a licence key, or to offer something to
//   install. Here only the Studio's own page may use it. (The Studio's other calls already refuse other origins.)

export const LOCAL = '127.0.0.1';
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;
const everywhere = (host) => host === undefined || host === null || host === '' || host === '0.0.0.0' || host === '::';

/** The arguments of net.Server#listen, with a server that would listen everywhere kept to 127.0.0.1. */
export function localListen(args) {
  const out = [...args];
  // listen(), listen(callback), listen(null[, ...]): any free port, on every interface
  if (!out.length || typeof out[0] === 'function') out.unshift(0);
  else if (out[0] === null || out[0] === undefined) out[0] = 0;
  const [a] = out;
  if (typeof a === 'object') {
    // {port, host} (a port of undefined or null is any free one); not a pipe ({path}) or a handle
    if ('port' in a && a.path === undefined && everywhere(a.host)) {
      out[0] = { ...a, host: LOCAL };
      delete out[0].ipv6Only;
    }
  } else if (typeof a === 'number' || (typeof a === 'string' && /^\d+$/.test(a))) {
    // (port, host?, backlog?, callback?)
    if (typeof out[1] === 'string') { if (everywhere(out[1])) out[1] = LOCAL; } else out.splice(1, 0, LOCAL);
  }
  return out;
}

/** Whether the Studio may answer a request: asked by this computer's own name, and its protocol from its own page. */
export function allowedRequest({ headers = {}, url = '' }) {
  if (!LOOPBACK.test(String(headers.host || ''))) return false;
  // The path as the Studio reads it (its routes.js), so that no other way of writing it gets past.
  let path;
  try { path = new URL(String(url), 'http://localhost').pathname; } catch { return false; }
  if (/^\/api\/studio-protocol(\/|$)/.test(path) && headers.origin !== undefined) {
    let o;
    try { o = new URL(headers.origin); } catch { return false; }
    if (o.protocol !== 'http:' || !LOOPBACK.test(o.host)) return false;
  }
  return true;
}
