// Walking routes over the real sidewalks and streets. OpenStreetMap ways share nodes where
// they meet, and shared nodes project to identical coordinates, so joining points by position
// rebuilds the network. A* finds the shortest walk; streets cost a little more than sidewalks.
export class WalkGraph {
  constructor(world, blocked = () => false) {
    this.x = []; this.z = []; this.adj = [];
    const ids = new Map();
    const node = (x, z) => {
      const k = x.toFixed(1) + ',' + z.toFixed(1);
      let id = ids.get(k);
      if (id === undefined) { id = this.x.length; ids.set(k, id); this.x.push(x); this.z.push(z); this.adj.push([]); }
      return id;
    };
    const addLine = (p, cost) => {
      let prev = node(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) {
        const cur = node(p[i], p[i + 1]);
        const raw = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), L = raw * cost;
        let open = true;                        // skip stretches that run through a building
        for (let k = 1, n = Math.max(2, Math.ceil(raw / 1.5)); k < n && open; k++)
          if (blocked(p[i - 2] + (p[i] - p[i - 2]) * k / n, p[i - 1] + (p[i + 1] - p[i - 1]) * k / n)) open = false;
        if (cur !== prev && open) {
          // split long stretches into pieces of 6 m or less, so the nearest network point is never far behind you
          const pieces = Math.max(1, Math.ceil(raw / 6));
          let a = prev;
          for (let k = 1; k <= pieces; k++) {
            const b = k === pieces ? cur : node(p[i - 2] + (p[i] - p[i - 2]) * k / pieces, p[i - 1] + (p[i + 1] - p[i - 1]) * k / pieces);
            this.adj[a].push(b, L / pieces); this.adj[b].push(a, L / pieces); a = b;
          }
        }
        prev = cur;
      }
    };
    for (const r of world.paths) addLine(r.p, 1);
    for (const r of world.roads) addLine(r.p, r.k === 'primary' || r.k === 'secondary' ? 1.6 : 1.25);
    // keep only the biggest connected network, so every start and goal can reach each other
    const comp = new Int32Array(this.x.length).fill(-1); let bestC = -1, bestN = 0;
    for (let s0 = 0, c = 0; s0 < this.x.length; s0++) {
      if (comp[s0] >= 0) continue;
      let n = 0; const stack = [s0]; comp[s0] = c;
      while (stack.length) { const u = stack.pop(); n++; const a = this.adj[u]; for (let k = 0; k < a.length; k += 2) if (comp[a[k]] < 0) { comp[a[k]] = c; stack.push(a[k]); } }
      if (n > bestN) { bestN = n; bestC = c; }
      c++;
    }
    this.size = bestN;
    this.cell = 25; this.grid = new Map();
    for (let i = 0; i < this.x.length; i++) {
      if (comp[i] !== bestC) continue;
      const k = Math.floor(this.x[i] / this.cell) * 100003 + Math.floor(this.z[i] / this.cell);
      let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(i);
    }
  }
  nearest(x, z, maxR = 150) {
    let best = -1, bd = Infinity;
    for (let r = 1; r * this.cell <= maxR + this.cell; r++) {
      const ci = Math.floor(x / this.cell), cj = Math.floor(z / this.cell);
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        const a = this.grid.get(i * 100003 + j); if (!a) continue;
        for (const id of a) { const d = Math.hypot(this.x[id] - x, this.z[id] - z); if (d < bd) { bd = d; best = id; } }
      }
      if (best >= 0 && bd < r * this.cell) break;
    }
    return best;
  }
  // Shortest walk from (ax, az) to the nearest network point to any of the target points.
  route(ax, az, targets) {
    const s = this.nearest(ax, az);
    const goals = new Set(targets.map(([x, z]) => this.nearest(x, z, 80)).filter(i => i >= 0));
    if (s < 0 || !goals.size) return null;
    const gx = targets.reduce((a, t) => a + t[0], 0) / targets.length, gz = targets.reduce((a, t) => a + t[1], 0) / targets.length;
    const N = this.x.length, g = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [];   // binary heap of [f, id]
    const push = (f, id) => { heap.push([f, id]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const h = (i) => Math.max(0, Math.hypot(this.x[i] - gx, this.z[i] - gz) - 60);
    g[s] = 0; push(h(s), s);
    let end = -1;
    while (heap.length) {
      const [, u] = pop();
      if (closed[u]) continue; closed[u] = 1;
      if (goals.has(u)) { end = u; break; }
      const a = this.adj[u];
      for (let k = 0; k < a.length; k += 2) {
        const v = a[k], ng = g[u] + a[k + 1];
        if (ng < g[v]) { g[v] = ng; from[v] = u; push(ng + h(v), v); }
      }
    }
    if (end < 0) return null;
    const pts = [];
    for (let v = end; v >= 0; v = from[v]) pts.push(this.x[v], this.z[v]);
    const out = [ax, az];
    for (let i = pts.length - 2; i >= 0; i -= 2) out.push(pts[i], pts[i + 1]);
    let len = 0; for (let i = 2; i < out.length; i += 2) len += Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]);
    return { pts: out, len, end: [this.x[end], this.z[end]] };
  }
}
