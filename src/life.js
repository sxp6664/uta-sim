// Campus life: parked cars in the lots, traffic on the main roads, benches, students chatting
// outside buildings or sitting on benches and lawns, and walkers who keep appearing around you.
import * as THREE from 'three';
import { pointInRing } from './grid.js';
import { makePerson, SKINS } from './people.js';
import { part, merge, box, cyl, sph } from './merge.js';

let seed = 77;
const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(R() * a.length)];
const SHIRTS = ['#0064b1', '#f58025', '#f2efe6', '#3a3f47', '#7a2e3a', '#4b6d8a', '#c9b37e', '#2f7d4f', '#e3c2d2', '#5b4a7a'];
const CAR_COLORS = ['#f4f4f2', '#f4f4f2', '#c9ccd0', '#c9ccd0', '#1f2124', '#1f2124', '#6d7177', '#8e1f1f', '#1f3f78', '#b8a98c', '#2c4a3a', '#d8d2c4'];

function carGeometry() {
  const body = '#ffffff', glass = '#28323c', tyre = '#151617';
  const parts = [
    part(box(1.8, 0.62, 4.5), body, 0, 0.56, 0),
    part(box(1.62, 0.5, 2.35), glass, 0, 1.1, -0.25),
    part(box(1.56, 0.1, 2.15), body, 0, 1.38, -0.28),
    part(box(1.82, 0.06, 0.25), '#999999', 0, 0.36, 2.2),
    part(box(1.82, 0.06, 0.25), '#999999', 0, 0.36, -2.2),
    part(box(0.36, 0.12, 0.05), '#fffbe8', -0.62, 0.68, 2.26), part(box(0.36, 0.12, 0.05), '#fffbe8', 0.62, 0.68, 2.26),
    part(box(0.36, 0.12, 0.05), '#b01818', -0.62, 0.7, -2.26), part(box(0.36, 0.12, 0.05), '#b01818', 0.62, 0.7, -2.26),
  ];
  for (const [x, z] of [[-0.82, 1.4], [0.82, 1.4], [-0.82, -1.4], [0.82, -1.4]]) parts.push(part(cyl(0.33, 0.33, 0.24, 12), tyre, x, 0.33, z, 0, 0, Math.PI / 2));
  return merge(parts);
}
function benchGeometry() {
  const wood = '#8a5a34', iron = '#2d2f31';
  return merge([
    part(box(1.7, 0.06, 0.46), wood, 0, 0.46, 0), part(box(1.7, 0.36, 0.05), wood, 0, 0.74, -0.22, -0.12),
    part(box(0.06, 0.46, 0.5), iron, -0.75, 0.23, 0), part(box(0.06, 0.46, 0.5), iron, 0.75, 0.23, 0),
  ]);
}
// A still figure, merged into one mesh so hundreds of them cost one draw call per variant.
// Same proportions as the animated people: shaped torso, neck, head with hair, ears, arms with
// hands, trousers or shorts, sneakers; optional cap, backpack, phone or laptop.
const torsoLo = new THREE.LatheGeometry([[0, -0.02], [0.135, -0.02], [0.152, 0.18], [0.17, 0.33], [0.13, 0.44], [0, 0.48]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
const domeLo = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
// Far away a figure is a few pixels tall, so it gets a very simple body (about 70 triangles).
function figureLo(sitting, shirt, c) {
  const hy = sitting ? 0.46 : 0.9, p = [];
  p.push(part(box(0.32, 0.5, 0.2), shirt, 0, hy + 0.27, 0));
  p.push(part(sph(0.11, 6, 4), c.skin, 0, hy + 0.68, 0));
  p.push(part(sph(0.115, 6, 3), c.hair, 0, hy + 0.73, -0.01));
  for (const s of [-1, 1]) {
    p.push(part(box(0.09, 0.5, 0.09), c.skin, 0.2 * s, hy + 0.22, sitting ? 0.08 : 0, sitting ? -0.5 : 0, 0, 0));
    if (sitting) { p.push(part(box(0.13, 0.13, 0.44), c.pants, 0.09 * s, hy, 0.2)); p.push(part(box(0.11, 0.44, 0.11), c.pants, 0.09 * s, hy - 0.22, 0.42)); }
    else p.push(part(box(0.13, 0.88, 0.13), c.pants, 0.09 * s, 0.45, 0));
  }
  if (c.pack) p.push(part(box(0.27, 0.36, 0.13), c.pack, 0, hy + 0.27, -0.17));
  return merge(p);
}
function figureGeometry(sitting, shirt, v) {
  const skin = pick(SKINS), pants = pick(['#2c3953', '#3b3b3b', '#4a4036', '#1f2a40', '#5d6f8c', '#c8b89a']), hair = pick(['#1c1410', '#2e1f17', '#120d0b', '#4a3020']);
  const shoe = pick(['#f1f0ec', '#2a2522', '#f1f0ec', '#3c4a63']), sole = '#efeee9';
  const p = [];
  const hy = sitting ? 0.46 : 0.9;                                   // hip height
  p.push(part(torsoLo, shirt, 0, hy + 0.05, 0, 0, 0, 0, 1.08, 1.0, 0.66));
  p.push(part(cyl(0.05, 0.055, 0.1, 6), skin, 0, hy + 0.56, 0));
  p.push(part(sph(0.11, 9, 7), skin, 0, hy + 0.7, 0.01, 0, 0, 0, 0.95, 1.12, 1));
  p.push(part(sph(0.115, 9, 6), hair, 0, hy + 0.74, -0.005, 0, 0, 0, 0.98, 0.9, 1.02));
  for (const s of [-1, 1]) p.push(part(sph(0.02, 4, 3), skin, 0.1 * s, hy + 0.7, 0.01, 0, 0, 0, 0.9, 1.5, 1));
  if (v.cap) {
    p.push(part(domeLo, v.cap, 0, hy + 0.735, 0, 0, 0, 0, 0.118, 0.1, 0.124));
    p.push(part(box(0.15, 0.012, 0.1), v.cap, 0, hy + 0.737, v.capBack ? -0.14 : 0.14));
  }
  if (v.pack) {
    p.push(part(box(0.27, 0.36, 0.13), v.pack, 0, hy + 0.27, -0.17));
    for (const s of [-1, 1]) p.push(part(box(0.035, 0.34, 0.02), '#1d1f22', 0.085 * s, hy + 0.3, 0.1));
  }
  for (const s of [-1, 1]) {
    // arms: upper arm, forearm, hand
    const phoneArm = v.phone && s < 0 && !sitting;
    const ux = 0.205 * s, uy = hy + 0.43;
    p.push(part(cyl(0.05, 0.045, 0.3, 6), v.sleeves ? shirt : skin, ux, uy - 0.14, 0, sitting ? -0.35 : 0.03, 0, 0.1 * s));
    p.push(part(sph(0.058, 6, 4), shirt, ux, uy - 0.04, 0));
    if (phoneArm) {
      p.push(part(cyl(0.042, 0.038, 0.26, 6), v.sleeves ? shirt : skin, ux - 0.02 * s, uy - 0.3, 0.12, -1.35, 0, 0));
      p.push(part(box(0.07, 0.012, 0.14), '#121417', ux - 0.04 * s, uy - 0.27, 0.27, 0.5, 0, 0));
    } else if (sitting) {
      p.push(part(cyl(0.042, 0.038, 0.26, 6), v.sleeves ? shirt : skin, ux - 0.02 * s, uy - 0.35, 0.17, -1.1, 0, 0));
      p.push(part(sph(0.045, 5, 4), skin, ux - 0.04 * s, uy - 0.4, 0.3));
    } else {
      p.push(part(cyl(0.042, 0.038, 0.26, 6), v.sleeves ? shirt : skin, ux + 0.01 * s, uy - 0.42, 0.02, 0.06, 0, 0.06 * s));
      p.push(part(sph(0.045, 5, 4), skin, ux + 0.015 * s, uy - 0.58, 0.03, 0, 0, 0, 0.9, 1.3, 0.8));
    }
    // legs
    if (sitting) {
      p.push(part(cyl(0.075, 0.062, 0.44, 6), pants, 0.09 * s, hy + 0.02, 0.2, Math.PI / 2, 0, 0));
      p.push(part(cyl(0.058, 0.05, 0.42, 6), v.shorts ? skin : pants, 0.09 * s, hy - 0.2, 0.42));
      p.push(part(box(0.1, 0.08, 0.24), shoe, 0.09 * s, hy - 0.42, 0.47)); p.push(part(box(0.1, 0.025, 0.25), sole, 0.09 * s, hy - 0.46, 0.47));
    } else {
      p.push(part(cyl(0.075, 0.06, 0.44, 6), pants, 0.09 * s, 0.67, 0));
      p.push(part(cyl(0.058, 0.048, 0.4, 6), v.shorts ? skin : pants, 0.09 * s, 0.26, 0));
      p.push(part(box(0.1, 0.08, 0.24), shoe, 0.09 * s, 0.06, 0.04)); p.push(part(box(0.1, 0.025, 0.25), sole, 0.09 * s, 0.015, 0.04));
    }
  }
  p.push(part(cyl(0.14, 0.13, 0.14, 8), pants, 0, hy - 0.02, 0, 0, 0, 0, 1, 1, 0.75));
  v.colors = { skin, pants, hair, pack: v.pack };
  if (sitting && v.laptop) { p.push(part(box(0.32, 0.02, 0.22), '#b9bcc0', 0, hy + 0.08, 0.36)); p.push(part(box(0.32, 0.22, 0.015), '#2a2d31', 0, hy + 0.19, 0.25, -0.25, 0, 0)); }
  return merge(p);
}
const CAPS = ['#0064b1', '#f58025', '#1d1f22', '#f2efe6', '#0064b1', '#7a2e3a'];
const PACKS = ['#23262b', '#7a2e3a', '#2f4a6a', '#5b5b5b', '#0064b1', '#3d5a40'];

export function buildLife(world, campus, scene, opts) {
  const hi = opts.quality !== 'low';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3();
  const place = (mesh, i, x, y, z, yaw) => { q.setFromAxisAngle(up, yaw); m4.compose(v3.set(x, y, z), q, one); mesh.setMatrixAt(i, m4); };

  // ---- parked cars: fill each lot's stalls along its longest side
  const cars = [];
  for (const f of world.areas.parking) {
    let best = null;
    for (let i = 0; i < f.length; i += 2) {
      const j = (i + 2) % f.length, dx = f[j] - f[i], dz = f[j + 1] - f[i + 1], L = Math.hypot(dx, dz);
      if (!best || L > best.L) best = { L, ux: dx / L, uz: dz / L };
    }
    if (!best) continue;
    const { ux, uz } = best, vx = -uz, vz = ux;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { const a = f[i] * ux + f[i + 1] * uz, b = f[i] * vx + f[i + 1] * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    if ((a1 - a0) * (b1 - b0) > 120000) continue;
    for (let b = b0 + 3, row = 0; b < b1 - 2.5; row++) {
      for (let a = a0 + 1.6; a < a1 - 1.4; a += 2.75) {
        const x = a * ux + b * vx, z = a * uz + b * vz;
        const ok = pointInRing(x, z, f) && pointInRing(x + vx * 2.2, z + vz * 2.2, f) && pointInRing(x - vx * 2.2, z - vz * 2.2, f) && campus.insideBuilding(x, z) < 0 && campus.roads.clearance(x, z, 2.6) > 2.4;
        if (ok && R() < 0.62) cars.push([x, z, Math.atan2(vx, vz) + (R() < 0.5 ? Math.PI : 0)]);
      }
      b += row % 2 === 0 ? 5.6 : 12.6;      // two rows of stalls back to back, then a 7 m aisle
    }
    if (cars.length > 2600) break;
  }
  const carGeo = carGeometry(), carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 });
  const parked = new THREE.InstancedMesh(carGeo, carMat, Math.max(1, cars.length));
  cars.forEach(([x, z, yaw], i) => {
    place(parked, i, x, 0, z, yaw); parked.setColorAt(i, new THREE.Color(pick(CAR_COLORS)));
    const c = Math.cos(yaw), s = Math.sin(yaw), corners = [[-0.9, -2.25], [0.9, -2.25], [0.9, 2.25], [-0.9, 2.25]].map(([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c]);
    for (let k = 0; k < 4; k++) campus.walls.add(corners[k][0], corners[k][1], corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], 1.5);
  });
  parked.count = cars.length; parked.castShadow = hi; parked.receiveShadow = true; parked.computeBoundingSphere(); scene.add(parked);

  // ---- traffic on the main roads
  const roadLines = world.roads.filter(r => r.w >= 8 && r.p.length >= 4).map(r => {
    const L = [0]; for (let i = 2; i < r.p.length; i += 2) L.push(L[L.length - 1] + Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]));
    const m = Math.floor(r.p.length / 4) * 2;
    return { p: r.p, L, len: L[L.length - 1], w: r.w, mx: r.p[m], mz: r.p[m + 1] };
  }).filter(l => l.len > 40);
  const NT = hi ? 22 : 10;
  const traffic = new THREE.InstancedMesh(carGeo, carMat, NT);
  const movers = [];
  for (let i = 0; i < NT; i++) { movers.push({ line: null, s: 0, dir: 1, v: 0, vmax: 10 + R() * 5, x: 0, z: 0, yaw: 0 }); traffic.setColorAt(i, new THREE.Color(pick(CAR_COLORS))); }
  traffic.castShadow = hi; traffic.frustumCulled = false; scene.add(traffic);

  // ---- benches and bins along campus walks
  const benches = [];
  const campusWalks = world.paths.filter(r => (r.k === 'footway' || r.k === 'pedestrian') && r.p.length >= 4).filter(r => { const m = Math.floor(r.p.length / 4) * 2; return campus.onCampus(r.p[m], r.p[m + 1]); });
  for (const r of campusWalks) {
    let acc = 18 + R() * 20;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], dx = r.p[i + 2] - x1, dz = r.p[i + 3] - z1, L = Math.hypot(dx, dz);
      while (acc < L) {
        const side = R() < 0.5 ? 1 : -1, nx = -dz / L * side, nz = dx / L * side, off = r.w / 2 + 0.75;
        const x = x1 + dx * acc / L + nx * off, z = z1 + dz * acc / L + nz * off;
        if (campus.insideBuilding(x, z) < 0 && campus.walls.clearance(x, z, 2) > 1.2 && campus.roads.clearance(x, z, 2) > 0.5) benches.push([x, z, Math.atan2(-nx, -nz)]);
        acc += 38 + R() * 30;
      }
      acc -= L;
    }
  }
  const benchMesh = new THREE.InstancedMesh(benchGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), Math.max(1, benches.length));
  const bins = new THREE.InstancedMesh(merge([part(cyl(0.25, 0.22, 0.9, 10), '#2f4a3a', 0, 0.45, 0), part(cyl(0.27, 0.27, 0.06, 10), '#1c1d1e', 0, 0.92, 0)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), Math.max(1, benches.length));
  let nb = 0;
  benches.forEach(([x, z, yaw], i) => {
    place(benchMesh, i, x, 0, z, yaw);
    if (i % 3 === 0) { place(bins, nb++, x + Math.cos(yaw) * 1.3, 0, z - Math.sin(yaw) * 1.3, 0); }
    const c = Math.cos(yaw), s = Math.sin(yaw);
    campus.walls.add(x - 0.85 * c, z + 0.85 * s, x + 0.85 * c, z - 0.85 * s, 0.9);
  });
  benchMesh.count = benches.length; bins.count = nb;
  for (const m of [benchMesh, bins]) { m.castShadow = hi; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }

  // ---- still figures: groups chatting at building doors, people on benches and lawns
  const standing = [], sitting = [];
  for (const r of campusWalks) for (const end of [0, r.p.length - 2]) {
    const x = r.p[end], z = r.p[end + 1];
    if (campus.walls.clearance(x, z, 5) > 4 || R() > 0.42) continue;
    const gx = x + (R() - 0.5) * 3, gz = z + (R() - 0.5) * 3, n = 2 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + R() * 0.4, px = gx + Math.cos(a) * 0.75, pz = gz + Math.sin(a) * 0.75;
      if (campus.insideBuilding(px, pz) < 0 && campus.walls.clearance(px, pz, 1) > 0.45) standing.push([px, pz, Math.atan2(gx - px, gz - pz)]);
    }
  }
  benches.forEach(([x, z, yaw]) => {
    if (R() < 0.38) sitting.push([x + Math.cos(yaw) * (R() - 0.5) * 0.9, z - Math.sin(yaw) * (R() - 0.5) * 0.9, yaw, 0]);
  });
  for (const f of [...world.areas.grass, ...world.areas.park]) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    for (let k = 0; k < 6; k++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (!campus.onCampus(x, z) || !pointInRing(x, z, f) || campus.walls.clearance(x, z, 3) < 2 || campus.roads.clearance(x, z, 2) < 1.5 || R() < 0.4) continue;
      const yaw = R() * 6.28; sitting.push([x, z, yaw, -0.44]); sitting.push([x + Math.cos(yaw) * 1.1, z - Math.sin(yaw) * 1.1, yaw + Math.PI * 0.85, -0.44]);
    }
  }
  // Each variant has a detailed mesh for figures near you and a simple one for the rest; which
  // figure uses which is refreshed as you move (relod below).
  const figMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const figures = [], lods = [];
  for (const [list, sit] of [[standing, false], [sitting, true]]) {
    const NV = SHIRTS.length * 2;
    for (let c = 0; c < NV; c++) {
      const mine = list.filter((_, i) => i % NV === c);
      if (!mine.length) continue;
      const v = { cap: R() < 0.3 ? pick(CAPS) : null, capBack: R() < 0.3, pack: R() < 0.55 ? pick(PACKS) : null, phone: R() < 0.35, sleeves: R() < 0.4, shorts: R() < 0.25, laptop: R() < 0.4 };
      const hiG = figureGeometry(sit, SHIRTS[c % SHIRTS.length], v), loG = figureLo(sit, SHIRTS[c % SHIRTS.length], v.colors);
      const hiM = new THREE.InstancedMesh(hiG, figMat, mine.length), loM = new THREE.InstancedMesh(loG, figMat, mine.length);
      for (const m of [hiM, loM]) { m.castShadow = hi; m.frustumCulled = false; m.count = 0; scene.add(m); figures.push(m); }
      lods.push({ hiM, loM, list: mine });
    }
  }
  let lodX = 1e9, lodZ = 1e9;
  const NEAR2 = 75 * 75;
  function relod(px, pz) {
    lodX = px; lodZ = pz;
    for (const L of lods) {
      let h = 0, l = 0;
      for (const [x, z, yaw, dy] of L.list) {
        const near = (x - px) ** 2 + (z - pz) ** 2 < NEAR2;
        place(near ? L.hiM : L.loM, near ? h++ : l++, x, dy || 0, z, yaw);
      }
      L.hiM.count = h; L.loM.count = l; L.hiM.instanceMatrix.needsUpdate = true; L.loM.instanceMatrix.needsUpdate = true;
    }
  }
  relod(0, 0);

  // ---- walkers: a pool of animated students kept within a couple of hundred metres of you
  const walks = campusWalks.map(r => {
    const L = [0]; for (let i = 2; i < r.p.length; i += 2) L.push(L[L.length - 1] + Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]));
    const m = Math.floor(r.p.length / 4) * 2;
    return { p: r.p, L, len: L[L.length - 1], mx: r.p[m], mz: r.p[m + 1] };
  }).filter(l => l.len > 15);
  const NW = 44, walkers = [];
  for (let i = 0; i < NW; i++) {
    const hoodie = i % 5 === 2;
    const p = makePerson({ shirt: SHIRTS[i % SHIRTS.length], shorts: ['#2c3953', '#3b3b3b', '#5a4a3a', '#1f2a40', '#5d6f8c'][i % 5], trousers: i % 4 !== 0, long: i % 2 === 0, style: ['short', 'curly', 'buzz', 'bun', 'long'][i % 5],
      shoes: i % 2 ? '#f1f0ec' : '#2a2522', hoodie, longSleeve: hoodie, cap: i % 4 === 1 ? CAPS[i % CAPS.length] : undefined, capBack: i % 8 === 5, glasses: i % 6 === 4,
      pack: i % 3 !== 2 ? PACKS[i % PACKS.length] : undefined, phone: i % 6 === 3, scale: 0.94 + R() * 0.12 });
    p.root.visible = false; scene.add(p.root);
    walkers.push({ p, line: null, s: 0, dir: 1, v: 1.15 + R() * 0.4, side: (R() - 0.5) * 1.2, ph: R() * 6, pause: 0, phone: i % 6 === 3, buddy: i % 5 === 1 ? i - 1 : -1 });
  }
  let active = hi ? NW : 14, crowd = 1, quality = opts.quality;
  const tmp = {};
  let trafficOn = true;
  const at = (line, s, out) => {
    const L = line.L; let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    const t = (s - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    out.x = line.p[2 * i - 2] + (line.p[2 * i] - line.p[2 * i - 2]) * t; out.z = line.p[2 * i - 1] + (line.p[2 * i + 1] - line.p[2 * i - 1]) * t;
    out.dx = line.p[2 * i] - line.p[2 * i - 2]; out.dz = line.p[2 * i + 1] - line.p[2 * i - 1];
    return out;
  };
  const nearLine = (lines, px, pz, rMin, rMax) => {
    for (let k = 0; k < 40; k++) { const l = lines[Math.floor(R() * lines.length)]; const d = Math.hypot(l.mx - px, l.mz - pz); if (d >= rMin && d <= rMax) return l; }
    return null;
  };

  function update(dt, px, pz, t, playerSpeed) {
    if ((px - lodX) ** 2 + (pz - lodZ) ** 2 > 64) relod(px, pz);
    // walkers
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (i >= active) { w.p.root.visible = false; continue; }
      const bud = w.buddy >= 0 ? walkers[w.buddy] : null;
      if (bud && bud.line && w.line !== bud.line) { w.line = bud.line; w.s = bud.s; w.dir = bud.dir; w.v = bud.v; w.side = THREE.MathUtils.clamp(bud.side + (bud.side > 0 ? -0.7 : 0.7), -1, 1); }
      if (bud) { w.s = bud.s; w.dir = bud.dir; w.pause = bud.pause; }
      if (!w.line || Math.hypot(w.p.root.position.x - px, w.p.root.position.z - pz) > 230) {
        const l = nearLine(walks, px, pz, w.line ? 70 : 0, 190);
        if (!l) { w.p.root.visible = false; continue; }
        w.line = l; w.s = R() * l.len; w.dir = R() < 0.5 ? 1 : -1;
        at(l, w.s, tmp); w.p.root.position.set(tmp.x, 0, tmp.z);
      }
      if (bud) { /* walks beside its buddy */ } else if (w.pause > 0) { w.pause -= dt; } else {
        w.s += w.dir * w.v * dt;
        if (w.s > w.line.len || w.s < 0) { w.dir *= -1; w.s = Math.max(0, Math.min(w.line.len, w.s)); if (R() < 0.3) w.pause = 1 + R() * 3; }
      }
      at(w.line, w.s, tmp);
      const L = Math.hypot(tmp.dx, tmp.dz) || 1;
      w.p.root.position.set(tmp.x - tmp.dz / L * w.side, 0, tmp.z + tmp.dx / L * w.side);
      w.p.root.rotation.y = Math.atan2(tmp.dx * w.dir, tmp.dz * w.dir);
      w.p.root.visible = true;
      if (w.pause <= 0) w.ph += dt * w.v * 4.3;
      w.p.pose({ phase: w.ph, blend: w.pause > 0 ? 0 : 0.28, time: t, phone: w.phone });
    }
    // traffic
    for (let i = 0; i < movers.length && trafficOn; i++) {
      const c = movers[i];
      if (!c.line || c.s < 0 || c.s > c.line.len || Math.hypot(c.x - px, c.z - pz) > 360) {
        const l = nearLine(roadLines, px, pz, c.line ? 120 : 30, 300);
        if (!l) continue;
        c.line = l; c.dir = R() < 0.5 ? 1 : -1; c.s = c.dir > 0 ? R() * l.len * 0.3 : l.len * (0.7 + R() * 0.3); c.v = c.vmax;
      }
      at(c.line, c.s, tmp);
      const L = Math.hypot(tmp.dx, tmp.dz) || 1, fx = tmp.dx / L * c.dir, fz = tmp.dz / L * c.dir, lane = c.line.w / 4;
      c.x = tmp.x - fz * lane; c.z = tmp.z + fx * lane; c.yaw = Math.atan2(fx, fz);
      // stop for you if you're in the lane ahead
      const ax = px - c.x, az = pz - c.z, ahead = ax * fx + az * fz, lat = Math.abs(-ax * fz + az * fx);
      const blocked = ahead > 0 && ahead < 9 && lat < 1.8;
      c.v += ((blocked ? 0 : c.vmax) - c.v) * Math.min(1, dt * (blocked ? 4 : 0.8));
      c.s += c.dir * c.v * dt;
      place(traffic, i, c.x, 0, c.z, c.yaw);
    }
    traffic.instanceMatrix.needsUpdate = true;
  }
  return {
    update, parked: cars.length, benches: benches.length, figures: standing.length + sitting.length,
    setQuality(q) { quality = q; active = Math.round((q === 'low' ? 14 : q === 'medium' ? 26 : NW) * crowd); },
    setCrowd(c) { crowd = c; this.setQuality(quality); },
    setTraffic(on) { traffic.visible = on; for (const c of movers) if (!on) { c.x = 1e6; c.z = 1e6; } trafficOn = on; },
    benchList: benches,
    carsNear(px, pz, r) { return movers.filter(c => Math.hypot(c.x - px, c.z - pz) < r); },
  };
}
