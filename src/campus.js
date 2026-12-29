// Builds the 3D campus from data/world.json: buildings (walls with windows, flat or gabled
// roofs, rooftop units), roads with lane markings, sidewalks, parking lots, lawns, water and
// trees. Everything of one kind is merged into one mesh, so the whole campus is a few draw calls.
import * as THREE from 'three';
import { SegGrid, pointInRing } from './grid.js';
import * as T from './textures.js';
import { styleFor, KINDS } from './styles.js';

const HOUSE_WALLS = ['#e9dfcb', '#d4c3a6', '#bca88b', '#e3d9cf', '#a9917a', '#cfd3cf', '#b9c2c8', '#d9b99a'];
const FLAT_ROOFS = ['#c9c6bf', '#b7b3ab', '#d6d3cc', '#a8a49c', '#8f8b85', '#bdb5a6'];
const PITCHED = ['#5c5552', '#6b4f40', '#50555b', '#7b6b5d', '#4a4440'];
const HOUSEY = new Set(['house', 'residential', 'detached', 'garage', 'shed', 'semidetached_house', 'bungalow']);

class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; }
  tri(a, b, c, na, uva, uvb, uvc, col) {
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.n.push(na[0], na[1], na[2]);
    this.uv.push(...uva, ...uvb, ...uvc);
    for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  }
  quad(a, b, c, d, n, ua, ub, uc, ud, col) { this.tri(a, b, c, n, ua, ub, uc, col); this.tri(a, c, d, n, ua, uc, ud, col); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const tmpC = new THREE.Color();
function pick(list, id) { return tmpC.set(list[Math.floor(T.hash(id) * list.length)]).clone(); }
function ringArea(f) { let a = 0; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) a += f[j] * f[i + 1] - f[i] * f[j + 1]; return a / 2; }

// Smallest rotated bounding box of a footprint (tries each edge direction).
function obb(f) {
  let best = null;
  for (let i = 0; i < f.length; i += 2) {
    const j = (i + 2) % f.length, dx = f[j] - f[i], dz = f[j + 1] - f[i + 1], L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < f.length; k += 2) {
      const a = f[k] * ux + f[k + 1] * uz, b = -f[k] * uz + f[k + 1] * ux;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uz, a0, a1, b0, b1 };
  }
  return best;
}

export function buildCampus(world, scene, opts, progress = () => {}) {
  const hi = opts.quality !== 'low';
  const walls = new SegGrid(16);            // collision walls (with heights for the camera)
  const roadGrid = new SegGrid(24);         // roads and paths, to keep trees off them
  const bGrid = new Map();                  // building index lookup for "is this point inside a building"
  const BC = 32;
  const house = new Geo(), roofs = new Geo(), shingles = new Geo(), trim = new Geo();
  const geoBy = {}; for (const k of KINDS) geoBy[k] = new Geo();

  const addToBGrid = (bi, f) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    for (let i = Math.floor(x0 / BC); i <= Math.floor(x1 / BC); i++) for (let j = Math.floor(z0 / BC); j <= Math.floor(z1 / BC); j++) {
      const k = i * 100003 + j; let a = bGrid.get(k); if (!a) bGrid.set(k, a = []); a.push(bi);
    }
  };
  const B = world.buildings;
  const insideBuilding = (x, z) => {
    const a = bGrid.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC));
    if (!a) return -1;
    for (const bi of a) {
      const b = B[bi];
      if (pointInRing(x, z, b.p) && !(b.holes || []).some(h => pointInRing(x, z, h))) return bi;
    }
    return -1;
  };

  const onCampusPt = (x, z) => world.campus.some(f => pointInRing(x, z, f));
  const onCampus = onCampusPt;
  // ---- buildings
  const wallRing = (geo, f, y0, y1, col, bay, floor, collide, h) => {
    let u = 0;
    for (let i = 0; i < f.length; i += 2) {
      const j = (i + 2) % f.length;
      const x1 = f[i], z1 = f[i + 1], x2 = f[j], z2 = f[j + 1];
      const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const n = [dz / L, 0, -dx / L];
      const u2 = u + L / bay;
      geo.quad([x1, y0, z1], [x1, y1, z1], [x2, y1, z2], [x2, y0, z2], n,
        [u, y0 / floor], [u, y1 / floor], [u2, y1 / floor], [u2, y0 / floor], col);
      if (collide) walls.add(x1, z1, x2, z2, h);
      u = u2;
    }
  };
  const flatRoof = (geo, b, y, col, uvScale = 6) => {
    const ring = f => { const a = []; for (let i = 0; i < f.length; i += 2) a.push(new THREE.Vector2(f[i], f[i + 1])); return a; };
    const outer = ring(b.p), holes = (b.holes || []).map(ring);
    const all = outer.concat(...holes);
    const tris = THREE.ShapeUtils.triangulateShape(outer, holes);
    for (const [a, c, d] of tris) {
      const A = all[a], C = all[c], D = all[d];
      let p = [[A.x, y, A.y], [C.x, y, C.y], [D.x, y, D.y]];
      const ny = (C.y - A.y) * (D.x - A.x) - (C.x - A.x) * (D.y - A.y);
      if (ny < 0) p = [p[0], p[2], p[1]];
      geo.tri(p[0], p[1], p[2], [0, 1, 0], [p[0][0] / uvScale, p[0][2] / uvScale], [p[1][0] / uvScale, p[1][2] / uvScale], [p[2][0] / uvScale, p[2][2] / uvScale], col);
    }
  };
  const box = (geo, cx, cz, sx, sz, y0, y1, col) => {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    geo.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], [0, 0], [0, 1], [1, 1], [1, 0], col);
    geo.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], col);
    geo.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [0, 0], [1, 0], [1, 1], [0, 1], col);
    geo.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [0, 0], [1, 0], [1, 1], [0, 1], col);
    geo.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [0, 0], [1, 0], [1, 1], [0, 1], col);
  };

  // Ring pushed outward by d metres (mitred corners, clamped), for roof overhangs and cornices.
  const offsetRing = (f, d) => {
    const n = f.length / 2, out = [];
    const nrm = (i) => { const j = (i + 1) % n, dx = f[2 * j] - f[2 * i], dz = f[2 * j + 1] - f[2 * i + 1], L = Math.hypot(dx, dz) || 1; return [dz / L, -dx / L]; };
    for (let i = 0; i < n; i++) {
      const a = nrm((i - 1 + n) % n), b2 = nrm(i);
      let mx = a[0] + b2[0], mz = a[1] + b2[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
      const k = d / Math.max(0.45, mx * b2[0] + mz * b2[1]);
      out.push(f[2 * i] + mx * k, f[2 * i + 1] + mz * k);
    }
    return out;
  };
  // A projecting slab: outer face, underside and top, in the trim material.
  const slab = (f, y0, y1, d, col) => {
    const o = offsetRing(f, d);
    wallRing(trim, o, y0, y1, col, 3, 3, false, 0);
    for (let i = 0; i < f.length; i += 2) {
      const j = (i + 2) % f.length;
      trim.quad([f[i], y0, f[i + 1]], [o[i], y0, o[i + 1]], [o[j], y0, o[j + 1]], [f[j], y0, f[j + 1]], [0, -1, 0], [0, 0], [0, 1], [1, 1], [1, 0], col);
    }
    flatRoof(trim, { p: o }, y1, col);
  };

  for (let bi = 0; bi < B.length; bi++) {
    const b = B[bi], f = b.p, id = b.id % 2147483647;
    const area = ringArea(f);
    addToBGrid(bi, f);
    if (b.t === 'roof' || b.t === 'carport') {          // open canopy: a slab on posts, no walls
      const col = pick(FLAT_ROOFS, id);
      flatRoof(roofs, b, b.h, col);
      continue;
    }
    const housey = HOUSEY.has(b.t) || (b.t === 'yes' && !b.u && area < 220);
    const onUni = !!(b.u || b.n && onCampusPt(f[0], f[1]) || onCampusPt(f[0], f[1]));
    const st = housey ? null : styleFor(b, onUni, T.hash(id), T.hash(id + 5));
    if (st && st.h) b.h = st.h;
    const wallCol = st ? tmpC.set(st.wall).clone() : pick(HOUSE_WALLS, id);
    const o = housey && !b.holes && area > 35 && area < 450 ? obb(f) : null;
    const gable = o && area / o.area > 0.78;
    const roofH = gable ? Math.min(2.6, 0.32 * Math.min(o.a1 - o.a0, o.b1 - o.b0)) : 0;
    const eave = Math.max(2.6, b.h - roofH);
    const geo = housey ? house : geoBy[st.kind];
    const bay = st && st.kind === 'block' ? 24 : 12, floor = housey ? 6.4 : st.kind === 'block' ? eave : 14.4;
    wallRing(geo, f, 0, eave, wallCol, bay, floor, true, b.h);
    for (const h of b.holes || []) wallRing(geo, h, 0, eave, wallCol, bay, floor, true, b.h);
    const fascia = st && st.fascia && !b.holes && area > 120 ? st.fascia : 0;
    if (fascia) slab(f, eave - 0.9, eave + 0.3, fascia, tmpC.set(st.trim).clone());
    if (st && st.cornice && !b.holes) slab(f, eave - 0.55, eave - 0.2, st.cornice, tmpC.set(st.trim).clone());
    if (gable) {
      // ridge along the long side, with a small overhang; gable ends in the wall colour
      let { ux, uz, a0, a1, b0, b1 } = o;
      if (a1 - a0 < b1 - b0) { [ux, uz] = [-uz, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; }
      const ov = 0.35; a0 -= ov; a1 += ov; b0 -= ov; b1 += ov;
      const P = (a, bb, y) => [a * ux - bb * uz, y, a * uz + bb * ux];
      const bm = (b0 + b1) / 2, top = eave + roofH;
      const rc = pick(PITCHED, id + 7);
      const s1 = [P(a0, b0, eave), P(a1, b0, eave), P(a1, bm, top), P(a0, bm, top)];
      const s2 = [P(a1, b1, eave), P(a0, b1, eave), P(a0, bm, top), P(a1, bm, top)];
      for (const s of [s1, s2]) {
        const e1 = [s[1][0] - s[0][0], s[1][1] - s[0][1], s[1][2] - s[0][2]], e2 = [s[3][0] - s[0][0], s[3][1] - s[0][1], s[3][2] - s[0][2]];
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const L = Math.hypot(...n); n = n.map(v => v / L);
        const len = (a1 - a0) / 3, wd = Math.hypot(roofH, (b1 - b0) / 2) / 3;
        if (n[1] < 0) shingles.quad(s[0], s[3], s[2], s[1], n.map(v => -v), [0, 0], [0, wd], [len, wd], [len, 0], rc);
        else shingles.quad(s[0], s[1], s[2], s[3], n, [0, 0], [len, 0], [len, wd], [0, wd], rc);
      }
      for (const [a, sgn] of [[a0 + ov, -1], [a1 - ov, 1]]) {
        const p0 = P(a, b0 + ov, eave), p1 = P(a, b1 - ov, eave), p2 = P(a, bm, top);
        const n = [ux * sgn, 0, uz * sgn];
        const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
        const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
        if (facing > 0) house.tri(p0, p1, p2, n, [0, eave / 6.4], [0.5, eave / 6.4], [0.25, top / 6.4], wallCol);
        else house.tri(p0, p2, p1, n, [0, eave / 6.4], [0.25, top / 6.4], [0.5, eave / 6.4], wallCol);
      }
    } else {
      const rc = pick(FLAT_ROOFS, id + 3);
      flatRoof(roofs, b, eave, rc);
      if (!housey && area > 120 && !fascia) {              // parapet with a coping in the building's trim colour
        const cap = tmpC.set(st.trim).clone();
        wallRing(trim, f, eave, eave + 0.9, cap, 3, 3, false, 0);
        for (const h of b.holes || []) wallRing(trim, h, eave, eave + 0.9, cap, 3, 3, false, 0);
      }
      if (!housey && area > 350) {                       // parapet band and rooftop units
        const n = Math.min(5, Math.floor(area / 900) + 1);
        for (let k = 0; k < n * 3 && k < 15; k++) {
          const o2 = obb(f); if (!o2) break;
          const a = o2.a0 + (o2.a1 - o2.a0) * (0.2 + 0.6 * T.hash(id + k * 13)), bb = o2.b0 + (o2.b1 - o2.b0) * (0.2 + 0.6 * T.hash(id + k * 29));
          const cx = a * o2.ux - bb * o2.uz, cz = a * o2.uz + bb * o2.ux;
          if (!pointInRing(cx, cz, f)) continue;
          const sx = 1.6 + 2.6 * T.hash(id + k * 7), sz = 1.6 + 2.6 * T.hash(id + k * 11);
          box(roofs, cx, cz, sx, sz, eave + (fascia ? 0.3 : 0), eave + (fascia ? 0.3 : 0) + 1.0 + 1.2 * T.hash(id + k), tmpC.set('#c9c7c2').clone());
        }
      }
    }
  }
  progress('Raising the buildings');

  const [hMap, hEm] = T.houseTextures();
  const texFor = { facade: T.facadeTextures, modern: T.modernTextures };
  const styleMats = {};
  for (const k of KINDS) {
    if (!geoBy[k].p.length) continue;
    const [map, em] = texFor[k] ? texFor[k]() : T.styleTextures(k);
    const glassy = k === 'glass' || k === 'modern';
    styleMats[k] = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 0, vertexColors: true, roughness: k === 'glass' ? 0.22 : glassy ? 0.35 : k === 'band' || k === 'classical' || k === 'block' ? 0.75 : 0.82, metalness: k === 'glass' ? 0.4 : glassy ? 0.25 : 0 });
  }
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const houseMat = new THREE.MeshStandardMaterial({ map: hMap, emissiveMap: hEm, emissive: '#ffffff', emissiveIntensity: 0, vertexColors: true, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ map: T.roofTexture(), vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const shingleMat = new THREE.MeshStandardMaterial({ map: T.shingleTexture(), vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const meshes = [];
  for (const [g, m] of [...Object.keys(styleMats).map(k => [geoBy[k], styleMats[k]]), [house, houseMat], [roofs, roofMat], [shingles, shingleMat], [trim, trimMat]]) {
    if (!g.p.length) continue;
    const mesh = new THREE.Mesh(g.build(), m);
    mesh.castShadow = hi; mesh.receiveShadow = true; mesh.renderOrder = 10;
    scene.add(mesh); meshes.push(mesh);
  }

  // ---- ground layers (drawn in order without depth writes, so overlaps never flicker)
  const layer = (geo, mat, order, y) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y; m.renderOrder = order; m.receiveShadow = true;
    mat.depthWrite = false; mat.polygonOffset = true; mat.polygonOffsetFactor = -order; mat.polygonOffsetUnits = -order;
    scene.add(m); return m;
  };
  const polysGeo = (polys, k) => {
    const pos = [], uv = [];
    for (const f of polys) {
      const pts = []; for (let i = 0; i < f.length; i += 2) pts.push(new THREE.Vector2(f[i], f[i + 1]));
      if (pts.length < 3) continue;
      for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) for (const i of t) { pos.push(pts[i].x, 0, pts[i].y); uv.push(pts[i].x / k, pts[i].y / k); }
    }
    for (let i = 0; i < pos.length; i += 9) {            // make every triangle face up
      const ny = (pos[i + 5] - pos[i + 2]) * (pos[i + 6] - pos[i]) - (pos[i + 3] - pos[i]) * (pos[i + 8] - pos[i + 2]);
      if (ny < 0) {
        for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
        const j = (i / 9) * 6; for (let k = 0; k < 2; k++) { const t = uv[j + 2 + k]; uv[j + 2 + k] = uv[j + 4 + k]; uv[j + 4 + k] = t; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    return g;
  };
  const ribbonGeo = (lines, vScale, uAcross) => {
    const pos = [], uv = [], idx = [];
    for (const r of lines) {
      const f = r.p, n = f.length / 2, hw = r.w / 2;
      if (n < 2) continue;
      const base = pos.length / 3;
      let dist = 0;
      for (let i = 0; i < n; i++) {
        const x = f[2 * i], z = f[2 * i + 1];
        const pi = Math.max(0, i - 1), ni = Math.min(n - 1, i + 1);
        let tx = f[2 * ni] - f[2 * pi], tz = f[2 * ni + 1] - f[2 * pi + 1];
        const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        let m = 1;
        if (i > 0 && i < n - 1) {
          let sx = f[2 * i] - f[2 * i - 2], sz = f[2 * i + 1] - f[2 * i - 1]; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
          m = 1 / Math.max(0.5, tx * sx + tz * sz);
        }
        if (i > 0) dist += Math.hypot(x - f[2 * i - 2], z - f[2 * i - 1]);
        const nx = -tz * hw * m, nz = tx * hw * m;
        pos.push(x + nx, 0, z + nz, x - nx, 0, z - nz);
        const ua = uAcross ? r.w / uAcross : 1;
        uv.push(0, dist / vScale, ua, dist / vScale);
        if (i > 0) { const a = base + 2 * (i - 1); idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const nn = new Float32Array(pos.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    g.setIndex(idx);
    return g;
  };
  const A = world.areas;
  const dbl = { side: THREE.FrontSide };
  layer(polysGeo([...A.grass, ...A.park], 22), new THREE.MeshStandardMaterial({ map: T.grassTexture('#6c9440'), roughness: 1, ...dbl }), 1, 0.01);
  layer(polysGeo(world.campus, 22), new THREE.MeshStandardMaterial({ map: T.grassTexture('#6a9140'), roughness: 1, ...dbl }), 0, 0.005);
  layer(polysGeo(A.pitch, 12), new THREE.MeshStandardMaterial({ map: T.pitchTexture(), roughness: 0.95, ...dbl }), 2, 0.02);
  const parkTex = T.parkingTexture();
  layer(polysGeo(A.parking, 1), new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.9, ...dbl }), 3, 0.03).geometry.attributes.uv.array.forEach((v, i, arr) => { arr[i] = i % 2 ? v / 5.5 : v / 2.75; });
  layer(polysGeo(A.plaza, 3), new THREE.MeshStandardMaterial({ map: T.concreteTexture('#d2cabb'), roughness: 0.9, ...dbl }), 4, 0.04);
  layer(polysGeo(A.water, 6), new THREE.MeshStandardMaterial({ map: T.waterTexture(), roughness: 0.12, metalness: 0.1, ...dbl }), 4, 0.04);
  const paths = world.paths;
  layer(ribbonGeo(paths, 3, 3), new THREE.MeshStandardMaterial({ map: T.concreteTexture(), roughness: 0.9, ...dbl }), 5, 0.05);
  const marked = world.roads.filter(r => r.w >= 8), unmarked = world.roads.filter(r => r.w < 8);
  layer(ribbonGeo(unmarked, 12, 0), new THREE.MeshStandardMaterial({ map: T.roadTexture(false), roughness: 0.92, ...dbl }), 6, 0.06);
  layer(ribbonGeo(marked, 12, 0), new THREE.MeshStandardMaterial({ map: T.roadTexture(true), roughness: 0.92, ...dbl }), 7, 0.07);
  for (const r of world.roads) for (let i = 0; i + 3 < r.p.length; i += 2) roadGrid.add(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], 0, r.w);
  for (const r of paths) for (let i = 0; i + 3 < r.p.length; i += 2) roadGrid.add(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], 0, r.w);
  progress('Paving the roads and sidewalks');

  // ---- trees: the mapped ones, plus lawns, campus walks and front yards
  const trees = [];
  const free = (x, z, roadPad = 1.6) => insideBuilding(x, z) < 0 && walls.clearance(x, z, 3) > 2.2 && roadGrid.clearance(x, z, roadPad + 0.5) >= roadPad;
  for (const [x, z] of world.trees) trees.push([x, z, 1]);
  let s = 1;
  const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const cap = hi ? 7000 : 2600;
  for (const f of [...A.park, ...A.grass, ...world.campus]) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    const isCampus = world.campus.includes(f);
    const n = Math.min(isCampus ? 700 : 260, Math.abs(ringArea(f)) / (isCampus ? 1300 : 340));
    for (let k = 0; k < n * 2 && trees.length < cap; k++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (pointInRing(x, z, f) && free(x, z, isCampus ? 3.2 : 2.2)) trees.push([x, z, R()]);
    }
  }
  for (const b of B) {
    if (trees.length >= cap) break;
    if (b.t !== 'house' || R() > 0.65) continue;
    const f = b.p; let cx = 0, cz = 0; for (let i = 0; i < f.length; i += 2) { cx += f[i]; cz += f[i + 1]; } cx /= f.length / 2; cz /= f.length / 2;
    const a = R() * 6.283, d = 7 + R() * 5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (free(x, z, 1.2)) trees.push([x, z, R()]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 7); trunkGeo.translate(0, 0.5, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  const pa = crownGeo.attributes.position;           // lumpy crowns
  for (let i = 0; i < pa.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pa, i); const k = 1 + 0.13 * Math.sin(v.x * 5.1) * Math.cos(v.y * 4.3 + v.z * 3.7); pa.setXYZ(i, v.x * k, v.y * k * 0.82, v.z * k); }
  crownGeo.computeVertexNormals();
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ map: T.barkTexture(), roughness: 1 }), trees.length);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ map: T.leafTexture(), roughness: 0.95 }), trees.length * 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const greens = ['#3f5f2a', '#4a6a2e', '#365325', '#567532', '#2f4a22', '#5d7a3a'].map(c => new THREE.Color(c));
  trees.forEach(([x, z, r], i) => {
    const h = 2.3 + r * 1.9, cr = 1.7 + r * 1.7;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r * 40);
    m4.compose(ps.set(x, 0, z), q, sc.set(1 + r * 0.4, h + 0.8, 1 + r * 0.4)); trunks.setMatrixAt(i, m4);
    m4.compose(ps.set(x, h + cr * 0.55, z), q, sc.set(cr, cr, cr)); crowns.setMatrixAt(2 * i, m4);
    m4.compose(ps.set(x + cr * 0.45 * Math.cos(r * 9), h + cr * 0.9, z + cr * 0.45 * Math.sin(r * 9)), q, sc.set(cr * 0.68, cr * 0.68, cr * 0.68)); crowns.setMatrixAt(2 * i + 1, m4);
    const g = greens[Math.floor(T.hash(i + 99) * greens.length)];
    crowns.setColorAt(2 * i, g); crowns.setColorAt(2 * i + 1, tmpC.copy(g).offsetHSL(0, 0, 0.04));
    for (const [ax, az, bx, bz] of [[-.3, -.3, .3, -.3], [.3, -.3, .3, .3], [.3, .3, -.3, .3], [-.3, .3, -.3, -.3]]) walls.add(x + ax, z + az, x + bx, z + bz, h);
  });
  for (const m of [trunks, crowns]) { m.castShadow = hi; m.receiveShadow = true; m.renderOrder = 10; m.computeBoundingSphere(); scene.add(m); }
  progress('Planting the trees');

  // ---- street lamps (glow at night)
  const lamps = [];
  const placeAlong = (r, every, off) => {
    let acc = every * 0.5;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], x2 = r.p[i + 2], z2 = r.p[i + 3], L = Math.hypot(x2 - x1, z2 - z1);
      while (acc < L) {
        const t = acc / L, nx = -(z2 - z1) / L, nz = (x2 - x1) / L, side = lamps.length % 2 ? 1 : -1;
        const x = x1 + (x2 - x1) * t + nx * off * side, z = z1 + (z2 - z1) * t + nz * off * side;
        // never on a walkway, road or plaza: only on the grass or verge beside it
        if (insideBuilding(x, z) < 0 && roadGrid.clearance(x, z, 2) > 0.6 && !A.plaza.some(f => pointInRing(x, z, f)) && !lamps.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 8)) lamps.push([x, z]);
        acc += every;
      }
      acc -= L;
    }
  };
  for (const r of world.roads) if (r.w >= 8) placeAlong(r, 36, r.w / 2 + 1.2);
  for (const r of paths) { const m = Math.floor(r.p.length / 4) * 2; if (r.k === 'footway' && onCampusPt(r.p[m], r.p[m + 1])) placeAlong(r, 30, r.w / 2 + 0.6); }
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 5, 6); poleGeo.translate(0, 2.5, 0);
  const headGeo = new THREE.SphereGeometry(0.28, 10, 8); headGeo.translate(0, 5.05, 0);
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#2c2f33', roughness: 0.6, metalness: 0.4 }), lamps.length);
  const headMat = new THREE.MeshStandardMaterial({ color: '#f2efe6', emissive: '#ffcf8a', emissiveIntensity: 0 });
  const heads = new THREE.InstancedMesh(headGeo, headMat, lamps.length);
  const poolGeo = new THREE.PlaneGeometry(14, 14); poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: T.softDot(), color: '#ffb866', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
  lamps.forEach(([x, z], i) => {
    m4.makeTranslation(x, 0, z); poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
    m4.makeTranslation(x, 0.15, z); pools.setMatrixAt(i, m4);
    walls.add(x - 0.12, z, x + 0.12, z, 5);
  });
  poles.castShadow = hi; pools.renderOrder = 9; pools.visible = false;
  for (const m of [poles, heads, pools]) { m.computeBoundingSphere(); scene.add(m); }
  const setNight = (on) => {
    for (const k in styleMats) styleMats[k].emissiveIntensity = on ? (k === 'glass' || k === 'modern' ? 1.2 : 1.1) : 0; houseMat.emissiveIntensity = on ? 0.9 : 0;
    headMat.emissiveIntensity = on ? 3 : 0; pools.visible = on; poolMat.opacity = on ? 0.85 : 0;
  };

  // world edge
  const [bx0, bz0, bx1, bz1] = world.meta.bounds.map((v, i) => v + (i < 2 ? 25 : -25));
  walls.add(bx0, bz0, bx1, bz0, 0); walls.add(bx1, bz0, bx1, bz1, 0); walls.add(bx1, bz1, bx0, bz1, 0); walls.add(bx0, bz1, bx0, bz0, 0);

  const named = world.pois.filter(p => p.k === 'building').map(p => ({ ...p, h: B[p.b].h, campus: !!B[p.b].u || onCampus(p.x, p.z) }));
  return { walls, roads: roadGrid, insideBuilding, onCampus, named, trees: trees.length, lamps: lamps.length, meshes, setNight, bounds: [bx0, bz0, bx1, bz1] };
}
