// A uniform grid of 2D line segments in the ground plane (x, z), for walking collisions,
// keeping the camera out of buildings, and keeping trees off roads.
export class SegGrid {
  constructor(cell = 16) { this.cell = cell; this.cells = new Map(); this.seg = []; }
  key(i, j) { return i * 100003 + j; }
  add(x1, z1, x2, z2, h = 0, w = 0) {
    const id = this.seg.length;
    this.seg.push([x1, z1, x2, z2, h, w]);
    const c = this.cell, pad = w / 2;
    const i0 = Math.floor((Math.min(x1, x2) - pad) / c), i1 = Math.floor((Math.max(x1, x2) + pad) / c);
    const j0 = Math.floor((Math.min(z1, z2) - pad) / c), j1 = Math.floor((Math.max(z1, z2) + pad) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j);
      let a = this.cells.get(k); if (!a) { a = []; this.cells.set(k, a); }
      a.push(id);
    }
  }
  near(x, z, r, out = new Set()) {
    const c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        const a = this.cells.get(this.key(i, j)); if (a) for (const id of a) out.add(id);
      }
    return out;
  }
  // Push a circle out of every segment it overlaps. Returns the corrected [x, z].
  resolve(x, z, r, above = -Infinity) {
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const id of this.near(x, z, r + 1)) {
        const [x1, z1, x2, z2, h] = this.seg[id];
        if (h > 0 && h < above) continue;            // a drone flying over it
        const dx = x2 - x1, dz = z2 - z1, L2 = dx * dx + dz * dz || 1;
        let t = ((x - x1) * dx + (z - z1) * dz) / L2; t = Math.max(0, Math.min(1, t));
        const px = x1 + t * dx, pz = z1 + t * dz;
        const ex = x - px, ez = z - pz, d = Math.hypot(ex, ez);
        if (d < r) {
          if (d > 1e-5) { x = px + ex / d * r; z = pz + ez / d * r; }
          else { const nl = Math.hypot(dx, dz) || 1; x = px - dz / nl * r; z = pz + dx / nl * r; }
          moved = true;
        }
      }
      if (!moved) break;
    }
    return [x, z];
  }
  // Distance from a point to the nearest segment edge (minus its half width), up to r.
  clearance(x, z, r) {
    let best = r;
    for (const id of this.near(x, z, r)) {
      const [x1, z1, x2, z2, , w] = this.seg[id];
      const dx = x2 - x1, dz = z2 - z1, L2 = dx * dx + dz * dz || 1;
      let t = ((x - x1) * dx + (z - z1) * dz) / L2; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - x1 - t * dx, z - z1 - t * dz) - w / 2;
      if (d < best) best = d;
    }
    return best;
  }
  // First hit along the segment a -> b against walls taller than the line's height there.
  // ay, by are the heights at a and b. Returns the hit fraction in 0..1, or 1 if clear.
  firstHit(ax, az, ay, bx, bz, by) {
    const ids = new Set();
    const len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / (this.cell * 0.5)));
    for (let s = 0; s <= steps; s++) this.near(ax + (bx - ax) * s / steps, az + (bz - az) * s / steps, 2, ids);
    let best = 1;
    const rx = bx - ax, rz = bz - az;
    for (const id of ids) {
      const [x1, z1, x2, z2, h] = this.seg[id];
      const sx = x2 - x1, sz = z2 - z1, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((x1 - ax) * sz - (z1 - az) * sx) / den;
      const u = ((x1 - ax) * rz - (z1 - az) * rx) / den;
      if (t >= 0 && t < best && u >= 0 && u <= 1 && h > ay + (by - ay) * t) best = t;
    }
    return best;
  }
}

export function pointInRing(x, z, f) {
  let inside = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
