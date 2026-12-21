// Loaded first in the process of Remotion's Studio (node --import, lib/studio.mjs) to keep it to this computer:
// see lib/guard.mjs.
import http from 'node:http';
import net from 'node:net';
import { allowedRequest, localListen } from './guard.mjs';

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  return listen.apply(this, localListen(args));
};

const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (event, ...args) {
  if (event === 'request' && !allowedRequest(args[0])) {
    args[1].writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('This Studio answers this computer only.\n');
    return true;
  }
  return emit.call(this, event, ...args);
};
