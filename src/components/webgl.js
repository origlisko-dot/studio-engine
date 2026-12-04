// form/webgl — draggable procedural 3D bottle. WebGL 1, with a Canvas 2D software
// mesh fallback, and a text fallback if neither is available.
import { createComponent, createRenderLoop, fitCanvas, motion, h } from '../core.js';

/**
 * @typedef {Object} WebglParams
 * @property {string} label           Accessible name of the 3D view.
 * @property {string} hudText         Hint shown with the WebGL renderer.
 * @property {string} hudTextSoftware Hint shown with the Canvas 2D fallback renderer.
 * @property {string} pauseLabel      Orbit button text while rotating.
 * @property {string} resumeLabel     Orbit button text while paused.
 * @property {string} fallbackText    Text shown when no renderer works.
 * @property {boolean} autoRotate     Start rotating automatically (ignored under reduced motion).
 * @property {number} rotationSpeed   Radians per millisecond.
 * @property {number} maxPixelRatio   Cap for devicePixelRatio (render resolution).
 * @property {string} forceRenderer   'auto' | 'webgl' | 'software' | 'none' (mainly for tests).
 */

/** @type {import('../core.js').ComponentMeta} */
export const meta = {
  id: 'form/webgl',
  key: 'webgl',
  rootClass: 'fe-webgl',
  technology: 'WebGL 1 → Canvas 2D software mesh → text',
  interaction: 'Orbit by pointer drag or ArrowLeft/ArrowRight; pause/resume button',
  fallback: 'WebGL → Canvas 2D mesh → text message (also after a lost WebGL context)',
  cleanup: 'Pointer/keyboard/resize listeners, RAF, IntersectionObserver, ResizeObserver, motion subscription, WebGL buffers/program and the context itself',
  limitation: 'Generic procedural bottle, no GLB loading, no real product dimensions',
  params: [
    { name: 'label', kind: 'string', type: 'string', default: 'Rotating three-dimensional product bottle', description: 'Accessible name of the 3D view.' },
    { name: 'hudText', kind: 'string', type: 'string', default: 'DRAG OR USE ARROW KEYS TO ORBIT / DEMO OBJECT', description: 'Hint shown with the WebGL renderer.' },
    { name: 'hudTextSoftware', kind: 'string', type: 'string', default: 'DRAG OR USE ARROW KEYS TO ORBIT / SOFTWARE 3D', description: 'Hint shown with the Canvas 2D fallback renderer.' },
    { name: 'pauseLabel', kind: 'string', type: 'string', default: 'Pause rotation', description: 'Orbit button text while rotating.' },
    { name: 'resumeLabel', kind: 'string', type: 'string', default: 'Resume rotation', description: 'Orbit button text while paused.' },
    { name: 'fallbackText', kind: 'string', type: 'string', default: '3D rendering is not available in this browser.', description: 'Text shown when neither WebGL nor Canvas 2D works.' },
    { name: 'autoRotate', kind: 'boolean', type: 'boolean', default: true, description: 'Start rotating automatically. Ignored while reduced motion is on.' },
    { name: 'rotationSpeed', kind: 'number', type: 'number', default: 0.00055, min: 0, max: 0.01, description: 'Auto-rotation speed in radians per millisecond.' },
    { name: 'maxPixelRatio', kind: 'number', type: 'number', default: 1.5, min: 1, max: 3, description: 'Cap for devicePixelRatio, i.e. the render resolution budget.' },
    { name: 'forceRenderer', kind: 'enum', type: "'auto' | 'webgl' | 'software' | 'none'", values: ['auto', 'webgl', 'software', 'none'], default: 'auto', description: "'auto' tries WebGL then software. 'webgl' disables the software fallback; 'none' shows only the text fallback. Mainly for tests." },
  ],
};

// Bottle silhouette as [radius, y] pairs, lathed around the Y axis.
const PROFILE = [[0, -1.19], [.40, -1.19], [.48, -1.13], [.48, -.97], [.58, -.89], [.62, -.75], [.62, .45], [.58, .65], [.45, .82], [.25, .9], [.16, .91], [.16, 1.03], [.22, 1.06], [.22, 1.15], [.16, 1.2], [0, 1.2]];

const VS = `attribute vec3 p;attribute vec3 n;uniform float angle;uniform float aspect;varying vec3 vN;varying vec3 vP;varying vec3 vLocal;void main(){vLocal=p;float c=cos(angle),s=sin(angle);mat3 r=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec3 q=r*p;vec3 nn=r*n;float tilt=.14;mat3 a=mat3(1.,0.,0.,0.,cos(tilt),sin(tilt),0.,-sin(tilt),cos(tilt));q=a*q;vN=a*nn;vP=q;float w=4.7-q.z;gl_Position=vec4(q.x*2.8/aspect,q.y*2.8,-q.z*.2,w);}`;
const FS = `precision mediump float;varying vec3 vN;varying vec3 vP;varying vec3 vLocal;void main(){vec3 n=normalize(vN);vec3 l=normalize(vec3(-.8,1.,1.));vec3 v=normalize(vec3(0.,0.,4.)-vP);float d=max(0.,dot(n,l));float spec=pow(max(0.,dot(n,normalize(l+v))),26.);float rim=pow(1.-max(0.,dot(n,v)),2.);float band=smoothstep(.64,.66,vP.y);vec3 base=mix(vec3(.25,.31,.27),vec3(.65,.68,.57),band);float theta=atan(vLocal.z,vLocal.x);float stripe=(1.-smoothstep(.15,.18,abs(theta-.55)))*smoothstep(-.50,-.46,vLocal.y)*(1.-smoothstep(.33,.37,vLocal.y));base=mix(base,vec3(.69,.79,.43),stripe*.9);float seam=1.-smoothstep(.008,.024,abs(vP.y+.53));base=mix(base,vec3(.13,.17,.13),seam*.65);vec3 col=base*(.42+.85*d)+spec*.6+rim*vec3(.22,.28,.17);gl_FragColor=vec4(col,1.);}`;

/** @returns {{kind:'webgl', draw:(angle:number)=>void, dispose:()=>void, onLost:(fn:()=>void)=>void}} */
function initWebGL(canvas, maxDpr) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) throw new Error('No WebGL');
  const made = [];
  let lostHandler = null;
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
    made.push(() => gl.deleteShader(s));
    return s;
  };
  const pr = gl.createProgram();
  made.push(() => gl.deleteProgram(pr));
  try {
    gl.attachShader(pr, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'program link failed');
    gl.useProgram(pr);
    const segments = 72, verts = [];
    const point = (j, i) => {
      const [r, y] = PROFILE[j], th = i / segments * Math.PI * 2;
      const prev = PROFILE[Math.max(0, j - 1)], next = PROFILE[Math.min(PROFILE.length - 1, j + 1)];
      const dr = next[0] - prev[0], dy = next[1] - prev[1], len = Math.hypot(dr, dy) || 1;
      return [r * Math.cos(th), y, r * Math.sin(th), dy / len * Math.cos(th), -dr / len, dy / len * Math.sin(th)];
    };
    for (let j = 0; j < PROFILE.length - 1; j++) for (let i = 0; i < segments; i++)
      for (const [a, b] of [[j, i], [j + 1, i], [j, i + 1], [j, i + 1], [j + 1, i], [j + 1, i + 1]]) verts.push(...point(a, b));
    const buf = gl.createBuffer();
    made.push(() => gl.deleteBuffer(buf));
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    for (const [name, off] of [['p', 0], ['n', 12]]) {
      const loc = gl.getAttribLocation(pr, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, off);
    }
    const uAngle = gl.getUniformLocation(pr, 'angle'), uAspect = gl.getUniformLocation(pr, 'aspect');
    gl.enable(gl.DEPTH_TEST);
    return {
      kind: 'webgl',
      draw(angle) {
        fitCanvas(canvas, maxDpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(uAngle, angle);
        gl.uniform1f(uAspect, canvas.width / canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, verts.length / 6);
      },
      onLost(fn) { lostHandler = (e) => { e.preventDefault(); fn(); }; canvas.addEventListener('webglcontextlost', lostHandler); },
      dispose() {
        if (lostHandler) { canvas.removeEventListener('webglcontextlost', lostHandler); lostHandler = null; }
        made.reverse().forEach((f) => { try { f(); } catch { /* context may already be gone */ } });
        const ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      },
    };
  } catch (e) {
    made.reverse().forEach((f) => { try { f(); } catch { /* ignore */ } });
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    throw e;
  }
}

function initSoftware(canvas, maxDpr) {
  const sc = canvas.getContext('2d');
  if (!sc) throw new Error('No Canvas 2D');
  const N = 40, faces = [];
  for (let j = 0; j < PROFILE.length - 1; j++) for (let i = 0; i < N; i++) {
    const t = i / N * 2 * Math.PI, u = (i + 1) / N * 2 * Math.PI;
    const v = (k, a) => [PROFILE[k][0] * Math.cos(a), PROFILE[k][1], PROFILE[k][0] * Math.sin(a)];
    faces.push({ p: [v(j, t), v(j + 1, t), v(j + 1, u), v(j, u)], t: (t + u) / 2, j });
  }
  return {
    kind: 'software',
    onLost() {},
    dispose() {},
    draw(angle) {
      const [w, hgt, d] = fitCanvas(canvas, maxDpr);
      sc.setTransform(d, 0, 0, d, 0, 0);
      sc.clearRect(0, 0, w, hgt);
      const c = Math.cos(angle), s = Math.sin(angle), tilt = .14, ct = Math.cos(tilt), st = Math.sin(tilt), size = Math.min(w, hgt) * 1.44;
      const projected = faces.map((f) => {
        const ps = f.p.map(([x, y, z]) => {
          const X = c * x + s * z; let Z = -s * x + c * z; const Y = ct * y - st * Z;
          Z = st * y + ct * Z;
          return [w / 2 + X * size / (4.7 - Z), hgt / 2 - Y * size / (4.7 - Z), Z];
        });
        const mid = f.t - angle, light = Math.max(0, Math.cos(mid) * -.45 + Math.sin(mid) * .78), rim = Math.pow(1 - Math.abs(Math.sin(mid)), 2);
        const stripe = f.t > .35 && f.t < .78 && f.j >= 5 && f.j <= 6, top = f.j >= 8;
        const base = stripe ? [150, 175, 90] : top ? [140, 153, 124] : [68, 90, 77];
        const k = .55 + light * .95 + rim * .22;
        return { ps, z: ps.reduce((a, p) => a + p[2], 0) / 4, color: 'rgb(' + base.map((b) => Math.min(255, Math.round(b * k))).join(',') + ')' };
      }).sort((a, b) => a.z - b.z);
      for (const f of projected) {
        sc.beginPath();
        f.ps.forEach((p, i) => (i ? sc.lineTo(p[0], p[1]) : sc.moveTo(p[0], p[1])));
        sc.closePath();
        sc.fillStyle = f.color; sc.strokeStyle = f.color; sc.lineWidth = .6;
        sc.fill(); sc.stroke();
      }
    },
  };
}

/**
 * @param {HTMLElement} el
 * @param {Partial<WebglParams>} [params]
 * @returns {import('../core.js').ComponentHandle & {renderer: () => string}}
 */
export function mount(el, params) {
  return createComponent(el, meta, params, ({ el, p, scope }) => {
    let angle = .4, spin = p.autoRotate, dragging = false, lastX = 0, renderer = null;
    const view = h('div', { class: 'fe-webgl__view', tabindex: '0', role: 'img', 'aria-label': p.label });
    const hud = h('div', { class: 'fe-webgl__hud' });
    const orbit = h('button', { class: 'fe-webgl__orbit', type: 'button', 'aria-pressed': 'true' });
    const fallback = h('div', { class: 'fe-webgl__fallback', role: 'img', 'aria-label': p.label }, p.fallbackText);
    fallback.hidden = true;
    el.append(view, fallback, orbit, hud);

    const rotating = () => spin && !motion.reduced;
    const loop = createRenderLoop(el, {
      animating: () => !!renderer && (rotating() || dragging),
      minInterval: 0,
      draw: (t, dt) => {
        if (rotating() && !dragging) angle += dt * p.rotationSpeed;
        if (renderer) renderer.draw(angle);
      },
    }, scope);

    function updateButton() {
      const on = rotating();
      orbit.textContent = on ? p.pauseLabel : p.resumeLabel;
      orbit.setAttribute('aria-pressed', String(on));
    }

    function startRenderer(kinds) {
      if (renderer) { renderer.dispose(); renderer = null; }
      view.replaceChildren();
      for (const kind of kinds) {
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        view.append(canvas);
        try {
          const r = kind === 'webgl' ? initWebGL(canvas, p.maxPixelRatio) : initSoftware(canvas, p.maxPixelRatio);
          renderer = r;
          canvas.dataset.renderer = r.kind;
          el.dataset.renderer = r.kind;
          hud.textContent = r.kind === 'webgl' ? p.hudText : p.hudTextSoftware;
          // If the GPU context is lost later, degrade to the software renderer instead of freezing.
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

    // Pointer drag (on the view, so the canvas can be swapped under it)
    scope.on(view, 'pointerdown', (e) => {
      dragging = true; lastX = e.clientX;
      try { view.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      loop.invalidate();
    });
    scope.on(view, 'pointermove', (e) => { if (dragging) { angle += (e.clientX - lastX) * .015; lastX = e.clientX; loop.invalidate(); } });
    const end = () => { dragging = false; loop.invalidate(); };
    scope.on(view, 'pointerup', end);
    scope.on(view, 'pointercancel', end);
    // Keyboard orbit
    scope.on(view, 'keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        angle += (e.key === 'ArrowLeft' ? -1 : 1) * .15;
        e.preventDefault(); loop.invalidate();
      }
    });
    // Orbit button. Under reduced motion, clicking "resume" is an explicit user request to turn motion back on.
    scope.on(orbit, 'click', () => {
      if (motion.reduced) { motion.set(false); spin = true; } else spin = !spin;
      updateButton(); loop.invalidate();
    });
    scope.add(motion.subscribe(() => { updateButton(); loop.invalidate(); }));
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => loop.invalidate());
      ro.observe(el);
      scope.add(() => ro.disconnect());
    }
    updateButton();
    return { renderer: () => (renderer ? renderer.kind : 'none') };
  });
}
