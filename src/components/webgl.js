// form/webgl — draggable, zoomable procedural 3D object. WebGL 1, with a Canvas 2D
// software mesh fallback, and a text fallback if neither is available.
import { createComponent, createRenderLoop, fitCanvas, motion, h } from '../core.js';

/**
 * @typedef {Object} WebglParams
 * @property {string} label           Accessible name of the 3D view.
 * @property {string} hudText         Hint shown with the WebGL renderer.
 * @property {string} hudTextSoftware Hint shown with the Canvas 2D fallback renderer.
 * @property {string} pauseLabel      Orbit button text while rotating.
 * @property {string} resumeLabel     Orbit button text while paused.
 * @property {string} fallbackText    Text shown when no renderer works.
 * @property {string} shape           'bottle' | 'vase' | 'capsule' | 'torus'.
 * @property {string} material        'satin' | 'metal' | 'glass' | 'clay'.
 * @property {string} color           Hex colour overriding the material's base colour ('' = material default).
 * @property {number} lightAngle      Key light direction around the object, in degrees.
 * @property {number} lightIntensity  Key light intensity (0.2–2).
 * @property {number} zoom            Initial zoom (0.6–1.8).
 * @property {boolean} enableZoom     Allow zoom by pinch, ctrl/trackpad wheel, +/- keys and double-click reset.
 * @property {boolean} autoRotate     Start rotating automatically (not while reduced motion is on).
 * @property {number} rotationSpeed   Radians per millisecond.
 * @property {number} maxPixelRatio   Cap for devicePixelRatio (render resolution).
 * @property {boolean} autoQuality    Lower the resolution cap when frames are slow.
 * @property {string} forceRenderer   'auto' | 'webgl' | 'software' | 'none' (mainly for tests).
 * @property {string} engine          'auto' | 'basic' — 'auto' hands over to form/studio3d (Three.js) when it loads.
 */

const SHAPES = ['bottle', 'vase', 'capsule', 'torus'];
const MATERIALS = {
  satin: { base: [.25, .31, .27], amb: .42, specK: .6, specPow: 26, rim: 1, alpha: 1 },
  metal: { base: [.52, .55, .58], amb: .28, specK: 1.3, specPow: 70, rim: .7, alpha: 1 },
  glass: { base: [.5, .72, .68], amb: .35, specK: 1.5, specPow: 90, rim: 1.7, alpha: .5 },
  clay: { base: [.7, .44, .32], amb: .5, specK: .07, specPow: 6, rim: .25, alpha: 1 },
};

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/webgl',
  key: 'webgl',
  rootClass: 'fe-webgl',
  technology: 'WebGL 1 → Canvas 2D software mesh → text',
  interaction: 'Orbit by drag or arrow keys (mouse drag also tilts); zoom by pinch, ctrl/trackpad wheel or +/-; double-click resets zoom; pause/resume button',
  fallback: 'WebGL → Canvas 2D mesh → text message (also after a lost WebGL context)',
  cleanup: 'Pointer/wheel/keyboard/resize listeners, RAF, IntersectionObserver, ResizeObserver, motion subscription, WebGL buffers/program and the context itself',
  limitation: 'Procedural lathe shapes only, no GLB loading, no real product dimensions',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Rotating three-dimensional product object', description: 'Accessible name of the 3D view.' },
    { name: 'hudText', kind: 'string', type: 'string', default: 'DRAG TO ORBIT · PINCH OR +/- TO ZOOM', description: 'Hint shown with the WebGL renderer.' },
    { name: 'hudTextSoftware', kind: 'string', type: 'string', default: 'DRAG TO ORBIT · SOFTWARE 3D', description: 'Hint shown with the Canvas 2D fallback renderer.' },
    { name: 'pauseLabel', kind: 'string', type: 'string', default: 'Pause rotation', description: 'Orbit button text while rotating.' },
    { name: 'resumeLabel', kind: 'string', type: 'string', default: 'Resume rotation', description: 'Orbit button text while paused.' },
    { name: 'fallbackText', kind: 'string', type: 'string', default: '3D rendering is not available in this browser.', description: 'Text shown when neither WebGL nor Canvas 2D works.' },
    { name: 'shape', kind: 'enum', type: "'bottle' | 'vase' | 'capsule' | 'torus'", values: SHAPES, default: 'bottle', description: 'Procedural lathe shape.' },
    { name: 'material', kind: 'enum', type: "'satin' | 'metal' | 'glass' | 'clay'", values: Object.keys(MATERIALS), default: 'satin', description: 'Surface preset: base colour, specular, rim light and opacity.' },
    { name: 'color', kind: 'string', type: 'string', default: '', description: "Hex colour (#rrggbb) overriding the material's base colour. Empty = material default." },
    { name: 'lightAngle', kind: 'number', type: 'number', default: -40, min: -180, max: 180, step: 5, description: 'Key light direction around the object, in degrees.' },
    { name: 'lightIntensity', kind: 'number', type: 'number', default: 1, min: 0.2, max: 2, step: 0.05, description: 'Key light intensity.' },
    { name: 'zoom', kind: 'number', type: 'number', default: 1, min: 0.6, max: 1.8, step: 0.05, description: 'Initial zoom.' },
    { name: 'enableZoom', kind: 'boolean', type: 'boolean', default: true, description: 'Allow zoom by pinch, ctrl/trackpad wheel, +/- keys; double-click resets.' },
    { name: 'autoRotate', kind: 'boolean', type: 'boolean', default: true, description: 'Start rotating automatically. Never while reduced motion is on, unless the user presses resume.' },
    { name: 'rotationSpeed', kind: 'number', type: 'number', default: 0.00055, min: 0, max: 0.01, step: 0.00005, description: 'Auto-rotation speed in radians per millisecond.' },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 1.5, min: 1, max: 3, step: 0.25, description: 'Cap for devicePixelRatio, i.e. the render resolution budget.' },
    { name: 'autoQuality', kind: 'boolean', type: 'boolean', default: true, description: 'Lower the resolution cap (down to 1x) when frames are consistently slow.' },
    { name: 'engine', kind: 'enum', type: "'auto' | 'basic'", values: ['auto', 'basic'], default: 'auto', description: "'auto' uses form/studio3d when available and translates enableZoom, zoom, rotationSpeed, autoRotate, autoQuality and maxPixelRatio. A non-default lightAngle or lightIntensity stays on this renderer (data-fallback-reason=light-params), which is what implements them. 'basic' always uses this renderer." },
    { name: 'forceRenderer', kind: 'enum', type: "'auto' | 'webgl' | 'software' | 'none'", values: ['auto', 'webgl', 'software', 'none'], default: 'auto', description: "'auto' tries WebGL then software. 'webgl' disables the software fallback; 'none' shows only the text fallback. Mainly for tests." },
  ],
};

// Profiles as [radius, y] pairs, lathed around the Y axis. `closed` profiles wrap around (torus).
function profileFor(shape) {
  if (shape === 'vase') return { pts: [[0, -1.1], [.34, -1.1], [.42, -1.02], [.56, -.66], [.63, -.25], [.57, .16], [.38, .52], [.27, .8], [.3, .98], [.37, 1.08], [.33, 1.12], [0, 1.12]] };
  if (shape === 'capsule') {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI / 2; pts.push([.55 * Math.cos(a), -.55 + .55 * Math.sin(a)]); }
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push([.55 * Math.cos(a), .55 + .55 * Math.sin(a)]); }
    return { pts };
  }
  if (shape === 'torus') {
    const pts = [];
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; pts.push([.62 + .32 * Math.cos(a), .32 * Math.sin(a)]); }
    return { pts, closed: true };
  }
  return { pts: [[0, -1.19], [.40, -1.19], [.48, -1.13], [.48, -.97], [.58, -.89], [.62, -.75], [.62, .45], [.58, .65], [.45, .82], [.25, .9], [.16, .91], [.16, 1.03], [.22, 1.06], [.22, 1.15], [.16, 1.2], [0, 1.2]], decor: true };
}

function ringPoint(prof, j, th) {
  const P = prof.pts, n = P.length;
  const idx = (k) => (prof.closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k)));
  const [r, y] = P[idx(j)], prev = P[idx(j - 1)], next = P[idx(j + 1)];
  const dr = next[0] - prev[0], dy = next[1] - prev[1], len = Math.hypot(dr, dy) || 1;
  return [r * Math.cos(th), y, r * Math.sin(th), dy / len * Math.cos(th), -dr / len, dy / len * Math.sin(th)];
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
}

const VS = `attribute vec3 p;attribute vec3 n;uniform float angle;uniform float tilt;uniform float aspect;uniform float zoom;varying vec3 vN;varying vec3 vP;varying vec3 vLocal;void main(){vLocal=p;float c=cos(angle),s=sin(angle);mat3 r=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec3 q=r*p;vec3 nn=r*n;mat3 a=mat3(1.,0.,0.,0.,cos(tilt),sin(tilt),0.,-sin(tilt),cos(tilt));q=a*q;vN=a*nn;vP=q;float w=4.7-q.z;gl_Position=vec4(q.x*2.8*zoom/aspect,q.y*2.8*zoom,-q.z*.2,w);}`;
const FS = `precision mediump float;varying vec3 vN;varying vec3 vP;varying vec3 vLocal;uniform vec3 uBase;uniform vec3 uLight;uniform float uAmb;uniform float uSpecK;uniform float uSpecPow;uniform float uRim;uniform float uAlpha;uniform float uDecor;uniform float uInt;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 l=normalize(uLight);vec3 v=normalize(vec3(0.,0.,4.)-vP);float d=max(0.,dot(n,l))*uInt;float spec=pow(max(0.,dot(n,normalize(l+v))),uSpecPow)*uSpecK*uInt;float rim=pow(1.-max(0.,dot(n,v)),2.);vec3 base=uBase;if(uDecor>.5){float band=smoothstep(.64,.66,vP.y);base=mix(base,vec3(.65,.68,.57)*(uBase/vec3(.25,.31,.27)),band*.9);float theta=atan(vLocal.z,vLocal.x);float stripe=(1.-smoothstep(.15,.18,abs(theta-.55)))*smoothstep(-.50,-.46,vLocal.y)*(1.-smoothstep(.33,.37,vLocal.y));base=mix(base,vec3(.69,.79,.43),stripe*.9);float seam=1.-smoothstep(.008,.024,abs(vP.y+.53));base=mix(base,base*.5,seam*.65);}vec3 col=base*(uAmb+.85*d)+spec*.6+rim*uRim*mix(base,vec3(.9,1.,.85),.5)*.35;gl_FragColor=vec4(col,uAlpha);}`;

function lightVec(deg) { const a = deg * Math.PI / 180; return [Math.sin(a) * 1.28, 1, Math.cos(a) * 1.28]; }

function initWebGL(canvas, cfg) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) throw new Error('No WebGL');
  const made = [];
  let lostHandler = null;
  const kill = () => {
    made.reverse().forEach((f) => { try { f(); } catch { /* context may already be gone */ } });
    made.length = 0;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
  };
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
    made.push(() => gl.deleteShader(s));
    return s;
  };
  try {
    const pr = gl.createProgram();
    made.push(() => gl.deleteProgram(pr));
    gl.attachShader(pr, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'program link failed');
    gl.useProgram(pr);
    const prof = cfg.profile, segments = 72, verts = [];
    const rows = prof.closed ? prof.pts.length : prof.pts.length - 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < segments; i++)
      for (const [a, b] of [[j, i], [j + 1, i], [j, i + 1], [j, i + 1], [j + 1, i], [j + 1, i + 1]]) verts.push(...ringPoint(prof, a, b / segments * Math.PI * 2));
    const buf = gl.createBuffer();
    made.push(() => gl.deleteBuffer(buf));
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    for (const [name, off] of [['p', 0], ['n', 12]]) {
      const loc = gl.getAttribLocation(pr, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, off);
    }
    const U = (n) => gl.getUniformLocation(pr, n);
    const u = { angle: U('angle'), tilt: U('tilt'), aspect: U('aspect'), zoom: U('zoom'), base: U('uBase'), light: U('uLight'), amb: U('uAmb'), specK: U('uSpecK'), specPow: U('uSpecPow'), rim: U('uRim'), alpha: U('uAlpha'), decor: U('uDecor'), int: U('uInt') };
    gl.enable(gl.DEPTH_TEST);
    const m = cfg.mat;
    if (m.alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    gl.uniform3fv(u.base, cfg.base);
    gl.uniform3fv(u.light, lightVec(cfg.lightAngle));
    gl.uniform1f(u.amb, m.amb); gl.uniform1f(u.specK, m.specK); gl.uniform1f(u.specPow, m.specPow);
    gl.uniform1f(u.rim, m.rim); gl.uniform1f(u.alpha, m.alpha); gl.uniform1f(u.decor, prof.decor ? 1 : 0); gl.uniform1f(u.int, cfg.lightIntensity);
    return {
      kind: 'webgl',
      draw(view, dpr) {
        fitCanvas(canvas, dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(u.angle, view.angle); gl.uniform1f(u.tilt, view.tilt);
        gl.uniform1f(u.aspect, canvas.width / canvas.height); gl.uniform1f(u.zoom, view.zoom);
        gl.drawArrays(gl.TRIANGLES, 0, verts.length / 6);
      },
      onLost(fn) { lostHandler = (e) => { e.preventDefault(); fn(); }; canvas.addEventListener('webglcontextlost', lostHandler); },
      dispose() {
        if (lostHandler) { canvas.removeEventListener('webglcontextlost', lostHandler); lostHandler = null; }
        kill();
      },
    };
  } catch (e) { kill(); throw e; }
}

function initSoftware(canvas, cfg) {
  const sc = canvas.getContext('2d');
  if (!sc) throw new Error('No Canvas 2D');
  const prof = cfg.profile, N = 40, faces = [];
  const rows = prof.closed ? prof.pts.length : prof.pts.length - 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) {
    const t = i / N * 2 * Math.PI, u = (i + 1) / N * 2 * Math.PI;
    const p = [ringPoint(prof, j, t), ringPoint(prof, j + 1, t), ringPoint(prof, j + 1, u), ringPoint(prof, j, u)];
    const nrm = [0, 1, 2].map((k) => (p[0][3 + k] + p[1][3 + k] + p[2][3 + k] + p[3][3 + k]) / 4);
    faces.push({ p: p.map((q) => q.slice(0, 3)), n: nrm, t: (t + u) / 2, j });
  }
  const m = cfg.mat, L = lightVec(cfg.lightAngle), ll = Math.hypot(...L), l = L.map((x) => x / ll);
  return {
    kind: 'software',
    onLost() {},
    dispose() {},
    draw(view, dpr) {
      const [w, hgt, d] = fitCanvas(canvas, dpr);
      sc.setTransform(d, 0, 0, d, 0, 0);
      sc.clearRect(0, 0, w, hgt);
      const c = Math.cos(view.angle), s = Math.sin(view.angle), ct = Math.cos(view.tilt), st = Math.sin(view.tilt), size = Math.min(w, hgt) * 1.44 * view.zoom;
      const rot = ([x, y, z]) => { const X = c * x + s * z; let Z = -s * x + c * z; const Y = ct * y - st * Z; Z = st * y + ct * Z; return [X, Y, Z]; };
      const hv = [l[0], l[1], l[2] + 1], hl = Math.hypot(...hv), hn = hv.map((x) => x / hl);
      const projected = faces.map((f) => {
        const ps = f.p.map((q) => { const [X, Y, Z] = rot(q); return [w / 2 + X * size / (4.7 - Z), hgt / 2 - Y * size / (4.7 - Z), Z]; });
        const n = rot(f.n), nl = Math.hypot(...n) || 1, nn = n.map((x) => x / nl);
        const dif = Math.max(0, nn[0] * l[0] + nn[1] * l[1] + nn[2] * l[2]) * cfg.lightIntensity;
        const spec = Math.pow(Math.max(0, nn[0] * hn[0] + nn[1] * hn[1] + nn[2] * hn[2]), m.specPow) * m.specK * cfg.lightIntensity;
        const rim = Math.pow(1 - Math.max(0, nn[2]), 2) * m.rim * .3;
        let base = cfg.base;
        if (prof.decor) {
          if (f.t > .35 && f.t < .78 && f.j >= 5 && f.j <= 6) base = [.6, .7, .36];
          else if (f.j >= 8) base = base.map((b) => Math.min(1, b * 2.2));
        }
        const col = base.map((b) => Math.min(255, Math.round(255 * (b * (m.amb + .85 * dif) + spec * .6 + rim))));
        return { ps, z: ps.reduce((a, p) => a + p[2], 0) / 4, color: `rgba(${col.join(',')},${m.alpha})` };
      }).sort((a, b) => a.z - b.z);
      for (const f of projected) {
        sc.beginPath();
        f.ps.forEach((p, i) => (i ? sc.lineTo(p[0], p[1]) : sc.moveTo(p[0], p[1])));
        sc.closePath();
        sc.fillStyle = f.color; sc.strokeStyle = f.color; sc.lineWidth = .6;
        sc.fill(); if (m.alpha === 1) sc.stroke();
      }
    },
  };
}

/**
 * @param {HTMLElement} el
 * @param {Partial<WebglParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {renderer: () => string, view: () => {angle:number,tilt:number,zoom:number}}}
 */
const STUDIO_MAT = { satin: 'satin', metal: 'metal', glass: 'glass', clay: 'clay' };

function paramDefault(name) {
  const spec = meta.params.find((s) => s.name === name);
  return spec ? spec.default : undefined;
}

export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    const lightIsDefault = p.lightAngle === paramDefault('lightAngle') && p.lightIntensity === paramDefault('lightIntensity');
    if (p.engine === 'auto' && p.forceRenderer === 'auto' && lightIsDefault) {
      // Hand over to the flagship renderer; it falls back to engine:'basic' (this file) by itself.
      // Zoom, turntable speed and adaptive quality are translated so callers of this component keep those params.
      el.dataset.shape = p.shape; el.dataset.material = p.material; el.dataset.engine = 'studio3d';
      const inner = h('div', { class: 'fe-webgl__studio' });
      el.append(inner);
      let handle = null;
      import('./studio3d.js').then((m) => {
        if (scope.disposed) return;
        handle = m.mount(inner, {
          label: p.label, shape: p.shape, material: STUDIO_MAT[p.material] || 'satin', color: p.color,
          turntable: p.autoRotate, turntableSpeed: p.rotationSpeed, maxPixelRatio: p.maxPixelRatio,
          quality: p.autoQuality ? 'auto' : 'medium', enableZoom: p.enableZoom, zoom: p.zoom, controls: false,
          ui: { pause: p.pauseLabel, resume: p.resumeLabel },
        });
      }).catch(() => { if (!scope.disposed) { el.dataset.engine = 'basic'; el.dataset.fallbackReason = 'three-unavailable'; handle = mount(inner, { ...params, engine: 'basic' }); } });
      scope.add(() => { if (handle) handle.destroy(); });
      return {};
    }
    if (p.engine === 'auto' && p.forceRenderer === 'auto') el.dataset.fallbackReason = 'light-params';
    const view3 = { angle: .4, tilt: .14, zoom: p.zoom };
    let spin = p.autoRotate, userOverride = false, dragging = false, lastX = 0, lastY = 0, renderer = null, dprCap = p.maxPixelRatio;
    const pointers = new Map();
    let pinchStart = 0, zoomStart = 1;
    const cfg = {
      profile: profileFor(p.shape),
      mat: MATERIALS[p.material],
      base: hexToRgb(p.color) || MATERIALS[p.material].base,
      lightAngle: p.lightAngle,
      lightIntensity: p.lightIntensity,
    };
    el.dataset.shape = p.shape;
    el.dataset.material = p.material;
    const view = h('div', { class: 'fe-webgl__view', tabindex: '0', role: 'img', 'aria-label': p.label });
    const hud = h('div', { class: 'fe-webgl__hud' });
    const orbit = h('button', { class: 'fe-webgl__orbit', type: 'button', 'aria-pressed': 'true' });
    const fallback = h('div', { class: 'fe-webgl__fallback', role: 'img', 'aria-label': p.label }, p.fallbackText);
    fallback.hidden = true;
    el.append(view, fallback, orbit, hud);

    // Reduced motion wins unless the user explicitly pressed "resume" on this component (D-007).
    const rotating = () => spin && (!motion.reduced || userOverride);
    let slow = 0;
    const loop = createRenderLoop(el, {
      animating: () => !!renderer && (rotating() || dragging),
      draw: (t, dt) => {
        if (rotating() && !dragging) view3.angle += dt * p.rotationSpeed;
        if (p.autoQuality && rotating() && dprCap > 1) {
          slow = dt > 30 ? slow + 1 : Math.max(0, slow - 2);
          if (slow > 45) { dprCap = Math.max(1, dprCap - .25); slow = 0; el.dataset.quality = String(dprCap); }
        }
        if (renderer) renderer.draw(view3, dprCap);
      },
    }, scope);
    el.dataset.quality = String(dprCap);

    function updateButton() {
      const on = rotating();
      orbit.textContent = on ? p.pauseLabel : p.resumeLabel;
      orbit.setAttribute('aria-pressed', String(on));
      el.dataset.override = String(userOverride);
    }
    function setZoom(z) {
      view3.zoom = Math.min(1.8, Math.max(.6, z));
      el.dataset.zoom = view3.zoom.toFixed(2);
      loop.invalidate();
    }
    el.dataset.zoom = view3.zoom.toFixed(2);

    function startRenderer(kinds) {
      if (renderer) { renderer.dispose(); renderer = null; }
      view.replaceChildren();
      for (const kind of kinds) {
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        view.append(canvas);
        try {
          const r = kind === 'webgl' ? initWebGL(canvas, cfg) : initSoftware(canvas, cfg);
          renderer = r;
          canvas.dataset.renderer = r.kind;
          el.dataset.renderer = r.kind;
          hud.textContent = r.kind === 'webgl' ? p.hudText : p.hudTextSoftware;
          if (r.kind === 'webgl') r.onLost(() => { if (!scope.disposed) { console.warn('form/webgl: context lost, switching to software renderer'); startRenderer(['software']); } });
          view.hidden = false; fallback.hidden = true; orbit.disabled = false;
          loop.invalidate();
          return;
        } catch (e) {
          console.warn(`form/webgl: ${kind} unavailable (${e.message})`);
          canvas.remove();
        }
      }
      el.dataset.renderer = 'none';
      view.hidden = true; fallback.hidden = false; orbit.disabled = true; hud.textContent = '';
    }

    const order = { auto: ['webgl', 'software'], webgl: ['webgl'], software: ['software'], none: [] }[p.forceRenderer];
    startRenderer(order);
    scope.add(() => { if (renderer) { renderer.dispose(); renderer = null; } });

    // Pointer: one pointer orbits (mouse also tilts), two pointers pinch-zoom.
    scope.on(view, 'pointerdown', (e) => {
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      try { view.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      if (pointers.size === 2 && p.enableZoom) {
        const [a, b] = [...pointers.values()];
        pinchStart = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; zoomStart = view3.zoom; dragging = false;
      } else if (pointers.size === 1) { dragging = true; lastX = e.clientX; lastY = e.clientY; }
      loop.invalidate();
    });
    scope.on(view, 'pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2 && p.enableZoom) {
        const [a, b] = [...pointers.values()];
        setZoom(zoomStart * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinchStart);
        el.dataset.pinch = 'true';
        return;
      }
      if (dragging) {
        view3.angle += (e.clientX - lastX) * .015;
        if (e.pointerType === 'mouse') view3.tilt = Math.max(-.6, Math.min(.8, view3.tilt + (e.clientY - lastY) * .006));
        lastX = e.clientX; lastY = e.clientY;
        loop.invalidate();
      }
    });
    const end = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) delete el.dataset.pinch; dragging = pointers.size === 1; if (dragging) [lastX, lastY] = [...pointers.values()][0]; loop.invalidate(); };
    scope.on(view, 'pointerup', end);
    scope.on(view, 'pointercancel', end);
    scope.on(view, 'wheel', (e) => {
      // Only zoom on a pinch gesture (ctrlKey) or when the view has focus, so page scrolling is not hijacked.
      if (!p.enableZoom || !(e.ctrlKey || document.activeElement === view)) return;
      e.preventDefault();
      setZoom(view3.zoom * Math.exp(-e.deltaY * .002));
    }, { passive: false });
    scope.on(view, 'dblclick', () => { if (p.enableZoom) setZoom(p.zoom); });
    scope.on(view, 'keydown', (e) => {
      let used = true;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') view3.angle += (e.key === 'ArrowLeft' ? -1 : 1) * .15;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') view3.tilt = Math.max(-.6, Math.min(.8, view3.tilt + (e.key === 'ArrowUp' ? -1 : 1) * .08));
      else if (p.enableZoom && (e.key === '+' || e.key === '=')) setZoom(view3.zoom * 1.1);
      else if (p.enableZoom && (e.key === '-' || e.key === '_')) setZoom(view3.zoom / 1.1);
      else if (p.enableZoom && e.key === '0') setZoom(p.zoom);
      else used = false;
      if (used) { e.preventDefault(); loop.invalidate(); }
    });
    // Orbit button. Under reduced motion, "resume" starts rotation for THIS component only;
    // the global reduced-motion setting is never changed (D-007 fix).
    scope.on(orbit, 'click', () => {
      if (rotating()) { spin = false; userOverride = false; }
      else { spin = true; userOverride = motion.reduced; }
      updateButton(); loop.invalidate();
    });
    scope.add(motion.subscribe((r) => { if (r) userOverride = false; updateButton(); loop.invalidate(); }));
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => loop.invalidate());
      ro.observe(el);
      scope.add(() => ro.disconnect());
    }
    updateButton();
    return { renderer: () => (renderer ? renderer.kind : 'none'), view: () => ({ ...view3 }) };
  });
}
