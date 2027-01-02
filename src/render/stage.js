// Three.js studio stage for form/studio3d. Loaded lazily (dynamic import) so the
// component can fall back to the dependency-free renderer when this module, the
// vendored Three.js build or WebGL 2 is unavailable. See docs/decisions.md D-018.
import * as THREE from '../../vendor/three/three.module.js';
import { OrbitControls } from '../../vendor/three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from '../../vendor/three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from '../../vendor/three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from '../../vendor/three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from '../../vendor/three/addons/postprocessing/Pass.js';
import { OutputPass } from '../../vendor/three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from '../../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from '../../vendor/three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from '../../vendor/three/addons/postprocessing/BokehPass.js';
import { SMAAPass } from '../../vendor/three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from '../../vendor/three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from '../../vendor/three/addons/postprocessing/ShaderPass.js';
import { CopyShader } from '../../vendor/three/addons/shaders/CopyShader.js';
import { HorizontalBlurShader } from '../../vendor/three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from '../../vendor/three/addons/shaders/VerticalBlurShader.js';
import { webmFile } from './webm.js';
import { buildPhone, PHONE, ScreenPass } from './phone.js';
import { buildLaptop, LAPTOP } from './laptop.js';

export const REVISION = THREE.REVISION;

// ---------------------------------------------------------------- quality tiers
export const TIERS = {
  low: { dpr: 1, seg: 96, shadow: 0, ao: false, bloom: false, dof: false, aa: 'none', msaa: 0, transmission: 0.5 },
  medium: { dpr: 1.5, seg: 160, shadow: 1024, ao: false, bloom: true, dof: false, aa: 'fxaa', msaa: 0, transmission: 0.75 },
  high: { dpr: 2, seg: 256, shadow: 2048, ao: true, bloom: true, dof: true, aa: 'smaa', msaa: 4, transmission: 1 },
  ultra: { dpr: 2.5, seg: 384, shadow: 4096, ao: true, bloom: true, dof: true, aa: 'smaa', msaa: 4, transmission: 1 },
};
export const TIER_ORDER = ['low', 'medium', 'high', 'ultra'];

// ---------------------------------------------------------------- procedural textures
function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); paint(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const texFactory = {
  flakes: () => canvasTex(256, 256, (g, w, h) => {
    const r = rng(7), img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const a = r() * Math.PI * 2, m = r() * 0.55; img.data[i * 4] = 128 + Math.cos(a) * m * 127; img.data[i * 4 + 1] = 128 + Math.sin(a) * m * 127; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, [10, 10]),
  brushed: () => canvasTex(8, 1024, (g, w, h) => {
    const r = rng(3);
    for (let y = 0; y < h; y++) { const v = 105 + (r() - 0.5) * 50; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, w, 1); }
  }, [1, 3]),
  weave: () => canvasTex(64, 64, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.sin((x / w) * Math.PI * 8), v = Math.sin((y / h) * Math.PI * 8);
      const over = ((Math.floor(x / 8) + Math.floor(y / 8)) & 1) ? u : v;
      const i = (y * w + x) * 4; img.data[i] = 128 + over * 40; img.data[i + 1] = 128 + (((Math.floor(x / 8) + Math.floor(y / 8)) & 1) ? v : u) * 40; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, [24, 24]),
};

// ---------------------------------------------------------------- materials
export const MATERIALS = ['glass', 'frosted', 'metal', 'brushed', 'gold', 'carpaint', 'pearl', 'obsidian', 'ceramic', 'rubber', 'fabric', 'iridescent', 'satin', 'clay'];
function makeMaterial(name, color, tex) {
  const c = (hex, def) => new THREE.Color(hex || def);
  switch (name) {
    case 'glass': return new THREE.MeshPhysicalMaterial({ color: c(color, '#ffffff'), metalness: 0, roughness: 0.03, transmission: 1, ior: 1.5, thickness: 0.35, attenuationColor: c(color, '#d9f2ee'), attenuationDistance: 1.6, specularIntensity: 1, clearcoat: 0.4, envMapIntensity: 1.25 });
    // v0.6 (D-030): frosted glass (rough transmission), pearl (white clearcoat over a faint iridescent
    // sheen, like a pearlescent paint) and obsidian (black glass-like gloss with a thin clearcoat).
    case 'frosted': return new THREE.MeshPhysicalMaterial({ color: c(color, '#f4f8f7'), metalness: 0, roughness: 0.42, transmission: 1, ior: 1.45, thickness: 0.5, attenuationColor: c(color, '#e2efec'), attenuationDistance: 2.2, specularIntensity: 0.8, envMapIntensity: 1.1 });
    case 'pearl': return new THREE.MeshPhysicalMaterial({ color: c(color, '#f3efe8'), metalness: 0.08, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.55, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color('#ffe9f2') });
    case 'obsidian': return new THREE.MeshPhysicalMaterial({ color: c(color, '#0b0c0e'), metalness: 0.2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.015, specularIntensity: 1, envMapIntensity: 1.3 });
    case 'metal': return new THREE.MeshPhysicalMaterial({ color: c(color, '#e3e5e8'), metalness: 1, roughness: 0.07, envMapIntensity: 1.1 });
    case 'brushed': return new THREE.MeshPhysicalMaterial({ color: c(color, '#c9ccd0'), metalness: 1, roughness: 1, roughnessMap: tex('brushed'), anisotropy: 0.85, bumpMap: tex('brushed'), bumpScale: 0.04 });
    case 'gold': return new THREE.MeshPhysicalMaterial({ color: c(color, '#f2c27a'), metalness: 1, roughness: 0.16, clearcoat: 0.25, clearcoatRoughness: 0.1 });
    case 'carpaint': return new THREE.MeshPhysicalMaterial({ color: c(color, '#a3141c'), metalness: 0.55, roughness: 0.42, normalMap: tex('flakes'), normalScale: new THREE.Vector2(0.18, 0.18), clearcoat: 1, clearcoatRoughness: 0.025 });
    case 'ceramic': return new THREE.MeshPhysicalMaterial({ color: c(color, '#f1eee7'), metalness: 0, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 0.6 });
    case 'rubber': return new THREE.MeshPhysicalMaterial({ color: c(color, '#1d1e20'), metalness: 0, roughness: 0.78, sheen: 0.25, sheenRoughness: 0.9, sheenColor: new THREE.Color('#555a60') });
    case 'fabric': return new THREE.MeshPhysicalMaterial({ color: c(color, '#3d4a63'), metalness: 0, roughness: 0.95, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color('#b9c6e6'), normalMap: tex('weave'), normalScale: new THREE.Vector2(0.45, 0.45) });
    case 'iridescent': return new THREE.MeshPhysicalMaterial({ color: c(color, '#9aa1a8'), metalness: 1, roughness: 0.14, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 220, iridescenceThicknessMaximum: 620 });
    case 'steel': return new THREE.MeshPhysicalMaterial({ color: c(color, '#8f9398'), metalness: 1, roughness: 0.32, anisotropy: 0.4 });
    case 'clay': return new THREE.MeshPhysicalMaterial({ color: c(color, '#c47a5a'), metalness: 0, roughness: 0.92 });
    case 'satin':
    default: return new THREE.MeshPhysicalMaterial({ color: c(color, '#3d5a4c'), metalness: 0.15, roughness: 0.48, sheen: 0.4, sheenRoughness: 0.4, sheenColor: new THREE.Color('#9fc4b0'), clearcoat: 0.3, clearcoatRoughness: 0.3 });
  }
}

// ---------------------------------------------------------------- geometry
function smoothProfile(ctrl, n) {
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  return curve.getSpacedPoints(n).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
}
function arc(cx, cy, rx, ry, a0, a1, n) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); o.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return o; }
function roundedRing(r0, r1, y0, y1, f) {
  // closed rounded-rectangle profile (a tube with soft edges), counter-clockwise
  return [...arc(r1 - f, y0 + f, f, f, -Math.PI / 2, 0, 6), ...arc(r1 - f, y1 - f, f, f, 0, Math.PI / 2, 6), ...arc(r0 + f, y1 - f, f, f, Math.PI / 2, Math.PI, 6), ...arc(r0 + f, y0 + f, f, f, Math.PI, Math.PI * 1.5, 6), [r1 - f, y0]];
}
function lathe(points, seg) { const g = new THREE.LatheGeometry(points.map((p) => (p.isVector2 ? p : new THREE.Vector2(p[0], p[1]))), seg); return g; }

export const SHAPES = ['cylinder', 'bottle', 'vase', 'capsule', 'torus', 'knot', 'sphere', 'phone'];
/** Returns { group, parts: [{mesh, role:'body'|'trim'|'liquid'}] } with the base at y = 0. */
function buildProduct(shape, seg) {
  const n = Math.max(64, Math.round(seg * 0.6));
  const parts = [];
  const add = (geo, role) => { const m = new THREE.Mesh(geo, null); m.castShadow = true; m.receiveShadow = true; parts.push({ mesh: m, role }); return m; };
  if (shape === 'cylinder') {
    const body = [...arc(0, 0.34, 0.5, 0.22, -Math.PI / 2, 0, 20), [0.5, 0.55], [0.5, 1.75], ...arc(0, 1.95, 0.5, 0.36, 0, Math.PI * 0.4, 24), [0.155, 2.38], [0.155, 2.44], [0.11, 2.46], [0, 2.46]];
    add(lathe(smoothProfile(body, n * 2), seg), 'body');
    add(lathe(roundedRing(0.4, 0.47, 0, 0.17, 0.022), seg), 'trim');
    add(lathe(roundedRing(0.27, 0.3, 2.3, 2.72, 0.014), seg), 'trim');
    add(lathe(roundedRing(0.25, 0.31, 2.66, 2.74, 0.02), seg), 'trim');
    const valve = add(new THREE.CylinderGeometry(0.07, 0.085, 0.26, 64, 1), 'brass'); valve.position.y = 2.57;
    const nut = add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 6, 1), 'brass'); nut.position.y = 2.47;
    const spout = add(new THREE.CylinderGeometry(0.032, 0.032, 0.15, 48, 1), 'brass'); spout.rotation.z = Math.PI / 2; spout.position.set(0.1, 2.6, 0);
    const wheel = add(new THREE.TorusGeometry(0.095, 0.018, 32, 96), 'rubber'); wheel.rotation.x = Math.PI / 2; wheel.position.y = 2.73;
    const stem = add(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 32, 1), 'brass'); stem.position.y = 2.71;
  } else if (shape === 'bottle') {
    const outer = [[0, 0], [0.4, 0], ...arc(0.4, 0.06, 0.06, 0.06, -Math.PI / 2, 0, 6), [0.46, 0.3], [0.46, 1.12], ...arc(0.15, 1.12, 0.31, 0.5, 0, Math.PI / 2, 20).slice(1), [0.15, 1.9], [0.17, 1.93], [0.17, 2.0]];
    const inner = [[0.13, 2.0], [0.13, 1.62], ...arc(0.13, 1.12, 0.29, 0.48, Math.PI / 2, 0, 20).slice(1), [0.42, 0.3], [0.42, 0.12], [0, 0.1]];
    add(lathe(smoothProfile([...outer, ...inner], n * 2), seg), 'glass');
    add(lathe(smoothProfile([[0, 0.11], [0.412, 0.11], [0.412, 1.08], [0.0, 1.08]], n), seg), 'liquid');
    add(lathe(smoothProfile([[0, 2.16], [0.17, 2.16], [0.195, 2.13], [0.195, 1.9], [0.165, 1.88]], n), seg), 'trim');
  } else if (shape === 'vase') {
    add(lathe(smoothProfile([[0, 0.02], [0.3, 0.0], [0.42, 0.18], [0.56, 0.62], [0.6, 0.95], [0.5, 1.35], [0.3, 1.7], [0.24, 1.95], [0.3, 2.15], [0.34, 2.22], [0.3, 2.24], [0.24, 2.05], [0.2, 1.9], [0.0, 1.88]], n * 2), seg), 'body');
  } else if (shape === 'capsule') {
    const m = add(new THREE.CapsuleGeometry(0.52, 1.0, Math.round(seg / 6), seg, 1), 'body'); m.position.y = 1.02;
  } else if (shape === 'torus') {
    const m = add(new THREE.TorusGeometry(0.66, 0.3, Math.round(seg / 2), seg), 'body'); m.position.y = 0.96;
  } else if (shape === 'knot') {
    const m = add(new THREE.TorusKnotGeometry(0.55, 0.19, seg * 2, Math.round(seg / 4)), 'body'); m.position.y = 1.0;
  } else {
    const m = add(new THREE.SphereGeometry(0.9, seg, Math.round(seg / 2)), 'body'); m.position.y = 0.9;
  }
  // Exploded-view offsets (world units, +y up, optional x) per part, in build order.
  const EXPLODE = {
    cylinder: [[0, 0.22], [0, 0], [0, 0.62], [0, 0.82], [0, 1.12], [0, 0.98], [0.32, 1.12], [0, 1.5], [0, 1.32]],
    bottle: [[0, 0], [0, 0.04], [0, 0.72]],
  }[shape] || [];
  parts.forEach((p, i) => { p.base = p.mesh.position.clone(); p.explode = EXPLODE[i] || [0, 0]; });
  const group = new THREE.Group();
  parts.forEach((p) => group.add(p.mesh));
  return { group, parts };
}

// infinity cove: a floor that curves up into a back wall
// Bloom blurs every pixel into its neighbours, so one NaN/Inf texel (e.g. a half-float overflow on an
// imported GLB's specular highlight) blacks out the whole frame. Clamp before bloom.
const SANITIZE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = clamp(c, 0.0, 16.0); }',
};

// Multiplicative vignette: never goes below (1 - strength), unlike three's VignetteShader whose
// mix() towards (1 - darkness) turns negative at wide-aspect corners and clips to a hard black disc.
const SOFT_VIGNETTE = {
  uniforms: { tDiffuse: { value: null }, strength: { value: 0.3 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; float v = smoothstep(0.25, 0.75, length(d) * 1.1); gl_FragColor = vec4(c.rgb * (1.0 - strength * v), c.a); }',
};

function makeCove(color) {
  const W = 160, R = 3.5, floorFront = 40, wall = 50, segU = 1, segV = 120;
  const len = floorFront + (Math.PI / 2) * R + wall;
  const g = new THREE.PlaneGeometry(W, len, segU, segV);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = (pos.getY(i) + len / 2); // 0..len from front edge to top
    let y, z;
    if (s < floorFront) { y = 0; z = floorFront - s - 4; }
    else if (s < floorFront + (Math.PI / 2) * R) { const a = (s - floorFront) / R; y = R - R * Math.cos(a); z = -4 - R * Math.sin(a); }
    else { y = R + (s - floorFront - (Math.PI / 2) * R); z = -4 - R; }
    pos.setXYZ(i, pos.getX(i), y, z);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- lighting presets (procedural environments)
export const LIGHTINGS = ['softbox', 'threepoint', 'rim', 'gallery', 'noir', 'sunset', 'room'];
const LIGHT = {
  softbox: { shell: ['#2c2d2f', '#060607'], env: 1.1, key: { pos: [-2.2, 8, 2.6], i: 3.2, color: '#ffffff' }, panels: [
    { p: [0, 7.5, 0.5], s: [5, 5], i: 3 }, { p: [-3.4, 1.4, 4.4], s: [2.2, 8], i: 5.5 }, { p: [-1.0, 1, 5.9], s: [0.3, 9], i: 22 }, { p: [4.6, 1.4, 1], s: [0.7, 8], i: 9 }, { p: [3.2, 2.8, -4.2], s: [0.8, 5.5], i: 9 }, { p: [0, 0.9, 7], s: [8, 1.2], i: 0.7 }] },
  threepoint: { shell: ['#2a2a2b', '#060607'], env: 1, key: { pos: [-3.5, 4, 3.5], i: 2.6, color: '#fff3e6' }, panels: [
    { p: [-4, 3, 4], s: [2.6, 4], i: 8, c: '#fff1e2' }, { p: [4.5, 1.5, 3.5], s: [3, 5], i: 1.4, c: '#dfe9ff' }, { p: [0.8, 1.5, -5.5], s: [0.8, 8], i: 12 }] },
  rim: { shell: ['#1c1d1f', '#030304'], env: 1, key: { pos: [0, 5, -4], i: 1.4, color: '#ffffff' }, panels: [
    { p: [-4.2, 1, -3.2], s: [0.5, 9], i: 18 }, { p: [4.2, 1, -3.2], s: [0.5, 9], i: 18 }, { p: [0, 7.5, 0], s: [3, 3], i: 0.8 }, { p: [0, 1.4, 6.5], s: [4, 1], i: 0.35 }] },
  sunset: { shell: ['#3a2418', '#26375e'], env: 1, key: { pos: [-6, 1.8, 2.2], i: 3.2, color: '#ffa25c' }, panels: [
    { p: [-7, 1.4, 2.4], s: [1.6, 1.6], i: 38, c: '#ff9a4a', round: true }, { p: [0, 0.7, -9], s: [22, 1.6], i: 1.6, c: '#ff7a3c' }, { p: [0, 9, 0], s: [9, 9], i: 0.9, c: '#7da2ff' }] },
  // v0.6 (D-030): gallery = a bright, even overhead ring with a large front fill (catalogue look);
  // noir = one hard strip, a cold back rim and a low warm kicker on a near-black shell (dramatic).
  gallery: { shell: ['#4b4c4e', '#17181a'], env: 1.15, key: { pos: [0.5, 9, 2], i: 2.6, color: '#ffffff' }, panels: [
    { p: [0, 8, 0], s: [6, 6], i: 4, round: true }, { p: [0, 2, 7], s: [9, 3.5], i: 2.2 }, { p: [-5.5, 2.2, 2], s: [1.4, 7], i: 6 }, { p: [5.5, 2.2, 2], s: [1.4, 7], i: 6 }, { p: [0, 2, -6.5], s: [7, 4], i: 1.2 }] },
  noir: { shell: ['#111214', '#020203'], env: 1, key: { pos: [-4.5, 3.2, 2.5], i: 3.6, color: '#fff6ec' }, panels: [
    { p: [-4.6, 1.6, 2.6], s: [0.35, 9], i: 30 }, { p: [3.8, 2.2, -4.4], s: [0.5, 6], i: 16, c: '#9cc4ff' }, { p: [2.5, -0.4, 4.5], s: [3, 0.5], i: 5, c: '#ffb070' }] },
  room: { room: true, env: 0.9, key: { pos: [2.5, 5, 3], i: 1.4, color: '#ffffff' } },
};
function envScene(def) {
  const s = new THREE.Scene();
  const shellGeo = new THREE.SphereGeometry(20, 64, 32);
  const lo = new THREE.Color(def.shell[0]), hi = new THREE.Color(def.shell[1]), pos = shellGeo.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) { const t = THREE.MathUtils.smoothstep(pos.getY(i) / 20, -0.15, 0.6); const c = lo.clone().lerp(hi, t); col.push(c.r, c.g, c.b); }
  shellGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.add(new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const p of def.panels) {
    const geo = p.round ? new THREE.CircleGeometry(p.s[0] / 2, 48) : new THREE.PlaneGeometry(p.s[0], p.s[1]);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(p.c || '#ffffff').multiplyScalar(p.i), side: THREE.DoubleSide }));
    m.position.set(...p.p); m.lookAt(0, 1, 0); s.add(m);
  }
  return s;
}
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) { for (const k of Object.keys(m)) { const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); }
  });
}

// ---------------------------------------------------------------- progressive accumulation pass
// Averages N renders while the view is still. Each sample jitters the camera by a
// sub-pixel offset (anti-aliasing) and moves the key light across a small disc
// (soft, area-light-like shadows). This is supersampling, not path tracing.
class AccumulatePass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene; this.camera = camera; this.needsSwap = false;
    this.active = false; this.count = 0; this.rt = null; this.onSample = null; this.afterSample = null;
    this.other = null; this.rt2 = null; // a second lighting mixed in (D-073): { w, on(), off() }
    this.blend = new THREE.ShaderMaterial({
      uniforms: { tPrev: { value: null }, tNew: { value: null }, w: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // first sample must not read tPrev (0 * NaN of a stale target is NaN); non-finite samples are dropped
      fragmentShader: 'uniform sampler2D tPrev; uniform sampler2D tNew; uniform float w; varying vec2 vUv; void main(){ vec4 n = texture2D(tNew, vUv); bool bad = any(isnan(n)) || any(isinf(n)); n = clamp(n, 0.0, 16.0); if (w >= 0.999) { gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : n; return; } vec4 p = texture2D(tPrev, vUv); gl_FragColor = bad ? p : mix(p, n, w); }',
      depthTest: false, depthWrite: false,
    });
    this.copy = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(null);
  }
  reset() { this.count = 0; }
  ensure(w, h, samples) {
    if (this.rt && this.rt.sample.width === w && this.rt.sample.height === h) return;
    this.freeTargets();
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = { sample: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }), a: new THREE.WebGLRenderTarget(w, h, o), b: new THREE.WebGLRenderTarget(w, h, o) };
    this.count = 0;
  }
  /** Draw the scene into `target`; with a second lighting, both are drawn and mixed in linear light. */
  draw(renderer, target, samples) {
    const o = this.other;
    if (!o) { renderer.setRenderTarget(target); renderer.clear(); renderer.render(this.scene, this.camera); return; }
    const { width: w, height: h } = target;
    if (!this.rt2 || this.rt2[0].width !== w || this.rt2[0].height !== h) {
      this.freeMix();
      this.rt2 = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }));
    }
    renderer.setRenderTarget(this.rt2[0]); renderer.clear(); renderer.render(this.scene, this.camera);
    o.on();
    renderer.setRenderTarget(this.rt2[1]); renderer.clear(); renderer.render(this.scene, this.camera);
    o.off();
    this.blend.uniforms.tPrev.value = this.rt2[0].texture; this.blend.uniforms.tNew.value = this.rt2[1].texture; this.blend.uniforms.w.value = o.w;
    this.quad.material = this.blend; renderer.setRenderTarget(target); this.quad.render(renderer);
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.active) { this.draw(renderer, readBuffer, readBuffer.samples); return; }
    this.ensure(readBuffer.width, readBuffer.height, readBuffer.samples);
    if (this.onSample) this.onSample(this.count, readBuffer.width, readBuffer.height);
    this.draw(renderer, this.rt.sample, readBuffer.samples);
    if (this.afterSample) this.afterSample();
    this.blend.uniforms.tPrev.value = this.rt.a.texture; this.blend.uniforms.tNew.value = this.rt.sample.texture; this.blend.uniforms.w.value = 1 / (this.count + 1);
    this.quad.material = this.blend; renderer.setRenderTarget(this.rt.b); this.quad.render(renderer);
    [this.rt.a, this.rt.b] = [this.rt.b, this.rt.a];
    this.count++;
    this.copy.uniforms.tDiffuse.value = this.rt.a.texture; this.quad.material = this.copy;
    renderer.setRenderTarget(readBuffer); this.quad.render(renderer);
  }
  freeTargets() { if (this.rt) { this.rt.sample.dispose(); this.rt.a.dispose(); this.rt.b.dispose(); this.rt = null; } }
  freeMix() { if (this.rt2) { this.rt2.forEach((t) => t.dispose()); this.rt2 = null; } }
  dispose() { this.freeTargets(); this.freeMix(); this.blend.dispose(); this.copy.dispose(); this.quad.dispose(); }
}

// ---------------------------------------------------------------- contact shadow (depth-from-below, blurred)
function createContactShadow(renderer, size = 4.2, res = 512, height = 1.1) {
  const rt = new THREE.WebGLRenderTarget(res, res), rtBlur = new THREE.WebGLRenderTarget(res, res);
  rt.texture.generateMipmaps = false; rtBlur.texture.generateMipmaps = false;
  const planeGeo = new THREE.PlaneGeometry(size, size).rotateX(Math.PI / 2);
  const plane = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, depthWrite: false, opacity: 0.9 }));
  plane.renderOrder = 1; plane.scale.y = -1; plane.position.y = 0.002;
  const blurPlane = new THREE.Mesh(planeGeo); blurPlane.visible = false;
  const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, height); cam.rotation.x = Math.PI / 2;
  const depth = new THREE.ShaderMaterial({
    uniforms: { uHeight: { value: height }, darkness: { value: 1.4 } },
    vertexShader: 'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uHeight; uniform float darkness; varying float vD; void main(){ float a = clamp(1.0 - vD / uHeight, 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * darkness); }',
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  const hBlur = new THREE.ShaderMaterial(HorizontalBlurShader); hBlur.depthTest = false;
  const vBlur = new THREE.ShaderMaterial(VerticalBlurShader); vBlur.depthTest = false;
  const group = new THREE.Group(); group.add(plane, blurPlane, cam);
  function blur(amount) {
    blurPlane.visible = true;
    blurPlane.material = hBlur; hBlur.uniforms.tDiffuse.value = rt.texture; hBlur.uniforms.h.value = amount / 256;
    renderer.setRenderTarget(rtBlur); renderer.render(blurPlane, cam);
    blurPlane.material = vBlur; vBlur.uniforms.tDiffuse.value = rtBlur.texture; vBlur.uniforms.v.value = amount / 256;
    renderer.setRenderTarget(rt); renderer.render(blurPlane, cam);
    blurPlane.visible = false;
  }
  return {
    group,
    render(scene, hide) {
      const bg = scene.background, env = scene.environment; scene.background = null;
      const hidden = hide.filter(Boolean); // a transparent stage has no cove to hide
      hidden.forEach((o) => { o.userData._v = o.visible; o.visible = false; }); plane.visible = false;
      scene.overrideMaterial = depth;
      const cc = renderer.getClearAlpha(); renderer.setClearAlpha(0);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
      scene.overrideMaterial = null; renderer.setClearAlpha(cc);
      blur(2.2); blur(0.9);
      renderer.setRenderTarget(null);
      hidden.forEach((o) => { o.visible = o.userData._v; }); plane.visible = true; scene.background = bg; scene.environment = env;
    },
    dispose() { rt.dispose(); rtBlur.dispose(); planeGeo.dispose(); plane.material.dispose(); depth.dispose(); hBlur.dispose(); vBlur.dispose(); },
  };
}

// ---------------------------------------------------------------- video export (D-033)
// VP9 levels: [max picture size, max luma samples per second, level]. The encoder is told the
// smallest level that fits the clip, so a strict encoder does not refuse a large canvas.
const VP9_LEVELS = [[36864, 829440, '10'], [73728, 2764800, '11'], [122880, 4608000, '20'], [245760, 9216000, '21'], [552960, 20736000, '30'], [983040, 36864000, '31'],
  [2228224, 83558400, '40'], [2228224, 160432128, '41'], [8912896, 311951360, '50'], [8912896, 588251136, '51'], [8912896, 1176502272, '52'], [35651584, 1176502272, '60'], [35651584, 2353004544, '61']];
const vp9Codec = (w, h, fps) => { const px = w * h, l = VP9_LEVELS.find(([size, rate]) => px <= size && px * fps <= rate); return `vp09.00.${l ? l[2] : '62'}.08`; };
/**
 * The first WebCodecs config (VP9, then VP8) this browser can encode, or null. 'realtime' picks the
 * encoder's fast settings: about 4× faster than 'quality' for VP9 at the same size (measured, D-033).
 */
async function videoEncoderConfig(width, height, fps, bitrate) {
  if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
  for (const codec of [vp9Codec(width, height, fps), 'vp8']) {
    const config = { codec, width, height, bitrate, framerate: fps, latencyMode: 'realtime' };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* try the next codec */ }
  }
  return null;
}
const nextTask = () => new Promise((r) => setTimeout(r, 0));

// ---------------------------------------------------------------- the stage
export const CAMERAS = ['threequarter', 'front', 'hero', 'high', 'close'];
const CAM = {
  threequarter: { dir: [0.58, 0.3, 0.76], scale: 1, ty: 0 },
  front: { dir: [0, 0.12, 1], scale: 1, ty: 0 },
  hero: { dir: [0.55, 0.04, 0.83], scale: 0.95, ty: 0.05 },
  high: { dir: [0.45, 0.72, 0.53], scale: 1.05, ty: -0.1 },
  close: { dir: [0.5, 0.25, 0.83], scale: 0.62, ty: 0.25 },
};
// The same presets for the phone (D-068), nearer its front so the screen stays readable.
const PHONE_CAM = {
  threequarter: { dir: [0.36, 0.1, 0.93], scale: 1, ty: 0 },
  front: { dir: [0, 0.04, 1], scale: 1, ty: 0 },
  hero: { dir: [0.5, 0.03, 0.87], scale: 1, ty: 0 },
  high: { dir: [0.3, 0.5, 0.81], scale: 1, ty: 0 },
  close: { dir: [0.36, 0.12, 0.92], scale: 0.6, ty: 0.3 },
};
// And for the laptop (D-074), a little higher, so its keyboard shows.
const LAPTOP_CAM = {
  threequarter: { dir: [0.42, 0.24, 0.88], scale: 1, ty: 0 },
  front: { dir: [0, 0.2, 0.98], scale: 1, ty: 0 },
  hero: { dir: [0.62, 0.12, 0.78], scale: 1, ty: 0 },
  high: { dir: [0.25, 0.6, 0.76], scale: 1, ty: 0 },
  close: { dir: [0.3, 0.2, 0.93], scale: 0.62, ty: 0.12 },
};
const isDevice = (shape) => shape === 'phone' || shape === 'laptop';

/**
 * Create a studio stage inside `container`.
 * @returns stage API (see bottom of function). Throws if WebGL 2 is unavailable.
 */
export function createStage(container, opts) {
  opts = opts || {};
  const canvas = document.createElement('canvas');
  canvas.className = 'fe-studio3d__view';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: !!opts.alpha, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (opts.alpha) renderer.setClearColor(0x000000, 0);
  container.append(canvas);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.075; controls.enablePan = false; controls.maxPolarAngle = Math.PI * 0.495; controls.rotateSpeed = 0.7; controls.zoomSpeed = 0.8;
  controls.enableZoom = opts.enableZoom !== false;
  const key = new THREE.DirectionalLight('#ffffff', 2); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4.4, bottom: -2.2, near: 0.5, far: 60 });
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02; key.shadow.radius = 14; key.shadow.blurSamples = 20; if ('intensity' in key.shadow) key.shadow.intensity = 0.72;
  scene.add(key, key.target); key.target.position.set(0, 0.9, 0);
  const keyBase = new THREE.Vector3();
  const product = new THREE.Group(); scene.add(product);
  const contact = createContactShadow(renderer); scene.add(contact.group);
  let cove = null, envTex = null, envTarget = null, parts = [], model = null, tier = 'high', composer = null, accum = null, passes = {}, bokeh = null, gtao = null;
  const texCache = new Map();
  const tex = (k) => { if (!texCache.has(k)) texCache.set(k, texFactory[k]()); return texCache.get(k); };
  const state = { shape: null, material: null, color: '', lighting: null, cameraName: 'threequarter', turntable: 0, contactDirty: true, finalOn: false, samples: 64, dofOn: false, aoOn: true, bloomOn: true, vignetteOn: true, contactOn: true, exposure: 1, tone: 'agx', w: 1, h: 1, dpr: 1, maxDpr: 2, tween: null, fit: 2.6, rot: 0, zoom: (typeof opts.zoom === 'number' && opts.zoom > 0) ? opts.zoom : 1, sceneRev: 0 };
  // A converged final render must not keep showing the previous picture after the scene changes.
  function invalidateScene() {
    state.sceneRev += 1;
    state.dirty = true;
    if (accum) accum.reset();
  }
  const owned = new Set(); // materials created here (disposed on change)
  let screen = null; // the phone's or the laptop's screen (phone.js)
  let lid = null; // the laptop's setLid

  function setBackground(hex) {
    if (opts.alpha) return; // no background and no cove; the environment still lights the scene
    const c = new THREE.Color(hex);
    scene.background = c;
    if (cove) { cove.material.color.copy(c); } else { cove = makeCove(c); scene.add(cove); }
  }
  function applyMaterials() {
    owned.forEach((m) => m.dispose()); owned.clear();
    const body = makeMaterial(state.material, state.color, tex); owned.add(body);
    const trimName = 'steel';
    let trim = null, brass = null, liquid = null, rubber = null, frame = null, shell = null, pad = null;
    for (const p of parts) {
      if (p.own) continue; // the phone's glass and lenses keep their own materials
      if (p.role === 'frame') {
        if (!frame) { frame = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(state.color || '#b9bcc0'), metalness: 1, roughness: 0.26, envMapIntensity: 1.25 }); owned.add(frame); }
        p.mesh.material = frame;
      } else if (p.role === 'shell') {
        if (!shell) { shell = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(state.color || '#c3c6ca'), metalness: 0.85, roughness: 0.36, envMapIntensity: 1.3 }); owned.add(shell); }
        p.mesh.material = shell;
      } else if (p.role === 'pad') {
        if (!pad) { pad = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(state.color || '#c3c6ca').multiplyScalar(0.86), metalness: 0.7, roughness: 0.24, envMapIntensity: 1.2 }); owned.add(pad); }
        p.mesh.material = pad;
      } else if (p.role === 'body') p.mesh.material = body;
      else if (p.role === 'glass') p.mesh.material = body;
      else if (p.role === 'liquid') {
        if (!liquid) { liquid = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: 0.05, ior: 1.34, thickness: 0.8, attenuationColor: new THREE.Color('#f2a43a'), attenuationDistance: 2.4 }); owned.add(liquid); }
        p.mesh.material = liquid; p.mesh.visible = state.material === 'glass';
      } else if (p.role === 'rubber') { if (!rubber) { rubber = makeMaterial('rubber', '', tex); owned.add(rubber); } p.mesh.material = rubber; }
      else if (p.role === 'brass') { if (!brass) { brass = makeMaterial('gold', '#d6a85a', tex); brass.roughness = 0.24; owned.add(brass); } p.mesh.material = brass; }
      else { if (!trim) { trim = makeMaterial(trimName, '', tex); owned.add(trim); } p.mesh.material = trim; }
    }
    if (model && (opts.applyMaterialToModel || state.dress)) model.traverse((o) => {
      if (!o.isMesh) return;
      if (state.dress && body.anisotropy > 0 && !o.geometry.attributes.uv && !o.geometry.attributes.tangent) body.anisotropy = 0;
      o.material = body;
    });
    state.contactDirty = true;
  }
  function frameObject() {
    if (state.shape === 'laptop') {
      // The nearest distance from which every corner of the open laptop, turned `laptopTurn` radians either way,
      // is inside `phoneFill` of the view, with the laptop centred in it.
      const c = LAPTOP_CAM[state.cameraName] || LAPTOP_CAM.threequarter;
      const dir = new THREE.Vector3(...c.dir).normalize(); if (opts.mirror) dir.x = -dir.x;
      const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right);
      const fill = opts.phoneFill || 0.8, tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * fill, tanH = tanV * camera.aspect;
      const turn = opts.laptopTurn ?? 0.2, Y = new THREE.Vector3(0, 1, 0), pts = [];
      for (const yaw of [-turn, 0, turn]) for (const sx of [-1, 1]) for (const [y, z] of [[0, 1], [0.1, 1], [0, -0.5], [1, -1]]) {
        pts.push(new THREE.Vector3((sx * LAPTOP.w) / 2, y * LAPTOP.h, LAPTOP.cz + (z * LAPTOP.d) / 2).applyAxisAngle(Y, yaw));
      }
      state.center = new THREE.Vector3(0, LAPTOP.cy, LAPTOP.cz);
      let fit = 0; const v = new THREE.Vector3();
      for (let pass = 0; pass < 4; pass++) {
        fit = 0;
        for (const q of pts) { v.subVectors(q, state.center); fit = Math.max(fit, v.dot(dir) + Math.max(Math.abs(v.dot(right)) / tanH, Math.abs(v.dot(up)) / tanV)); }
        if (pass === 3) break;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of pts) {
          v.subVectors(q, state.center); const d = fit - v.dot(dir), x = v.dot(right) / d, y = v.dot(up) / d;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        state.center.addScaledVector(right, ((x0 + x1) / 2) * fit).addScaledVector(up, ((y0 + y1) / 2) * fit);
      }
      state.fit = fit;
      controls.minDistance = state.fit * 0.35; controls.maxDistance = state.fit * 2.6;
      return;
    }
    if (state.shape === 'phone') {
      // A phone is tall and flat: seen from the front it fills `phoneFill` of the view's height or width, where
      // fitting a sphere around it would leave it small.
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * camera.aspect, fill = opts.phoneFill || 0.8;
      state.fit = Math.max(PHONE.h / 2 / tanV, PHONE.w / 2 / tanH) / fill + PHONE.d / 2;
      state.center = new THREE.Vector3(0, PHONE.h / 2, 0);
      controls.minDistance = state.fit * 0.35; controls.maxDistance = state.fit * 2.6;
      return;
    }
    const box = new THREE.Box3().setFromObject(product);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    state.fit = (sphere.radius / Math.sin(Math.min(vfov, hfov) / 2)) * 1.16;
    state.center = sphere.center.clone();
    controls.minDistance = state.fit * 0.35; controls.maxDistance = state.fit * 2.6;
  }
  function cameraTarget(name) {
    const set = state.shape === 'phone' ? PHONE_CAM : state.shape === 'laptop' ? LAPTOP_CAM : CAM, c = set[name] || set.threequarter;
    const target = state.center.clone(); target.y += c.ty * (state.fit / 2.6);
    const dir = new THREE.Vector3(...c.dir).normalize();
    if (opts.mirror) dir.x = -dir.x;
    const span = state.fit * c.scale / state.zoom;
    const dist = THREE.MathUtils.clamp(span, controls.minDistance, controls.maxDistance);
    return { pos: target.clone().add(dir.multiplyScalar(dist)), target };
  }
  function setCamera(name, animate) {
    state.cameraName = name;
    if (state.shape === 'laptop') frameObject();
    const to = cameraTarget(name);
    if (!animate) { camera.position.copy(to.pos); controls.target.copy(to.target); controls.update(); state.tween = null; return; }
    state.tween = { t0: performance.now(), dur: 900, fromP: camera.position.clone(), fromT: controls.target.clone(), to };
  }
  /** Exploded view, 0 = assembled … 1 = fully apart. Only shapes with several parts move. */
  function setExplode(t) {
    t = Math.max(0, Math.min(1.5, Number(t) || 0));
    if (t === state.explode) return;
    state.explode = t;
    for (const p of parts) { if (!p.base) continue; p.mesh.position.set(p.base.x + p.explode[0] * t, p.base.y + p.explode[1] * t, p.base.z); }
    state.contactDirty = true; invalidateScene();
  }
  /**
   * Place the camera by spherical coordinates around the product (no tween, for scrubbing).
   * az: radians around Y (0 = front), el: elevation radians, dist: multiple of the framing
   * distance, ty: target height offset (fraction of the framing size).
   */
  function setOrbit({ az = 0.6, el = 0.25, dist = 1, ty = 0, sx = 0, sy = 0 } = {}) {
    if (!state.center) return;
    const target = state.center.clone(); target.y += ty * (state.fit / 2.6) * 2;
    const r = state.fit * dist / state.zoom;
    camera.position.set(target.x + Math.sin(az) * Math.cos(el) * r, target.y + Math.sin(el) * r, target.z + Math.cos(az) * Math.cos(el) * r);
    // sx / sy: slide the product across the frame (fractions of the half-frame; +sx = right, +sy = up)
    // by panning camera and target together, so copy can sit beside or under it.
    if (sx || sy) {
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * r, halfW = halfH * camera.aspect;
      const fwd = target.clone().sub(camera.position).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
      const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      const delta = right.multiplyScalar(-sx * halfW).addScaledVector(up, -sy * halfH);
      camera.position.add(delta); target.add(delta);
    }
    controls.target.copy(target); state.tween = null; controls.update();
    state.dirty = true;
  }
  function clearParts() {
    parts.forEach((p) => { p.mesh.geometry.dispose(); product.remove(p.mesh); });
    parts = [];
    if (screen) { screen.dispose(); screen = null; }
    lid = null;
  }
  function setShape(shape) {
    state.shape = shape;
    clearParts(); undress();
    if (model) { disposeTree(model); product.remove(model); model = null; }
    const had = !!passes.screen;
    const built = isDevice(shape) ? (shape === 'laptop' ? buildLaptop : buildPhone)(Math.min(8, renderer.capabilities.getMaxAnisotropy())) : buildProduct(shape, TIERS[tier].seg);
    parts = built.parts; parts.forEach((p) => product.add(p.mesh));
    screen = built.screen || null; lid = built.setLid || null;
    if (screen) screen.light((LIGHT[state.lighting] || LIGHT.softbox).key.color);
    if (composer && (had || screen)) buildComposer();
    applyMaterials(); frameObject(); // frame the assembled product so exploding never re-zooms
    const ex = state.explode || 0; state.explode = -1; setExplode(ex);
    state.contactDirty = true; invalidateScene();
  }
  // A picture loads once while it is among the last few asked for, concurrent requests included.
  const screenImages = new Map();
  let screenRequest = 0;
  function loadPicture(url) {
    let ready = screenImages.get(url);
    if (ready) { screenImages.delete(url); screenImages.set(url, ready); return ready; }
    ready = new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => { screenImages.delete(url); fail(new Error(`The screen's image did not load: ${url}`)); };
      img.src = url;
    });
    screenImages.set(url, ready);
    if (screenImages.size > 6) screenImages.delete(screenImages.keys().next().value);
    return ready;
  }
  /** Show `url` on the phone's screen. `from` and `fade` (0..1) keep that much of an earlier picture mixed in. */
  function setScreenImage(url, { from = '', fade = 0 } = {}) {
    const target = screen;
    if (!target) return Promise.resolve(false);
    const request = ++screenRequest;
    return Promise.all([loadPicture(url), from && fade > 0 ? loadPicture(from) : null]).then(([img, earlier]) => {
      if (request !== screenRequest || target !== screen) return false;
      target.show(img, earlier, fade);
      state.dirty = true;
      return true;
    });
  }
  function setScreenFade(amount) { if (screen) { screen.fade(amount); state.dirty = true; } }
  /** The phone's yaw (radians) — set outright, for a tool that drives it frame by frame. */
  function setDeviceAngle(yaw) {
    product.rotation.y = Number(yaw) || 0;
    state.contactDirty = true; invalidateScene();
  }
  /** How far the laptop's lid is open, 0..1. */
  function setLid(open) { if (lid) { lid(Number(open) || 0); state.contactDirty = true; invalidateScene(); } }
  const ownLooks = new Map(); // a model's own materials, kept while another is put on it (D-070)
  let modelParts = [], tints = []; // the model's materials, largest surface first; copies made to recolour them (D-076)
  function undress() { ownLooks.forEach((m, o) => { o.material = m; }); ownLooks.clear(); state.dress = false; tints.forEach((m) => m.dispose()); tints = []; }
  /** Give a loaded model the chosen material (on), or its own materials back. */
  function dressModel(on) {
    if (!model) return;
    if (on && !state.dress) { model.traverse((o) => { if (o.isMesh) ownLooks.set(o, o.material); }); state.dress = true; applyMaterials(); }
    else if (!on && state.dress) undress();
    invalidateScene();
  }
  /** The materials of a loaded model, the one covering most of it first: [{name, share}]. */
  function findParts() {
    const area = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.geometry.attributes.position) return;
      const P = o.geometry.attributes.position, I = o.geometry.index, n = Math.floor((I ? I.count : P.count) / 3), step = Math.max(1, Math.floor(n / 4000));
      let s = 0;
      for (let t = 0; t < n; t += step) {
        const at = (k) => (I ? I.getX(t * 3 + k) : t * 3 + k);
        a.fromBufferAttribute(P, at(0)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, at(1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, at(2)).applyMatrix4(o.matrixWorld);
        s += b.sub(a).cross(c.sub(a)).length() * step;
      }
      const e = area.get(o.material) || { mat: o.material, s: 0, name: o.material.name || o.name || '' };
      e.s += s; area.set(o.material, e);
    });
    modelParts = [...area.values()].sort((x, y) => y.s - x.s);
    const total = modelParts.reduce((s, e) => s + e.s, 0) || 1;
    return modelParts.map((e) => ({ name: String(e.name), share: e.s / total }));
  }
  /**
   * Give one part of a loaded model (an index into its parts; -1 for all of it) a finish (D-076): a preset
   * `material` replaces the part's own, a `color` alone recolours it, and neither brings its own back.
   */
  function finishModel({ part = -1, material = '', color = '' } = {}) {
    if (!model) return;
    undress();
    const only = part >= 0 && modelParts[part] ? modelParts[part].mat : null;
    if (material || color) {
      let body = null; const copies = new Map();
      if (material) { body = makeMaterial(material, color, tex); tints.push(body); }
      model.traverse((o) => {
        if (!o.isMesh || Array.isArray(o.material) || (only && o.material !== only)) return;
        const own = o.material; ownLooks.set(o, own);
        if (body) {
          if (body.anisotropy > 0 && !o.geometry.attributes.uv && !o.geometry.attributes.tangent) body.anisotropy = 0;
          body.side = own.side; o.material = body;
        } else if (own.color) {
          if (!copies.has(own)) { const m = own.clone(); m.color.set(color); copies.set(own, m); tints.push(m); }
          o.material = copies.get(own);
        }
      });
    }
    invalidateScene();
  }
  function setModel(gltfScene, name) {
    undress();
    clearParts();
    if (model) { disposeTree(model); product.remove(model); }
    model = gltfScene; state.shape = 'model'; state.modelName = name;
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
    const s = 2.1 / Math.max(size.y, size.x * 0.9, size.z * 0.9, 1e-6);
    model.scale.setScalar(s);
    const b2 = new THREE.Box3().setFromObject(model), c = b2.getCenter(new THREE.Vector3());
    model.position.x -= c.x; model.position.z -= c.z; model.position.y -= b2.min.y;
    let tris = 0;
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material && o.material.anisotropy > 0 && !o.geometry.attributes.uv && !o.geometry.attributes.tangent) o.material.anisotropy = 0; /* anisotropy without UVs/tangents has no valid tangent frame: NaN highlights */ tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    product.add(model);
    const found = findParts();
    if (opts.applyMaterialToModel) applyMaterials();
    frameObject(); state.contactDirty = true; invalidateScene();
    return { triangles: Math.round(tris), parts: found };
  }
  async function loadModel(buffer, name) {
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
    return setModel(gltf.scene, name);
  }
  function disposeEnv() {
    scene.environment = null;
    // fromScene() returns a WebGLCubeRenderTarget. Disposing only its texture leaves the
    // framebuffer and attachments allocated (Three ignores dispose on a render-target texture).
    if (envTarget) envTarget.dispose();
    envTarget = null;
    envTex = null;
  }
  // With opts.cacheEnv the PMREM target per preset is kept until dispose(), so switching
  // presets back and forth (scroll stories) does not rebuild the environment each time.
  const envCache = new Map();
  function setLighting(name) {
    state.lighting = name;
    const def = LIGHT[name] || LIGHT.softbox;
    const cached = opts.cacheEnv ? envCache.get(name) : null;
    if (cached) { scene.environment = null; envTarget = cached; }
    else {
      if (!opts.cacheEnv) disposeEnv(); else scene.environment = null;
      if (def.room) { const r = new RoomEnvironment(); envTarget = pmrem.fromScene(r, 0.03); disposeTree(r); }
      else { const s = envScene(def); envTarget = pmrem.fromScene(s, 0.025); disposeTree(s); }
      if (opts.cacheEnv) envCache.set(name, envTarget);
    }
    envTex = envTarget.texture;
    scene.environment = envTex; scene.environmentIntensity = def.env;
    if (screen) screen.light(def.key.color);
    keyBase.set(...def.key.pos); key.position.copy(keyBase); key.intensity = def.key.i; key.color.set(def.key.color);
    state.contactDirty = true;
    invalidateScene();
  }
  /**
   * Light the scene `x` (0..1) of the way from preset `a` to preset `b`, at `gain` times their strength (D-073).
   * Needs opts.cacheEnv. Between two presets each sample is drawn twice and mixed.
   */
  function mixLighting(a, b, x = 0, gain = 1) {
    if (!b || b === a || x <= 0.002) x = 0;
    else if (x >= 0.998) { a = b; x = 0; }
    const use = (name) => {
      const def = LIGHT[name] || LIGHT.softbox;
      scene.environment = envCache.get(name).texture; scene.environmentIntensity = def.env * gain;
      key.position.copy(keyBase).sub(baseA).add(tmpKey.set(...def.key.pos));
      key.intensity = def.key.i * gain; key.color.set(def.key.color);
    };
    if (x && !envCache.has(b)) setLighting(b);
    if (state.lighting !== a || !envCache.has(a)) setLighting(a);
    const def = LIGHT[a] || LIGHT.softbox;
    scene.environment = envCache.get(a).texture; scene.environmentIntensity = def.env * gain;
    key.intensity = def.key.i * gain; key.color.set(def.key.color); key.position.copy(keyBase);
    baseA.copy(keyBase);
    // The second key light keeps the jitter the first was given for this sample.
    lightMix = x ? { w: x, on: () => { held.copy(key.position); use(b); }, off: () => { use(a); key.position.copy(held); } } : null;
    if (accum) accum.other = lightMix;
    state.dirty = true;
  }
  const baseA = new THREE.Vector3(), tmpKey = new THREE.Vector3(), held = new THREE.Vector3();
  let lightMix = null;
  function buildComposer() {
    if (composer) { composer.passes.forEach((p) => p.dispose && p.dispose()); composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); }
    const T = TIERS[tier];
    // The phone's thin metal edges get multisampling from the medium tier up: FXAA would blur its screen's text.
    const msaa = screen && T.aa === 'fxaa' ? 4 : T.msaa;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, state.w * state.dpr), Math.max(1, state.h * state.dpr), { type: THREE.HalfFloatType, samples: msaa });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(state.dpr); composer.setSize(state.w, state.h);
    accum = new AccumulatePass(scene, camera); accum.active = state.finalOn;
    accum.onSample = jitterSample; accum.afterSample = unjitter; accum.other = lightMix;
    composer.addPass(accum);
    passes = { accum };
    gtao = null; bokeh = null;
    if (T.ao && state.aoOn) { gtao = new GTAOPass(scene, camera, state.w, state.h); gtao.updateGtaoMaterial({ radius: 0.28, distanceExponent: 1.6, thickness: 1.2, scale: 1, samples: 16 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 }); gtao.blendIntensity = 0.8; composer.addPass(gtao); passes.ao = gtao; }
    if (T.dof && state.dofOn) {
      bokeh = new BokehPass(scene, camera, { focus: state.fit, aperture: 0.0018, maxblur: 0.006 });
      // The stock Bokeh shader overwrites the averaged alpha with 1.
      if (opts.alpha) bokeh.materialBokeh.fragmentShader = bokeh.materialBokeh.fragmentShader.replace('gl_FragColor.a = 1.0;', '');
      composer.addPass(bokeh); passes.dof = bokeh;
    }
    if (T.bloom && state.bloomOn) {
      composer.addPass(passes.sanitize = new ShaderPass(SANITIZE));
      const b = new UnrealBloomPass(new THREE.Vector2(state.w, state.h), 0.07, 0.25, 1.2);
      if (opts.alpha) Object.assign(b.blendMaterial, {
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      });
      composer.addPass(b); passes.bloom = b;
    }
    composer.addPass(passes.output = new OutputPass());
    if (screen) composer.addPass(passes.screen = new ScreenPass(screen, camera));
    if (state.vignetteOn) { const v = new ShaderPass(SOFT_VIGNETTE); v.uniforms.strength.value = 0.32; composer.addPass(v); passes.vignette = v; }
    if (T.aa === 'smaa') composer.addPass(passes.aa = new SMAAPass());
    else if (T.aa === 'fxaa' && !screen) composer.addPass(passes.aa = new FXAAPass());
    renderer.transmissionResolutionScale = T.transmission;
  }
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  function jitterSample(n, w, h) {
    if (n === 0) return;
    camera.setViewOffset(w, h, halton(n, 2) - 0.5, halton(n, 3) - 0.5, w, h);
    const a = halton(n, 5) * Math.PI * 2, r = Math.sqrt(halton(n, 7)) * 0.9;
    const side = new THREE.Vector3(-keyBase.z, 0, keyBase.x).normalize(), up = new THREE.Vector3(0, 1, 0);
    key.position.copy(keyBase).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
  }
  function unjitter() { camera.clearViewOffset(); key.position.copy(keyBase); }
  function setTier(name) {
    tier = name;
    const T = TIERS[tier];
    // A phone over a transparent ground has no floor to cast on.
    const shadows = T.shadow > 0 && !(opts.alpha && opts.phone);
    renderer.shadowMap.enabled = shadows;
    key.castShadow = shadows;
    if (T.shadow) { key.shadow.mapSize.set(T.shadow, T.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } }
    resize(state.w, state.h, true);
    if (state.shape && state.shape !== 'model' && !isDevice(state.shape)) setShape(state.shape);
  }
  // Keep the orbit direction and the user's zoom (distance / fit) when the aspect ratio changes the fit.
  function refitCamera(ratio) {
    const place = (pos, target) => {
      const offset = pos.clone().sub(target);
      const len = offset.length();
      const dist = THREE.MathUtils.clamp((len || state.fit) * ratio, controls.minDistance, controls.maxDistance);
      if (len < 1e-8) offset.set(0, 0.2, 1);
      offset.setLength(dist);
      pos.copy(target).add(offset);
    };
    place(camera.position, controls.target);
    if (state.tween) {
      place(state.tween.fromP, state.tween.fromT);
      place(state.tween.to.pos, state.tween.to.target);
    }
    controls.update();
  }
  function resize(w, h, force) {
    // A recording keeps one frame size from start to end; the last size asked for is applied after it.
    if (state.recording) { state.pendingSize = [w, h, force || (state.pendingSize && state.pendingSize[2])]; return false; }
    const dpr = Math.min(window.devicePixelRatio || 1, state.maxDpr, TIERS[tier].dpr);
    if (!force && w === state.w && h === state.h && dpr === state.dpr) return false;
    const prevFit = state.center ? state.fit : 0;
    state.w = Math.max(1, w); state.h = Math.max(1, h); state.dpr = dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(state.w, state.h, false);
    camera.aspect = state.w / state.h; camera.updateProjectionMatrix();
    buildComposer();
    if (state.center) frameObject();
    if (prevFit > 0) {
      const ratio = state.fit / prevFit;
      if (Math.abs(ratio - 1) > 1e-3) refitCamera(ratio);
    }
    return true;
  }
  function setTone(name, exposure) {
    state.tone = name; state.exposure = exposure;
    renderer.toneMapping = name === 'aces' ? THREE.ACESFilmicToneMapping : name === 'neutral' ? THREE.NeutralToneMapping : THREE.AgXToneMapping;
    renderer.toneMappingExposure = exposure;
  }
  function stepTween(now) {
    const tw = state.tween; if (!tw) return false;
    const x = Math.min(1, (now - tw.t0) / tw.dur), e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    camera.position.lerpVectors(tw.fromP, tw.to.pos, e); controls.target.lerpVectors(tw.fromT, tw.to.target, e);
    if (x >= 1) state.tween = null;
    return true;
  }
  let lastFrameMs = 0;
  /** Render one frame. Returns true while something is still moving / converging. */
  // OrbitControls damping is per frame, so at 2–5 fps (software GL, weak phones) an orbit glided
  // for tens of seconds. Scale the factor by real frame time so it settles in the same wall time
  // as at 60 fps. A gap over 250 ms means the loop was idle, so that frame counts as one 60 fps frame.
  const DAMP = 0.075; let lastNow = 0;
  function frame(dt) {
    const now = performance.now();
    const real = lastNow && now - lastNow <= 250 ? now - lastNow : 1000 / 60; lastNow = now;
    controls.dampingFactor = Math.min(0.9, 1 - Math.pow(1 - DAMP, Math.max(1, real / (1000 / 60))));
    let moved = stepTween(now);
    if (controls.update(dt / 1000)) moved = true;
    if (state.turntable) { product.rotation.y += state.turntable * dt; state.contactDirty = true; moved = true; }
    if (moved || state.dirty) accum.reset();
    state.dirty = false;
    const converged = state.finalOn && accum.count >= state.samples;
    if (converged && !moved) return false;
    if (state.contactOn && state.contactDirty) { contact.render(scene, [cove, key]); state.contactDirty = false; }
    contact.group.visible = state.contactOn;
    if (bokeh) { bokeh.uniforms.focus.value = camera.position.distanceTo(controls.target); }
    const t0 = performance.now();
    composer.render(dt / 1000);
    lastFrameMs = performance.now() - t0;
    return moved || (state.finalOn && accum.count < state.samples);
  }
  /** Draw the current state once — no controls, no tween, no turntable, no clock. Deterministic for capture. */
  function renderOnce() {
    if (state.contactOn && state.contactDirty) { contact.render(scene, [cove, key]); state.contactDirty = false; }
    contact.group.visible = state.contactOn;
    if (bokeh) { bokeh.uniforms.focus.value = camera.position.distanceTo(controls.target); }
    composer.render(0);
    return true;
  }
  // yieldBetween: give the main thread back between accumulation samples (only safe on a stage
  // without its own render loop, e.g. story3d's offscreen still renderer) so a slow GPU does not
  // block input for the whole still.
  async function snapshot({ scale = 2, samples = 0, yieldBetween = false } = {}) {
    const prev = state.dpr, maxDim = renderer.capabilities.maxTextureSize || 4096;
    const target = Math.max(0.5, Math.min(prev * scale, 4096 / state.w, 4096 / state.h, maxDim / Math.max(state.w, state.h)));
    renderer.setPixelRatio(target); renderer.setSize(state.w, state.h, false); state.dpr = target; buildComposer();
    const n = Math.max(1, samples || (state.finalOn ? Math.min(state.samples, 32) : 1));
    accum.active = n > 1 || state.finalOn; accum.reset();
    if (state.contactOn) contact.render(scene, [cove, key]);
    for (let i = 0; i < n; i++) {
      if (yieldBetween && i > 0) await new Promise((r) => setTimeout(r, 0));
      composer.render(0);
    }
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    state.dpr = prev; resize(state.w, state.h, true); accum.active = state.finalOn; state.dirty = true;
    return blob;
  }
  /**
   * One picture of the current state at the canvas's own size, for a film made frame by frame (D-070). Unlike
   * snapshot() it keeps the render targets, so the next picture costs only its drawing.
   */
  function capture({ samples = 1, type = 'image/webp', quality = 0.8 } = {}) {
    const n = Math.max(1, samples);
    accum.active = n > 1; accum.reset();
    if (state.contactOn && state.contactDirty) { contact.render(scene, [cove, key]); state.contactDirty = false; }
    contact.group.visible = state.contactOn;
    for (let i = 0; i < n; i++) composer.render(0);
    accum.active = state.finalOn; accum.reset();
    return new Promise((res) => canvas.toBlob(res, type, quality));
  }
  /**
   * Record one 360° turn of the current view as a video (D-031, D-033). Resolves
   * { blob, mime, method, frames, seconds, fps, width, height }; rejects with 'video-unsupported',
   * 'video-empty', 'video-busy' or 'aborted'. Orbit input, the turntable and final-render
   * accumulation are paused while it runs and restored afterwards.
   */
  async function recordTurntable({ seconds = 6, fps = 30, bitrate = 8e6, maxSize = 2560, onProgress, signal } = {}) {
    if (state.recording) throw new Error('video-busy');
    const rot0 = product.rotation.y, turn0 = state.turntable, accum0 = accum.active, dpr0 = state.dpr, input0 = controls.enabled;
    state.turntable = 0; accum.active = false; controls.enabled = false; state.recording = true;
    // A very large canvas (ultra tier on a wide screen) is recorded at a lower pixel ratio.
    const dpr = Math.min(dpr0, maxSize / Math.max(state.w, state.h));
    if (dpr < dpr0) { renderer.setPixelRatio(dpr); renderer.setSize(state.w, state.h, false); state.dpr = dpr; buildComposer(); accum.active = false; }
    const renderAt = (x) => {
      product.rotation.y = rot0 + x * Math.PI * 2; state.contactDirty = true;
      controls.update(0);
      if (state.contactOn) { contact.render(scene, [cove, key]); state.contactDirty = false; }
      composer.render(0);
    };
    try {
      // Video codecs want even dimensions, so an odd last row or column of the canvas is left out.
      const config = await videoEncoderConfig(canvas.width & ~1, canvas.height & ~1, fps, bitrate);
      return config ? await encodeFrames(config, renderAt, { seconds, fps, signal, onProgress }) : await recordRealtime(renderAt, { seconds, fps, bitrate, signal, onProgress });
    } finally {
      product.rotation.y = rot0; state.turntable = turn0; accum.active = accum0; controls.enabled = input0;
      state.recording = false; state.contactDirty = true; state.dirty = true;
      const pending = state.pendingSize; state.pendingSize = null;
      if (state.dpr !== dpr0 || pending) { state.dpr = dpr0; resize(pending ? pending[0] : state.w, pending ? pending[1] : state.h, true); }
    }
  }
  // WebCodecs path: each frame is rendered at its exact angle and timestamp, and the encoder is flushed
  // before the file is written, so the clip is complete and smooth however slow the GPU is (a slow GPU
  // only takes longer). Frame i shows i/n of a turn, so the clip loops without a repeated frame.
  async function encodeFrames(config, renderAt, { seconds, fps, signal, onProgress }) {
    const n = Math.max(2, Math.round(seconds * fps)), keyEvery = Math.max(1, Math.round(fps * 2));
    const frames = []; let failure = null;
    const encoder = new VideoEncoder({
      output: (chunk) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); frames.push({ data, timestamp: chunk.timestamp, key: chunk.type === 'key' }); },
      error: (e) => { failure = failure || e; },
    });
    try {
      encoder.configure(config);
      const visibleRect = { x: 0, y: 0, width: config.width, height: config.height };
      for (let i = 0; i < n; i++) {
        if (signal && signal.aborted) throw new Error('aborted');
        if (failure) throw failure;
        renderAt(i / n);
        // Read the canvas right after drawing, before the browser presents (and clears) it.
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps), visibleRect });
        encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
        frame.close();
        if (onProgress) onProgress((i + 1) / n);
        // Give the page a turn after every frame, and let the encoder catch up before queueing more.
        do { await nextTask(); } while (encoder.encodeQueueSize > 2 && !failure && !(signal && signal.aborted));
      }
      await encoder.flush();
      if (failure) throw failure;
    } finally { if (encoder.state !== 'closed') encoder.close(); }
    if (!frames.length) throw new Error('video-empty');
    const vp9 = config.codec.startsWith('vp09');
    return {
      blob: webmFile({ codec: vp9 ? 'vp9' : 'vp8', width: config.width, height: config.height, fps, frames }),
      mime: `video/webm;codecs=${vp9 ? 'vp9' : 'vp8'}`, method: 'webcodecs', frames: frames.length, seconds: n / fps, fps, width: config.width, height: config.height,
    };
  }
  // Fallback for browsers without WebCodecs VP9/VP8: MediaRecorder in real time. The turn follows
  // wall-clock time, so a slow GPU gives fewer frames; the browser may also drop frames while its
  // encoder starts, and an empty result is reported as an error, never as a saved video.
  async function recordRealtime(renderAt, { seconds, fps, bitrate, signal, onProgress }) {
    if (typeof MediaRecorder !== 'function' || !canvas.captureStream) throw new Error('video-unsupported');
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) throw new Error('video-unsupported');
    const stream = canvas.captureStream(0), track = stream.getVideoTracks()[0];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
    const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res) => { rec.onstop = res; });
    let frames = 0;
    rec.start(250);
    try {
      const t0 = performance.now(), minGap = 1000 / fps; let last = -Infinity;
      for (;;) {
        if (signal && signal.aborted) throw new Error('aborted');
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now(), x = Math.min(1, (now - t0) / (seconds * 1000));
        if (now - last < minGap - 1 && x < 1) continue;
        last = now;
        renderAt(x);
        track.requestFrame(); frames++;
        if (onProgress) onProgress(x);
        if (x >= 1) break;
      }
      // The recorder encodes on another thread; stopping at once drops what is still in flight.
      await new Promise((r) => setTimeout(r, 500));
    } finally {
      if (rec.state !== 'inactive') rec.stop();
      await stopped; track.stop();
    }
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    if (!blob.size) throw new Error('video-empty');
    return { blob, mime, method: 'mediarecorder', frames, seconds, fps: frames / seconds, width: canvas.width, height: canvas.height };
  }
  let gpuName = null;
  function dispose() {
    controls.dispose();
    if (composer) { composer.passes.forEach((p) => p.dispose && p.dispose()); composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); }
    contact.dispose();
    owned.forEach((m) => m.dispose()); owned.clear();
    clearParts(); screenImages.clear(); undress();
    if (model) disposeTree(model);
    if (cove) { cove.geometry.dispose(); cove.material.dispose(); }
    texCache.forEach((t) => t.dispose()); texCache.clear();
    if (opts.cacheEnv) { scene.environment = null; envCache.forEach((t) => t.dispose()); envCache.clear(); envTarget = null; envTex = null; } else disposeEnv();
    pmrem.dispose();
    if (key.shadow.map) key.shadow.map.dispose();
    renderer.renderLists.dispose();
    // What the GPU still holds after our own disposal (tests assert 0 / 0).
    const leftover = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    return leftover;
  }
  return {
    canvas, renderer, scene, camera, controls,
    setBackground, setShape, setScreenImage, setScreenFade, setDeviceAngle, setLid, setModel, loadModel, setLighting, mixLighting, setCamera, setTier, setTone, resize, frame, renderOnce, snapshot, capture, dressModel, finishModel, dispose, setExplode, setOrbit,
    setMaterial(name, color) { state.material = name; state.color = color; applyMaterials(); invalidateScene(); },
    setEffects({ ao, bloom, dof, vignette, contact: c }) { Object.assign(state, { aoOn: ao, bloomOn: bloom, dofOn: dof, vignetteOn: vignette, contactOn: c }); buildComposer(); state.dirty = true; },
    recordTurntable, get recording() { return !!state.recording; },
    setFinal(on, samples) { state.finalOn = on; state.samples = samples; if (accum) { accum.active = on; accum.reset(); } state.dirty = true; },
    setTurntable(speed) { state.turntable = speed; },
    setMaxDpr(v) { state.maxDpr = v; },
    invalidate() { state.dirty = true; },
    get tier() { return tier; },
    get frameMs() { return lastFrameMs; },
    get samples() { return accum ? accum.count : 0; },
    get distance() { return camera.position.distanceTo(controls.target); },
    get sceneRev() { return state.sceneRev; },
    info() {
      if (gpuName === null) { try { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpuName = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { gpuName = ''; } }
      let tris = 0; product.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      return { tier, dpr: state.dpr, triangles: Math.round(tris), passes: composer ? composer.passes.map((p) => p.constructor.name) : [], samples: accum ? accum.count : 0, toneMapping: state.tone, revision: THREE.REVISION, programs: renderer.info.programs ? renderer.info.programs.length : 0, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, gpu: gpuName, distance: camera.position.distanceTo(controls.target), sceneRev: state.sceneRev };
    },
  };
}
