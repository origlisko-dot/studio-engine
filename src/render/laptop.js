// The laptop on the studio stage (D-074): a plain laptop, no brand's shape, made in code. A metal base with a
// keyboard, a trackpad and ports, a hinge, and a lid that opens, with a black glass front and a small camera.
// The screen's proportions are those of the computer tour's photographs (1440 x 900), and its picture is laid
// over the finished frame as the phone's is (phone.js).
import * as THREE from '../../vendor/three/three.module.js';
import { makeScreen, plate, slab } from './phone.js';

const SW = 2.4, SH = (SW * 900) / 1440; // the screen
const SIDE = 0.05, TOP = 0.075, CHIN = 0.11;
const W = SW + 2 * SIDE, D = SH + TOP + CHIN; // width, and depth of the base (the lid's height)
const BASE = 0.085, LID = 0.042, FOOT = 0.012, CORNER = 0.1;
const OPEN = (106 * Math.PI) / 180; // the angle between base and lid when open
const HINGE_Y = FOOT + BASE + 0.008 + LID / 2, HINGE_Z = -D / 2 + 0.03;

/** w x h x d: the room the open laptop takes. `cy`, `cz`: the middle of that room. */
export const LAPTOP = (() => {
  const lean = OPEN - Math.PI / 2, top = HINGE_Y + D * Math.cos(lean), back = HINGE_Z - D * Math.sin(lean) - LID;
  return { w: W, h: top, d: D / 2 - back, cy: top / 2, cz: (D / 2 + back) / 2, screenW: SW, screenH: SH };
})();

/** Several geometries as one, each moved by its [x, y, z]. */
function merge(list) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [g, x, y, z] of list) {
    const o = pos.length / 3, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array;
    for (let i = 0; i < P.length; i += 3) pos.push(P[i] + x, P[i + 1] + y, P[i + 2] + z);
    for (let i = 0; i < N.length; i++) nor.push(N[i]);
    for (let i = 0; i < U.length; i++) uv.push(U[i]);
    for (const i of g.index.array) idx.push(i + o);
  }
  new Set(list.map((l) => l[0])).forEach((g) => g.dispose());
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
const flat = (g) => g.rotateX(-Math.PI / 2); // facing +y

// Key widths per row, in key units; every row is 14.5 wide.
const ones = (n) => Array(n).fill(1);
const ROWS = [
  { h: 0.55, keys: [1.5, ...ones(13)] },
  { h: 1, keys: [...ones(13), 1.5] },
  { h: 1, keys: [1.5, ...ones(13)] },
  { h: 1, keys: [1.75, ...ones(11), 1.75] },
  { h: 1, keys: [2.25, ...ones(10), 2.25] },
  { h: 1, keys: [1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1] },
];

/** Returns { group, parts, screen, setLid } like buildPhone(), the laptop standing on y = 0 and facing +z. */
export function buildLaptop(anisotropy = 4) {
  const parts = [];
  const add = (geo, role, x = 0, y = 0, z = 0, own = null) => {
    const mesh = new THREE.Mesh(geo, own);
    mesh.position.set(x, y, z);
    mesh.castShadow = role !== 'screen'; mesh.receiveShadow = false;
    parts.push({ mesh, role, own: !!own });
    return mesh;
  };
  const glass = new THREE.MeshPhysicalMaterial({ color: '#050506', metalness: 0, roughness: 0.22, specularIntensity: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0c0d0e', metalness: 0.2, roughness: 0.6 });
  const keyMat = new THREE.MeshStandardMaterial({ color: '#1b1c1e', metalness: 0, roughness: 0.55 });
  const line = new THREE.MeshStandardMaterial({ color: '#55585c', metalness: 0.5, roughness: 0.5 });
  const lens = new THREE.MeshPhysicalMaterial({ color: '#141a2a', metalness: 0.3, roughness: 0.15 });
  const deck = FOOT + BASE, gap = 0.0015;

  // ---------- the base
  add(flat(slab(W, D, CORNER, BASE, 0.022)), 'shell', 0, FOOT + BASE / 2, 0);
  const foot = new THREE.CylinderGeometry(0.07, 0.07, FOOT, 20);
  add(merge([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [foot, a * (W / 2 - 0.22), FOOT / 2, b * (D / 2 - 0.2)])), 'cover', 0, 0, 0, dark);

  const U = 0.142, G = 0.022, kw = 14.5 * U, kd = ROWS.reduce((s, r) => s + r.h, 0) * U, k0 = -D / 2 + 0.16;
  add(flat(plate(kw + 0.03, kd + 0.03, 0.03, 0, false, 6)), 'cover', 0, deck + gap, k0 + kd / 2, dark);
  const shapes = new Map(), keys = [];
  let z = k0;
  for (const row of ROWS) {
    let x = -kw / 2;
    for (const k of row.keys) {
      const id = `${k}x${row.h}`;
      if (!shapes.has(id)) shapes.set(id, flat(slab(k * U - G, row.h * U - G, 0.014, 0.012, 0.004, 3, 2)));
      keys.push([shapes.get(id), x + (k * U) / 2, deck + 0.004, z + (row.h * U) / 2]);
      x += k * U;
    }
    z += row.h * U;
  }
  add(merge(keys), 'cover', 0, 0, 0, keyMat).castShadow = false;

  // The trackpad: a hairline around a smoother plate.
  const pw = 0.95, pd = 0.56, pz = (z + D / 2) / 2 + 0.005;
  add(flat(plate(pw + 0.01, pd + 0.01, 0.045, 0, false, 8)), 'cover', 0, deck + gap, pz, line);
  add(flat(plate(pw, pd, 0.04, 0, false, 8)), 'pad', 0, deck + gap * 2, pz);

  // Ports on both sides, and the notch a finger opens the lid by.
  const port = (len, side) => slab(len, 0.022, 0.011, 0.004, 0.001, 4, 1).rotateY((side * Math.PI) / 2);
  const py = FOOT + BASE / 2;
  add(merge([[port(0.08, -1), -W / 2, py, -0.5], [port(0.08, -1), -W / 2, py, -0.36], [port(0.13, -1), -W / 2, py, -0.18], [port(0.08, 1), W / 2, py, -0.5], [port(0.2, 1), W / 2, py, -0.28]]), 'cover', 0, 0, 0, dark);
  add(slab(0.34, 0.016, 0.008, 0.004, 0.001, 4, 1), 'cover', 0, deck - 0.032, D / 2, line);
  add(new THREE.CylinderGeometry(0.036, 0.036, W * 0.72, 24).rotateZ(Math.PI / 2), 'cover', 0, HINGE_Y - 0.012, HINGE_Z - 0.004, dark);

  // ---------- the lid, built upright around the hinge
  const lidY = D / 2 - 0.03, sy = lidY + D / 2 - TOP - SH / 2;
  const lid = [
    add(slab(W, D, CORNER, LID, 0.014).translate(0, lidY, 0), 'shell', 0, HINGE_Y, HINGE_Z),
    add(plate(W - 0.022, D - 0.022, CORNER - 0.011, LID / 2 + gap).translate(0, lidY, 0), 'cover', 0, HINGE_Y, HINGE_Z, glass),
    add(new THREE.CircleGeometry(0.011, 20).translate(0, lidY + D / 2 - TOP / 2 - 0.004, LID / 2 + gap * 2), 'cover', 0, HINGE_Y, HINGE_Z, lens),
  ];
  const r = 0.022;
  const screen = add(plate(SW, SH, r, 0, false, 6), 'screen', 0, 0, 0, new THREE.MeshBasicMaterial({ visible: false }));
  const at = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  /** How far the lid is open: 0 shut, 1 open. */
  function setLid(open) {
    const turn = Math.PI / 2 - Math.min(1, Math.max(0, open)) * OPEN; // about x; upright is 0
    for (const m of lid) m.rotation.x = turn;
    screen.rotation.x = turn;
    at.set(0, sy, LID / 2 + gap * 2).applyAxisAngle(X, turn);
    screen.position.set(0, HINGE_Y + at.y, HINGE_Z + at.z);
  }
  setLid(1);

  const group = new THREE.Group();
  parts.forEach((p) => group.add(p.mesh));
  const block = { min: [-W / 2 + 0.01, 0, -D / 2 + 0.02], max: [W / 2 - 0.01, deck, D / 2 - 0.01] };
  return { group, parts, setLid, screen: makeScreen(screen, parts, { w: SW, h: SH, r, anisotropy, block }) };
}
