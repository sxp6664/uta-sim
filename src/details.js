// Street-level details: building name signs, zebra crosswalks where walks cross main roads,
// traffic lights at main intersections, bike racks, drinking fountains, repair stations and stair
// railings. Also returns the things you can interact with.
import * as THREE from 'three';
import { part, merge, box, cyl } from './merge.js';

// Official abbreviations from UTA's own building lists.
export const CODES = {
  'Aerodynamics Research Building': 'ARB', 'Business Building': 'COB', 'Carlisle Hall': 'CARH', 'Chemistry & Physics Building': 'CPB',
  'Chemistry Research Building': 'CRB', 'College Hall': 'CH', 'College Park Center': 'CPC', 'Engineering Lab Building': 'ELAB',
  'Engineering Research Building': 'ERB', 'Environmental Health and Safety': 'EH', 'Fine Arts Building': 'FA', 'Nanotech Building': 'NANO',
  'Nedderman Hall': 'NH', 'University Hall': 'UH', 'University Police': 'POL', 'Life Science Building': 'LS', 'Wade Building': 'WDB',
  'Finance and Administration Annex (Watson building)': 'FAAA', 'Civil Engineering Lab Building': 'CELB',
};

export function buildDetails(world, campus, scene, opts) {
  const hi = opts.quality !== 'low';
  const interact = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const place = (mesh, i, x, y, z, yaw) => { q.setFromAxisAngle(up, yaw); m4.compose(v.set(x, y, z), q, one); mesh.setMatrixAt(i, m4); };
  const inst = (geo, list, mat, cast = true) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((p, i) => place(m, i, p[0], p[3] || 0, p[1], p[2] || 0));
    m.count = list.length; m.castShadow = hi && cast; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m;
  };
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });

  // ---- building signs: one wall sign per campus building, on the wall facing the nearest walk
  const walkPts = [];
  for (const r of world.paths) for (let i = 0; i < r.p.length; i += 2) walkPts.push(r.p[i], r.p[i + 1]);
  const areaOf = (f) => { let a = 0; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) a += f[j] * f[i + 1] - f[i] * f[j + 1]; return Math.abs(a) / 2; };
  const seenSign = new Set();
  const signs = campus.named.filter(n => n.campus && areaOf(world.buildings[n.b].p) > 320 && !seenSign.has(n.n) && seenSign.add(n.n));
  const ATW = 2048, rows = Math.ceil(signs.length / 2), cellH = 96, ATH = Math.min(4096, Math.pow(2, Math.ceil(Math.log2(rows * cellH))));
  const atlas = document.createElement('canvas'); atlas.width = ATW; atlas.height = ATH;
  const g = atlas.getContext('2d');
  const pos = [], uv = [], nor = [];
  const doors = [];
  signs.forEach((n, k) => {
    const b = world.buildings[n.b], f = b.p;
    // nearest wall edge to any walk point near the building
    let best = null;
    for (let i = 0; i < f.length; i += 2) {
      const j = (i + 2) % f.length, x1 = f[i], z1 = f[i + 1], x2 = f[j], z2 = f[j + 1], L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 6) continue;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      let dmin = Infinity;
      for (let p = 0; p < walkPts.length; p += 2) { const dx = walkPts[p] - mx, dz = walkPts[p + 1] - mz; if (Math.abs(dx) < 40 && Math.abs(dz) < 40) dmin = Math.min(dmin, Math.hypot(dx, dz)); }
      const score = dmin - Math.min(L, 30) * 0.15;
      if (!best || score < best.score) best = { score, x1, z1, x2, z2, L };
    }
    if (!best) return;
    const code = CODES[n.n], label = n.n;
    const col = k % 2, row = Math.floor(k / 2), cx = col * 1024, cy = row * cellH;
    g.fillStyle = '#0b3d6e'; g.fillRect(cx, cy, 1024, cellH);
    g.fillStyle = '#f58025'; g.fillRect(cx, cy + cellH - 10, 1024, 10);
    g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
    let fs = 46; g.font = `600 ${fs}px -apple-system, Segoe UI, Helvetica, Arial, sans-serif`;
    const text = code ? `${label}  ·  ${code}` : label;
    while (g.measureText(text).width > 960 && fs > 22) { fs -= 2; g.font = `600 ${fs}px -apple-system, Segoe UI, Helvetica, Arial, sans-serif`; }
    g.fillText(text, cx + 32, cy + cellH / 2 - 4);
    const tw = Math.min(1024, g.measureText(text).width + 64);
    const ux = (best.x2 - best.x1) / best.L, uz = (best.z2 - best.z1) / best.L, nx = uz, nz = -ux;   // outward normal (rings run counter-clockwise)
    const w = Math.min(best.L * 0.85, Math.max(3, tw / 1024 * 9)), h = w * cellH / tw;
    const mx = (best.x1 + best.x2) / 2 + nx * 0.06, mz = (best.z1 + best.z2) / 2 + nz * 0.06, y0 = 3.0, y1 = 3.0 + h;
    const ax = mx - ux * w / 2, az = mz - uz * w / 2, bx = mx + ux * w / 2, bz = mz + uz * w / 2;
    const u0 = cx / ATW, u1 = (cx + tw) / ATW, v0 = 1 - (cy + cellH) / ATH, v1 = 1 - cy / ATH;
    // the sign is read from outside, so its left edge is at b (seen facing the wall)
    pos.push(bx, y0, bz, ax, y0, az, ax, y1, az, bx, y0, bz, ax, y1, az, bx, y1, bz);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    for (let i = 0; i < 6; i++) nor.push(nx, 0, nz);
    doors.push({ x: mx + nx * 1.2, z: mz + nz * 1.2, name: n.n, code });
  });
  const signTex = new THREE.CanvasTexture(atlas); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 8;
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0 });
  const signMesh = new THREE.Mesh(sg, signMat); signMesh.renderOrder = 11; scene.add(signMesh);
  for (const d of doors) interact.push({ x: d.x, z: d.z, kind: 'building', label: `Look at ${d.name}`, data: d });

  // ---- crosswalks where a walk crosses a main road
  const marked = world.roads.filter(r => r.w >= 8);
  const roadSegs = [];
  for (const r of marked) for (let i = 0; i + 3 < r.p.length; i += 2) roadSegs.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r.w]);
  const cell = 40, grid = new Map();
  roadSegs.forEach((s, i) => { for (let a = Math.floor(Math.min(s[0], s[2]) / cell); a <= Math.floor(Math.max(s[0], s[2]) / cell); a++) for (let b = Math.floor(Math.min(s[1], s[3]) / cell); b <= Math.floor(Math.max(s[1], s[3]) / cell); b++) { const k = a * 100003 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  const cross = [];
  for (const r of world.paths) {
    if (!['footway', 'pedestrian', 'cycleway', 'path'].includes(r.k)) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      const seen = new Set();
      for (let a = Math.floor(Math.min(ax, bx) / cell); a <= Math.floor(Math.max(ax, bx) / cell); a++) for (let b = Math.floor(Math.min(az, bz) / cell); b <= Math.floor(Math.max(az, bz) / cell); b++) for (const id of grid.get(a * 100003 + b) || []) {
        if (seen.has(id)) continue; seen.add(id);
        const [cx1, cz1, cx2, cz2, w] = roadSegs[id];
        const rx = bx - ax, rz = bz - az, sx = cx2 - cx1, sz = cz2 - cz1, den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((cx1 - ax) * sz - (cz1 - az) * sx) / den, u = ((cx1 - ax) * rz - (cz1 - az) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const L = Math.hypot(sx, sz), Lr = Math.hypot(rx, rz);
        if (Math.abs((rx * sx + rz * sz) / (Lr * L)) > 0.6) continue;          // walk runs along the road, not across it
        const cx = ax + rx * t, cz = az + rz * t;
        if (cross.some(c => Math.hypot(c.x - cx, c.z - cz) < 12)) continue;    // one crossing per spot
        cross.push({ x: cx, z: cz, ux: sx / L, uz: sz / L, w });
      }
    }
  }
  const cp = [], cuv = [];
  for (const c of cross) {
    const half = c.w / 2 + 0.3, wide = 1.6, nx = -c.uz, nz = c.ux;   // stripes run across the road
    const p = (a, b) => [c.x + c.ux * a + nx * b, 0, c.z + c.uz * a + nz * b];
    const A = p(-wide, -half), B = p(wide, -half), C = p(wide, half), D = p(-wide, half);
    cp.push(...A, ...C, ...B, ...A, ...D, ...C);
    const rep = half * 2 / 1.2;
    cuv.push(0, 0, 1, rep, 1, 0, 0, 0, 0, rep, 1, rep);
  }
  const zc = document.createElement('canvas'); zc.width = 32; zc.height = 64; const zg = zc.getContext('2d');
  zg.clearRect(0, 0, 32, 64); zg.fillStyle = 'rgba(240,240,232,0.92)'; zg.fillRect(0, 0, 32, 34);
  const zt = new THREE.CanvasTexture(zc); zt.wrapS = zt.wrapT = THREE.RepeatWrapping; zt.colorSpace = THREE.SRGBColorSpace;
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2));
  const cn = new Float32Array(cp.length); for (let i = 1; i < cn.length; i += 3) cn[i] = 1; cg.setAttribute('normal', new THREE.BufferAttribute(cn, 3));
  const cm = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ map: zt, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  cm.position.y = 0.08; cm.renderOrder = 8; cm.receiveShadow = true; scene.add(cm);

  // ---- traffic lights where three or more main-road arms meet
  const deg = new Map();
  const MAIN = new Set(['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link']);
  for (const r of marked) for (let i = 0; i < r.p.length; i += 2) {
    if (!MAIN.has(r.k)) continue;
    const k = r.p[i].toFixed(1) + ',' + r.p[i + 1].toFixed(1);
    const arms = (i === 0 || i === r.p.length - 2) ? 1 : 2;
    const e = deg.get(k) || { x: r.p[i], z: r.p[i + 1], n: 0, w: 0 }; e.n += arms; e.w = Math.max(e.w, r.w); deg.set(k, e);
  }
  const lights = [];
  const junctions = [...deg.values()].filter(e => e.n >= 3).filter((e, i, all) => !all.slice(0, i).some(o => Math.hypot(o.x - e.x, o.z - e.z) < 25));
  for (const e of junctions) for (const a of [0.785, 3.927]) {
    // stand on the corner verge: step back from the road until clear of every road and sidewalk
    for (const extra of [1.6, 3, 4.5, 6, 8]) {
      const off = e.w / 2 + extra, x = e.x + Math.cos(a) * off, z = e.z + Math.sin(a) * off;
      if (campus.insideBuilding(x, z) < 0 && campus.roads.clearance(x, z, 2) > 0.4) { lights.push([x, z, -a + Math.PI / 2]); break; }
    }
  }
  const poleGeo = merge([
    part(cyl(0.09, 0.11, 5.6, 8), '#3a3d40', 0, 2.8, 0), part(cyl(0.06, 0.06, 4.2, 6), '#3a3d40', 0, 5.4, 2.0, Math.PI / 2, 0, 0),
    part(box(0.36, 1.0, 0.3), '#1d1f21', 0, 4.9, 3.8), part(box(0.3, 0.8, 0.26), '#1d1f21', 0, 2.6, 0.2),
  ]);
  inst(poleGeo, lights, vc);
  const lampGeo = (y) => { const g2 = new THREE.SphereGeometry(0.1, 8, 6); g2.translate(0, y, 3.97); return g2; };
  const lightMats = { red: new THREE.MeshStandardMaterial({ color: '#3a0a0a', emissive: '#ff2a1a', emissiveIntensity: 0 }), amber: new THREE.MeshStandardMaterial({ color: '#3a2a0a', emissive: '#ffb020', emissiveIntensity: 0 }), green: new THREE.MeshStandardMaterial({ color: '#0a3a14', emissive: '#22ff66', emissiveIntensity: 0 }) };
  inst(lampGeo(5.2), lights, lightMats.red, false); inst(lampGeo(4.9), lights, lightMats.amber, false); inst(lampGeo(4.6), lights, lightMats.green, false);
  for (const [x, z] of lights) campus.walls.add(x - 0.15, z, x + 0.15, z, 5.6);

  // ---- bike racks, fountains, repair stations from the map
  const racks = [], fountains = [], repair = [];
  for (const [k, x, z] of world.items || []) {
    if (campus.insideBuilding(x, z) >= 0) continue;
    if (k === 'bicycle_parking') racks.push([x, z, 0]);
    else if (k === 'drinking_water' || k === 'fountain') fountains.push([x, z, 0]);
    else if (k === 'bicycle_repair_station') repair.push([x, z, 0]);
  }
  // add a drinking fountain beside the door of each large campus building
  for (const d of doors) { const fx = d.x + 1.5, fz = d.z + 1.5; if (fountains.length < 60 && campus.roads.clearance(fx, fz, 2) > 0.5 && campus.insideBuilding(fx, fz) < 0) fountains.push([fx, fz, 0]); }
  const rackParts = [];
  for (let i = -2; i <= 2; i++) rackParts.push(part(new THREE.TorusGeometry(0.38, 0.03, 6, 16, Math.PI), '#9aa0a6', i * 0.75, 0.05, 0, 0, Math.PI / 2, 0));
  inst(merge(rackParts), racks, vc);
  inst(merge([part(box(0.5, 0.9, 0.4), '#a7abb0', 0, 0.45, 0), part(box(0.6, 0.12, 0.5), '#8c9196', 0, 0.95, 0), part(cyl(0.02, 0.02, 0.12, 6), '#d0d4d8', 0, 1.05, 0.05)]), fountains, vc);
  inst(merge([part(cyl(0.08, 0.08, 1.4, 8), '#1f5aa0', 0, 0.7, 0), part(box(0.4, 0.3, 0.12), '#1f5aa0', 0, 1.3, 0)]), repair, vc);
  for (const [x, z] of racks) interact.push({ x, z, kind: 'rack', label: 'Grab a bike' });
  for (const [x, z] of fountains) interact.push({ x, z, kind: 'water', label: 'Take a drink' });
  for (const [x, z] of repair) interact.push({ x, z, kind: 'repair', label: 'Pump your tyres' });

  // ---- railings along steps
  const rails = [];
  for (const r of world.paths) {
    if (r.k !== 'steps') continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], x2 = r.p[i + 2], z2 = r.p[i + 3], L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 0.5) continue;
      for (const s of [-1, 1]) {
        const nx = -(z2 - z1) / L * s * (r.w / 2 + 0.1), nz = (x2 - x1) / L * s * (r.w / 2 + 0.1);
        rails.push([(x1 + x2) / 2 + nx, (z1 + z2) / 2 + nz, Math.atan2(x2 - x1, z2 - z1), L]);
      }
    }
  }
  const railMesh = new THREE.InstancedMesh(merge([part(box(0.05, 0.05, 1), '#2b2e31', 0, 0.95, 0), part(cyl(0.025, 0.025, 0.95, 6), '#2b2e31', 0, 0.47, -0.45), part(cyl(0.025, 0.025, 0.95, 6), '#2b2e31', 0, 0.47, 0.45)]), vc, Math.max(1, rails.length));
  rails.forEach(([x, z, yaw, L], i) => { q.setFromAxisAngle(up, yaw); m4.compose(v.set(x, 0, z), q, new THREE.Vector3(1, 1, L)); railMesh.setMatrixAt(i, m4); });
  railMesh.count = rails.length; railMesh.castShadow = hi; railMesh.computeBoundingSphere(); scene.add(railMesh);

  // traffic light cycle and night glow
  let cycle = 0;
  return {
    interact, signs: signs.length, crosswalks: cross.length, lights: lights.length, racks: racks.length, fountains: fountains.length,
    update(dt, night) {
      cycle = (cycle + dt) % 24;
      lightMats.green.emissiveIntensity = cycle < 10 ? 2.2 : 0; lightMats.amber.emissiveIntensity = cycle >= 10 && cycle < 13 ? 2.2 : 0; lightMats.red.emissiveIntensity = cycle >= 13 ? 2.2 : 0;
      signMat.emissiveIntensity = night ? 0.35 : 0;
    },
  };
}
