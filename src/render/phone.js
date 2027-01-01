// The phone on the studio stage (D-068): a plain phone, no brand's shape, made in code. A metal frame with
// rounded corners and soft edges, a black glass front, a back in the chosen material, side buttons and a small
// camera at the back. The screen's proportions are those of the phone tour's photographs (390 x 844).
//
// The screen's picture is laid over the finished frame, after tone mapping (ScreenPass), so a site's colours
// reach the eye as they are. Over it lies the sheen of its glass: a broad soft light fixed in the room, which
// slides across the screen as the phone turns. It is held low, so a dark page stays dark under every light rig.
import * as THREE from '../../vendor/three/three.module.js';
import { Pass, FullScreenQuad } from '../../vendor/three/addons/postprocessing/Pass.js';

const SH = 2.1, SW = (SH * 390) / 844; // the screen
const BEZEL = 0.026, RIM = 0.014, EDGE = BEZEL + RIM;
export const PHONE = { w: SW + 2 * EDGE, h: SH + 2 * EDGE, d: 0.112, screenW: SW, screenH: SH, radius: 0.118 };

/** The outline of a rounded rectangle, counter-clockwise: [x, y, nx, ny] per point. */
function outline(w, h, r, seg) {
  const pts = [], cx = w / 2 - r, cy = h / 2 - r;
  [[cx, cy], [-cx, cy], [-cx, -cy], [cx, -cy]].forEach(([x, y], q) => {
    for (let i = 0; i <= seg; i++) {
      const a = ((q + i / seg) * Math.PI) / 2, nx = Math.cos(a), ny = Math.sin(a);
      pts.push([x + r * nx, y + r * ny, nx, ny]);
    }
  });
  return pts;
}

function geometry(pos, nor, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A flat rounded rectangle facing +z (or -z with `back`), its UVs 0..1 across it. */
export function plate(w, h, r, z = 0, back = false, seg = 14) {
  const s = back ? -1 : 1, pos = [0, 0, z], nor = [0, 0, s], uv = [0.5, 0.5], idx = [];
  const pts = outline(w, h, r, seg);
  pts.forEach(([x, y], i) => {
    pos.push(x, y, z); nor.push(0, 0, s); uv.push(x / w + 0.5, y / h + 0.5);
    const a = i + 1, b = ((i + 1) % pts.length) + 1;
    if (back) idx.push(0, b, a); else idx.push(0, a, b);
  });
  return geometry(pos, nor, uv, idx);
}

/** A slab: a rounded rectangle `d` deep, centred on z = 0, its edges rounded by `b`, smoothly shaded. */
export function slab(w, h, r, d, b, seg = 14, steps = 5) {
  const pts = outline(w, h, r, seg), n = pts.length;
  const rings = []; // [inset, z, outward, forward]
  for (let k = 0; k <= steps; k++) { const t = (k / steps) * (Math.PI / 2); rings.push([b - b * Math.sin(t), d / 2 - b + b * Math.cos(t), Math.sin(t), Math.cos(t)]); }
  for (let k = steps; k >= 0; k--) { const t = (k / steps) * (Math.PI / 2); rings.push([b - b * Math.sin(t), -(d / 2 - b + b * Math.cos(t)), Math.sin(t), -Math.cos(t)]); }
  const pos = [], nor = [], uv = [], idx = [];
  rings.forEach(([inset, z, o, f], j) => {
    for (let i = 0; i <= n; i++) {
      const [x, y, nx, ny] = pts[i % n];
      pos.push(x - nx * inset, y - ny * inset, z); nor.push(nx * o, ny * o, f); uv.push(i / n, j / (rings.length - 1));
      if (j && i) { const a = j * (n + 1) + i, c = a - (n + 1); idx.push(c - 1, a - 1, a, c - 1, a, c); }
    }
  });
  for (const s of [1, -1]) {
    const c0 = pos.length / 3;
    pos.push(0, 0, (s * d) / 2); nor.push(0, 0, s); uv.push(0.5, 0.5);
    pts.forEach(([x, y, nx, ny], i) => {
      pos.push(x - nx * b, y - ny * b, (s * d) / 2); nor.push(0, 0, s); uv.push(x / w + 0.5, y / h + 0.5);
      const p = c0 + 1 + i, q = c0 + 1 + ((i + 1) % n);
      if (s > 0) idx.push(c0, p, q); else idx.push(c0, q, p);
    });
  }
  return geometry(pos, nor, uv, idx);
}

function blank(aspect) {
  const c = document.createElement('canvas'); c.width = Math.round(168 * Math.min(1, aspect)); c.height = Math.round(168 / Math.max(1, aspect));
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#252a29'); grad.addColorStop(1, '#0f1211');
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** A picture for the screen. Its values stay as they are in the file: ScreenPass works in sRGB. */
function picture(image, anisotropy) {
  const t = new THREE.Texture(image);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}
function repaint(t, image) {
  if (t.image === image) return;
  // WebGL's texture storage cannot change size; pictures of one size (a tour's frames) update in place.
  if (t.image.width !== image.width || t.image.height !== image.height) t.dispose();
  t.image = image; t.needsUpdate = true;
}
/** How much of a picture the screen shows: all of one with its proportions; others fill it, held at the top. */
function fit(image, out, s) {
  const a = image.width / image.height;
  if (!(a > 0) || Math.abs(a / s - 1) < 0.01) return out.set(1, 1, 0, 0);
  return a > s ? out.set(s / a, 1, (1 - s / a) / 2, 0) : out.set(1, a / s, 0, 1 - a / s);
}

/**
 * Returns { group, parts, screen } like the stage's other products, the phone standing on y = 0.
 * Parts with `own` keep their material; the others take the stage's.
 */
export function buildPhone(anisotropy = 4) {
  const { w: W, h: H, d: D, radius: r } = PHONE, R = r + EDGE, B = 0.02, gap = 0.0015;
  const parts = [];
  const add = (geo, role, x = 0, y = 0, z = 0, own = null) => {
    const mesh = new THREE.Mesh(geo, own);
    mesh.position.set(x, H / 2 + y, z);
    mesh.castShadow = role !== 'screen'; mesh.receiveShadow = false;
    parts.push({ mesh, role, own: !!own, base: mesh.position.clone(), explode: [0, 0] });
    return mesh;
  };
  const glass = new THREE.MeshPhysicalMaterial({ color: '#050506', metalness: 0, roughness: 0.22, specularIntensity: 0.35 });
  const lens = new THREE.MeshPhysicalMaterial({ color: '#07090f', metalness: 0, roughness: 0.18, specularIntensity: 0.6 });

  add(slab(W, H, R, D, B), 'frame');
  const iw = W - 2 * B + 0.012, ih = H - 2 * B + 0.012, ir = R - B + 0.006;
  add(plate(iw, ih, ir, D / 2 + gap), 'cover', 0, 0, 0, glass);
  add(plate(iw, ih, ir, -D / 2 - gap, true), 'body');
  // The screen's place in the scene; ScreenPass draws its picture.
  const screen = add(plate(SW, SH, r), 'screen', 0, 0, D / 2 + gap * 2, new THREE.MeshBasicMaterial({ visible: false }));

  for (const [side, y, len] of [[1, 0.42, 0.26], [-1, 0.56, 0.17], [-1, 0.33, 0.17]]) {
    const g = slab(len, 0.036, 0.017, 0.03, 0.008, 5, 3).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    add(g, 'frame', (side * W) / 2, y, 0);
  }
  const cx = W / 2 - 0.2, cy = H / 2 - 0.27;
  add(slab(0.2, 0.36, 0.099, 0.04, 0.012, 12, 4), 'body', cx, cy, -D / 2 - 0.004);
  for (const dy of [0.082, -0.082]) {
    add(new THREE.CylinderGeometry(0.07, 0.072, 0.016, 40).rotateX(Math.PI / 2), 'frame', cx, cy + dy, -D / 2 - 0.028);
    add(new THREE.CylinderGeometry(0.056, 0.056, 0.004, 40).rotateX(Math.PI / 2), 'cover', cx, cy + dy, -D / 2 - 0.037, lens);
  }

  const group = new THREE.Group();
  parts.forEach((p) => group.add(p.mesh));
  return { group, parts, screen: makeScreen(screen, parts, { w: SW, h: SH, r, anisotropy }) };
}

/**
 * The screen of a device: `screen` is the mesh that marks its place, a w x h rectangle with corners of radius
 * `r` in its z = 0 plane, facing +z. `block`, a box in the space of `screen.parent` ({min, max}), hides the
 * screen where it stands in front of it (a laptop's base, D-074).
 */
export function makeScreen(screen, parts, { w, h, r, anisotropy = 4, block = null }) {
  const s = w / h, first = picture(blank(s), anisotropy);
  const uniforms = {
    tDiffuse: { value: null }, tNow: { value: first }, tBefore: { value: first },
    fitNow: { value: new THREE.Vector4(1, 1, 0, 0) }, fitBefore: { value: new THREE.Vector4(1, 1, 0, 0) },
    fade: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) },
    toScreen: { value: new THREE.Matrix4() }, toWorld: { value: new THREE.Matrix3() },
    extent: { value: new THREE.Vector2(w / 2, h / 2) }, radius: { value: r },
    toBlock: { value: new THREE.Matrix4() }, blockMin: { value: new THREE.Vector3(...(block ? block.min : [0, 0, 0])) },
    blockMax: { value: new THREE.Vector3(...(block ? block.max : [0, 0, 0])) }, blocked: { value: block ? 1 : 0 },
  };
  let before = null;
  return {
    mesh: screen, uniforms, block,
    /** Show `image`; with `from`, `amount` (0..1) of that earlier picture is still mixed in. */
    show(image, from = null, amount = 0) {
      repaint(first, image); fit(image, uniforms.fitNow.value, s);
      if (from && amount > 0) {
        if (!before) before = picture(from, anisotropy); else repaint(before, from);
        fit(from, uniforms.fitBefore.value, s);
        uniforms.tBefore.value = before; uniforms.fade.value = Math.min(1, amount);
      } else { uniforms.tBefore.value = first; uniforms.fade.value = 0; }
    },
    /** How much of the earlier picture is still mixed in (0 ends the cross-fade). */
    fade(amount) {
      uniforms.fade.value = uniforms.tBefore.value === first ? 0 : Math.max(0, Math.min(1, amount));
      if (!uniforms.fade.value) uniforms.tBefore.value = first;
    },
    /** The colour of the light the glass reflects. */
    light(color) { uniforms.tint.value.set(color); },
    dispose() {
      first.dispose(); if (before) before.dispose();
      new Set(parts.filter((p) => p.own).map((p) => p.mesh.material)).forEach((m) => m.dispose());
    },
  };
}

const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse, tNow, tBefore;
uniform vec4 fitNow, fitBefore;
uniform float fade, radius;
uniform vec3 tint;
uniform mat4 toScreen;
uniform mat3 toWorld;
uniform vec2 extent;
uniform mat4 toBlock;
uniform vec3 blockMin, blockMax;
uniform float blocked;
varying vec2 vUv;
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 a = toScreen * vec4(ndc, -1.0, 1.0), b = toScreen * vec4(ndc, 1.0, 1.0);
  vec3 o = a.xyz / a.w, d = b.xyz / b.w - o;
  // Only from in front: from behind, the body hides the screen.
  if (o.z <= 0.0 || d.z > -1e-5) { gl_FragColor = base; return; }
  vec3 p = o + d * (-o.z / d.z);
  vec2 q = abs(p.xy) - (extent - radius);
  float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float px = max(fwidth(dist), 1e-5);
  float cover = clamp(0.5 - dist / px, 0.0, 1.0);
  if (blocked > 0.5 && cover > 0.0) {
    // Does the ray meet the box in front of the screen before it reaches the screen?
    vec3 bo = (toBlock * vec4(o, 1.0)).xyz, bd = (toBlock * vec4(p, 1.0)).xyz - bo;
    vec3 inv = 1.0 / (bd + vec3(equal(bd, vec3(0.0))) * 1e-7);
    vec3 t0 = (blockMin - bo) * inv, t1 = (blockMax - bo) * inv, lo = min(t0, t1), hi = max(t0, t1);
    float near = max(max(lo.x, lo.y), lo.z), far = min(min(hi.x, hi.y), hi.z);
    if (near <= far && far > 0.0 && near < 1.0) cover = 0.0;
  }
  vec2 uv = clamp(p.xy / (extent * 2.0) + 0.5, 0.0, 1.0);
  vec3 c = texture2D(tNow, uv * fitNow.xy + fitNow.zw).rgb;
  if (fade > 0.0) c = mix(c, texture2D(tBefore, uv * fitBefore.xy + fitBefore.zw).rgb, fade);
  // The glass: one broad soft light on each side of the viewer, fixed in the room, so it slides across the
  // screen as the phone turns; stronger at a slant. Screened over the picture.
  vec3 v = normalize(d);
  vec3 r = toWorld * reflect(v, vec3(0.0, 0.0, 1.0));
  float s = abs(r.x) + r.y * 0.7;
  float band = smoothstep(0.50, 0.56, s) * (1.0 - smoothstep(0.58, 1.0, s));
  float fres = pow(1.0 - clamp(-v.z, 0.0, 1.0), 5.0);
  vec3 refl = tint * (band * (0.085 + 0.3 * fres) + fres * 0.10);
  c = c + (1.0 - c) * clamp(refl, 0.0, 0.5);
  gl_FragColor = vec4(mix(base.rgb, c, cover), max(base.a, cover));
}`;

/** Lays a device's screen over the tone-mapped frame. `screen` is makeScreen()'s. */
export class ScreenPass extends Pass {
  constructor(screen, camera) {
    super();
    this.screen = screen; this.camera = camera;
    this.material = new THREE.ShaderMaterial({
      uniforms: screen.uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAGMENT,
    });
    this.quad = new FullScreenQuad(this.material);
    this.inv = new THREE.Matrix4();
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.screen.uniforms, m = this.screen.mesh, cam = this.camera;
    m.updateWorldMatrix(true, false); cam.updateMatrixWorld();
    // clip space -> the screen's own space, whose plane is z = 0
    this.inv.copy(m.matrixWorld).invert();
    u.toScreen.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert().premultiply(this.inv);
    u.toWorld.value.setFromMatrix4(m.matrixWorld);
    if (this.screen.block) u.toBlock.value.copy(m.matrix); // from the screen's space to its parent's
    u.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}
