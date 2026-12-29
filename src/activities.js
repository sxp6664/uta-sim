// Activities: the First-day challenge, errands (two or three stops in order) and Mav Run, a timed
// race through gates around the campus core. Best times are kept in the browser.
import * as THREE from 'three';

export const ERRANDS = [
  { id: 'coffee', title: 'Coffee run', blurb: 'Grab a coffee, then make your class in ERB.', stops: ['Starbucks', 'Engineering Research Building'] },
  { id: 'print', title: 'Print and submit', blurb: 'Print your paper at the Library, hand it in at Nedderman Hall.', stops: ['UTA University Library', 'Nedderman Hall'] },
  { id: 'gym', title: 'After-class workout', blurb: 'Work out at the MAC, then refuel at the University Center.', stops: ['Maverick Activities Center', 'EH Hereford University Center'] },
  { id: 'books', title: 'Bookstore run', blurb: 'Pick up your textbooks, then drop them off at Kalpana Chawla Hall.', stops: ['UTA Bookstore', 'Kalpana Chawla Hall'] },
  { id: 'game', title: 'Game night', blurb: 'Meet friends at the University Center and head to College Park Center.', stops: ['EH Hereford University Center', 'College Park Center'] },
  { id: 'science', title: 'Science tour', blurb: 'Visit three science buildings in order.', stops: ['Science Hall', 'Life Science Building', 'Chemistry & Physics Building'] },
  { id: 'health', title: 'Feeling sick', blurb: 'Stop by the Health Center, then go to class in the Fine Arts Building.', stops: ['Health Center', 'Fine Arts Building'] },
];
const CHALLENGE = ['UTA University Library', 'EH Hereford University Center', 'Engineering Research Building', 'Maverick Activities Center', 'College Park Center'];
const SHORT = { 'UTA University Library': 'Central Library', 'EH Hereford University Center': 'University Center', 'Engineering Research Building': 'ERB' };
const RUN_LOOP = ['EH Hereford University Center', 'UTA University Library', 'Science Hall', 'Nedderman Hall', 'Engineering Research Building', 'EH Hereford University Center'];

export function createActivities(api) {
  let act = null;
  const best = (id) => { try { return Number(localStorage.getItem('uta-sim-best-' + id)) || null; } catch (e) { return null; } };
  const saveBest = (id, t) => { try { localStorage.setItem('uta-sim-best-' + id, String(t)); } catch (e) { /* storage unavailable */ } };
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const stopAt = (p) => {
    let bestN = null, bd = Infinity;
    for (const [tx, tz] of p.targets) { const n = api.graph.nearest(tx, tz, 60); if (n < 0) continue; const d = Math.hypot(api.graph.x[n] - tx, api.graph.z[n] - tz); if (d < bd) { bd = d; bestN = n; } }
    if (bestN === null) bestN = api.graph.nearest(p.x, p.z, 200);
    return { x: api.graph.x[bestN], z: api.graph.z[bestN] };
  };
  const gateMesh = () => {
    const g = new THREE.Group(), o = new THREE.MeshStandardMaterial({ color: '#f58025', emissive: '#f58025', emissiveIntensity: 0.4 }), b = new THREE.MeshStandardMaterial({ color: '#0064b1', emissive: '#0064b1', emissiveIntensity: 0.3, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 10), o); p.position.set(s * 2.2, 1.7, 0); g.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, 0.08), b); top.position.y = 3.3; g.add(top);
    return g;
  };

  function start(def) {
    stop(false);
    const stops = [];
    if (def.kind === 'run') {
      // build the loop from walking routes between the landmarks, then put a gate every 70 m
      let pts = [];
      for (let i = 0; i + 1 < RUN_LOOP.length; i++) {
        const a = api.places.find(p => p.name === RUN_LOOP[i]), b = api.places.find(p => p.name === RUN_LOOP[i + 1]);
        if (!a || !b) continue;
        const sa = stopAt(a), r = api.graph.route(sa.x, sa.z, b.targets);
        if (r) pts = pts.concat(r.pts);
      }
      let acc = 0;
      for (let i = 2; i < pts.length; i += 2) {
        const L = Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); acc += L;
        if (acc >= 70) { acc = 0; stops.push({ x: pts[i], z: pts[i + 1], name: 'Gate ' + (stops.length + 1), yaw: Math.atan2(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]), gate: true }); }
      }
      if (!stops.length) { api.toast('Could not lay out the run from here'); return; }
      api.teleport(pts[0], pts[1], stops[0].x, stops[0].z);
    } else {
      for (const name of def.stops) {
        const p = api.places.find(q => q.name === name); if (!p) continue;
        const s = stopAt(p); stops.push({ x: s.x, z: s.z, name: SHORT[name] || name, place: p });
      }
    }
    for (const s of stops) {
      if (s.gate) { s.mesh = gateMesh(); s.mesh.position.set(s.x, 0, s.z); s.mesh.rotation.y = s.yaw; }
      else { s.mesh = api.makeBeacon(def.anyOrder ? '#2f8cff' : '#f58025'); s.mesh.position.set(s.x, 0, s.z); }
      s.mesh.visible = def.anyOrder || s === stops[0] || s.gate; api.scene.add(s.mesh);
    }
    act = { def, stops, i: 0, time: 0, got: 0 };
    api.hud(true); next();
    api.toast(def.kind === 'run' ? 'Mav Run: pass every gate as fast as you can. Go!' : def.blurb || 'Visit all the stops');
  }
  function next() {
    const left = act.stops.filter(s => !s.done);
    if (!left.length) return;
    let s = left[0];
    if (act.def.anyOrder) s = [...left].sort((a, b) => Math.hypot(a.x - api.pos.x, a.z - api.pos.z) - Math.hypot(b.x - api.pos.x, b.z - api.pos.z))[0];
    act.target = s;
    for (const t of act.stops) if (!act.def.anyOrder && !t.gate) t.mesh.visible = t === s && !t.done;
    api.guide({ name: s.name, x: s.x, z: s.z, r: 3, targets: [[s.x, s.z]] }, true);
  }
  function update(dt) {
    if (!act) return;
    act.time += dt;
    const s = act.target, r = s && s.gate ? 4.5 : 5.5;
    if (s && Math.hypot(s.x - api.pos.x, s.z - api.pos.z) < r) {
      s.done = true; s.mesh.visible = false; act.got++;
      api.sfx.chime();
      if (act.got === act.stops.length) return finish();
      if (!s.gate) api.toast(`${s.name} ✓  (${act.got} of ${act.stops.length})`);
      next();
    }
    api.hudText(`${act.def.title} · ${act.got}/${act.stops.length} · ${fmt(act.time)}`);
  }
  function finish() {
    const { def, time } = act; const prev = best(def.id);
    if (!prev || time < prev) saveBest(def.id, time);
    stop(false); api.sfx.done();
    api.done(def.title, fmt(time), prev && prev < time ? `Your best: ${fmt(prev)}` : prev ? 'New best time!' : 'Your first finish!');
  }
  function stop(clear = true) {
    if (!act) return;
    for (const s of act.stops) api.scene.remove(s.mesh);
    act = null; api.hud(false); if (clear) api.clearRoute(); else api.clearRoute();
  }
  const list = () => [
    { id: 'challenge', title: 'First-day challenge', blurb: 'Visit five landmarks in any order, against the clock.', kind: 'challenge', anyOrder: true, stops: CHALLENGE },
    { id: 'mavrun', title: 'Mav Run', blurb: 'Race through the gates around the campus core. Riding allowed.', kind: 'run' },
    ...ERRANDS.map(e => ({ ...e, kind: 'errand' })),
  ].map(d => ({ ...d, best: best(d.id) ? fmt(best(d.id)) : null }));
  return { start, stop, update, list, get active() { return !!act; }, byId: (id) => list().find(d => d.id === id) };
}
