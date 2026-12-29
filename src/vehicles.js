// Ways to get around campus: walking, a bike, an e-scooter, a golf cart and a horse.
// Every model is built from simple shapes in code; forward is +z.
import * as THREE from 'three';

const std = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function tube(parent, a, b, r, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  m.castShadow = true; parent.add(m); return m;
}
function add(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m;
}
function wheel(parent, r, w, x, y, z, rimColor = '#c9ccd1') {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  add(g, new THREE.TorusGeometry(r, w, 8, 24), std('#1c1d1f', 0.9), 0, 0, 0, 0, Math.PI / 2, 0);
  const rim = std(rimColor, 0.4, 0.6);
  for (let k = 0; k < 3; k++) add(g, new THREE.BoxGeometry(0.01, r * 1.9, 0.012), rim, 0, 0, 0, k * Math.PI / 3, 0, 0);
  return g;
}

function makeBike() {
  const g = new THREE.Group(), frame = std('#f58025', 0.45, 0.3), dark = std('#2a2b2e', 0.5, 0.4);
  const wheels = [wheel(g, 0.34, 0.03, 0, 0.36, -0.52), wheel(g, 0.34, 0.03, 0, 0.36, 0.55)];
  tube(g, [0, 0.36, -0.52], [0, 0.42, 0.05], 0.025, frame);   // chain stay
  tube(g, [0, 0.42, 0.05], [0, 0.98, -0.12], 0.028, frame);   // seat tube
  tube(g, [0, 0.36, -0.52], [0, 0.95, -0.15], 0.022, frame);  // seat stay
  tube(g, [0, 0.42, 0.05], [0, 0.98, 0.42], 0.03, frame);     // down tube
  tube(g, [0, 0.95, -0.12], [0, 0.98, 0.42], 0.028, frame);   // top tube
  tube(g, [0, 0.36, 0.55], [0, 1.1, 0.44], 0.025, dark);      // fork
  tube(g, [-0.28, 1.12, 0.44], [0.28, 1.12, 0.44], 0.02, dark);
  add(g, new THREE.BoxGeometry(0.16, 0.05, 0.26), dark, 0, 1.0, -0.15);
  const crank = new THREE.Group(); crank.position.set(0, 0.42, 0.05); g.add(crank);
  add(crank, new THREE.BoxGeometry(0.3, 0.03, 0.03), dark, 0, 0, 0);
  return { group: g, wheels, crank, seat: [0, 0.98, -0.18] };
}
function makeScooter() {
  const g = new THREE.Group(), body = std('#2b2e33', 0.5, 0.3), accent = std('#5fd15f', 0.4);
  const wheels = [wheel(g, 0.11, 0.035, 0, 0.11, -0.42, '#666'), wheel(g, 0.11, 0.035, 0, 0.11, 0.46, '#666')];
  add(g, new THREE.BoxGeometry(0.17, 0.06, 0.86), body, 0, 0.16, 0);
  add(g, new THREE.BoxGeometry(0.175, 0.02, 0.6), accent, 0, 0.2, -0.05);
  tube(g, [0, 0.16, 0.42], [0, 1.1, 0.48], 0.025, body);
  tube(g, [-0.24, 1.1, 0.48], [0.24, 1.1, 0.48], 0.02, body);
  return { group: g, wheels, seat: [0, 0.19, -0.05] };
}
function makeCart() {
  const g = new THREE.Group(), blue = std('#0064b1', 0.45, 0.1), white = std('#f2f2ee', 0.5), dark = std('#26282b', 0.7), orange = std('#f58025', 0.5);
  const wheels = [];
  for (const [x, z] of [[-0.58, -0.85], [0.58, -0.85], [-0.58, 0.9], [0.58, 0.9]]) {
    const w = new THREE.Group(); w.position.set(x, 0.26, z); g.add(w);
    add(w, new THREE.CylinderGeometry(0.26, 0.26, 0.2, 16), dark, 0, 0, 0, 0, 0, Math.PI / 2);
    add(w, new THREE.CylinderGeometry(0.14, 0.14, 0.21, 12), white, 0, 0, 0, 0, 0, Math.PI / 2);
    wheels.push(w);
  }
  add(g, new THREE.BoxGeometry(1.25, 0.32, 2.5), blue, 0, 0.5, 0);                 // chassis
  add(g, new THREE.BoxGeometry(1.26, 0.06, 2.51), orange, 0, 0.62, 0);             // stripe
  add(g, new THREE.BoxGeometry(1.2, 0.42, 0.7), blue, 0, 0.82, 1.0, -0.25, 0, 0); // hood
  add(g, new THREE.BoxGeometry(1.15, 0.14, 0.62), white, 0, 0.78, -0.15);          // seat
  add(g, new THREE.BoxGeometry(1.15, 0.5, 0.12), white, 0, 1.05, -0.5);            // backrest
  add(g, new THREE.BoxGeometry(1.0, 0.25, 0.6), dark, 0, 0.75, -0.95);             // bag rack
  for (const [x, z] of [[-0.56, -0.55], [0.56, -0.55], [-0.56, 0.62], [0.56, 0.62]]) tube(g, [x, 0.66, z], [x, 1.95, z * 0.95], 0.03, dark);
  add(g, new THREE.BoxGeometry(1.35, 0.07, 1.6), white, 0, 1.97, 0.03);            // roof
  add(g, new THREE.TorusGeometry(0.17, 0.025, 6, 18), dark, -0.3, 1.12, 0.48, -1.0, 0, 0);   // wheel
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc4d8', roughness: 0.1, transparent: true, opacity: 0.35 });
  add(g, new THREE.BoxGeometry(1.15, 0.75, 0.03), glass, 0, 1.52, 0.66, -0.12, 0, 0);
  return { group: g, wheels, seat: [-0.3, 0.86, -0.18], wide: true };
}
function makeHorse() {
  const g = new THREE.Group(), coat = std('#7a4a2a', 0.75), darkC = std('#2a1a10', 0.8), saddleM = std('#3a2414', 0.6), hoofM = std('#1b1410', 0.6);
  const body = add(g, new THREE.SphereGeometry(1, 18, 12), coat, 0, 1.35, 0); body.scale.set(0.42, 0.48, 1.0);
  const chest = add(g, new THREE.SphereGeometry(1, 14, 10), coat, 0, 1.42, 0.72); chest.scale.set(0.38, 0.44, 0.38);
  const neck = new THREE.Group(); neck.position.set(0, 1.55, 0.85); g.add(neck);
  const nk = add(neck, new THREE.CylinderGeometry(0.16, 0.26, 0.85, 12), coat, 0, 0.32, 0.18, 0.55, 0, 0);
  void nk;
  const head = new THREE.Group(); head.position.set(0, 0.68, 0.45); neck.add(head);
  add(head, new THREE.BoxGeometry(0.22, 0.24, 0.5), coat, 0, -0.05, 0.18, 0.55, 0, 0);
  add(head, new THREE.BoxGeometry(0.17, 0.15, 0.2), darkC, 0, -0.22, 0.42, 0.55, 0, 0);
  for (const s of [-1, 1]) add(head, new THREE.ConeGeometry(0.04, 0.14, 6), coat, 0.07 * s, 0.13, -0.02);
  for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.025, 6, 5), std('#0b0806', 0.3), 0.11 * s, 0.0, 0.12);
  const mane = add(neck, new THREE.BoxGeometry(0.06, 0.8, 0.14), darkC, 0, 0.36, 0.05, 0.55, 0, 0); void mane;
  const tail = new THREE.Group(); tail.position.set(0, 1.55, -0.95); g.add(tail);
  add(tail, new THREE.CylinderGeometry(0.05, 0.11, 0.8, 8), darkC, 0, -0.35, -0.12, -0.35, 0, 0);
  add(g, new THREE.BoxGeometry(0.62, 0.08, 0.62), saddleM, 0, 1.84, 0.05);
  add(g, new THREE.BoxGeometry(0.66, 0.02, 0.5), std('#0064b1', 0.7), 0, 1.8, 0.05);   // saddle blanket
  const legs = [];
  for (const [x, z, front] of [[-0.2, 0.68, 1], [0.2, 0.68, 1], [-0.2, -0.68, 0], [0.2, -0.68, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x, 1.15, z); g.add(hip);
    add(hip, new THREE.CylinderGeometry(0.075, 0.1, 0.56, 8), coat, 0, -0.28, 0);
    const knee = new THREE.Group(); knee.position.y = -0.56; hip.add(knee);
    add(knee, new THREE.CylinderGeometry(0.045, 0.06, 0.5, 8), coat, 0, -0.25, 0);
    add(knee, new THREE.CylinderGeometry(0.07, 0.08, 0.08, 10), hoofM, 0, -0.52, 0.02);
    legs.push({ hip, knee, front, side: x > 0 ? 1 : -1 });
  }
  return { group: g, legs, neck, tail, seat: [0, 1.88, 0.02] };
}

function makeDrone() {
  const g = new THREE.Group(), body = std('#e9eaec', 0.4, 0.2), dark = std('#22252a', 0.5, 0.3), acc = std('#f58025', 0.4);
  add(g, new THREE.BoxGeometry(0.26, 0.09, 0.34), body, 0, 0, 0);
  add(g, new THREE.BoxGeometry(0.12, 0.06, 0.06), dark, 0, -0.03, 0.18);                 // camera gimbal
  const props = [];
  for (const [x, z] of [[-0.24, 0.24], [0.24, 0.24], [-0.24, -0.24], [0.24, -0.24]]) {
    tube(g, [0, 0, 0], [x, 0.01, z], 0.018, dark);
    add(g, new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10), dark, x, 0.03, z);
    const p = new THREE.Group(); p.position.set(x, 0.065, z); g.add(p);
    add(p, new THREE.BoxGeometry(0.34, 0.006, 0.035), z > 0 ? acc : dark, 0, 0, 0);
    props.push(p);
    for (const lz of [0.0]) add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.07, 6), dark, x * 0.6, -0.07, z * 0.6 + lz);
  }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshStandardMaterial({ color: '#30ff70', emissive: '#30ff70', emissiveIntensity: 2 }));
  led.position.set(0, 0.02, -0.18); g.add(led);
  const remote = new THREE.Group();
  add(remote, new THREE.BoxGeometry(0.2, 0.03, 0.11), dark, 0, 0, 0);
  for (const s2 of [-1, 1]) add(remote, new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), body, 0.055 * s2, 0.03, 0);
  return { group: g, props, remote, seat: [0, 0, 0] };
}

export const MODES = {
  walk: { label: 'Walk', key: '1', r: 0.35, cam: 7.5 },
  bike: { label: 'Bike', key: '2', r: 0.5, cam: 8.5, max: 8.5, boost: 11, accel: 3.5, turn: 2.0, rev: 1.5, make: makeBike },
  scooter: { label: 'E-scooter', key: '3', r: 0.4, cam: 7.5, max: 7, boost: 7, accel: 3.2, turn: 2.2, rev: 1, make: makeScooter },
  cart: { label: 'Golf cart', key: '4', r: 1.15, cam: 10.5, max: 7.5, boost: 8.5, accel: 2.4, turn: 1.25, rev: 3, make: makeCart },
  horse: { label: 'Horse', key: '5', r: 0.8, cam: 9.5, max: 9, boost: 16, accel: 6, turn: 1.9, rev: 1.5, make: makeHorse },
  drone: { label: 'Drone', key: '6', r: 0.35, cam: 5, max: 12, boost: 18, accel: 6, turn: 1.9, make: makeDrone, flying: true },
};

// Pose the rider for each vehicle (after the person's own pose() call).
export function poseRider(p, mode, v, t) {
  const sp = Math.abs(v.speed);
  if (mode === 'scooter') {
    p.pose({ blend: 0, time: t });
    for (const a of p.arms) { a.upper.rotation.set(-1.05, 0, -a.side * 0.18); a.fore.rotation.set(-0.35, 0, 0); }
    p.legs[0].hip.rotation.x = -0.15; p.legs[1].hip.rotation.x = 0.2; p.spine.rotation.x = 0.08;
    return;
  }
  p.pose({ sit: true, time: t });
  p.head.rotation.y = 0;
  if (mode === 'bike') {
    const c = v.crankA;
    for (const l of p.legs) { const ph = c + (l.side > 0 ? 0 : Math.PI); l.hip.rotation.set(-1.0 - 0.45 * Math.sin(ph), 0, l.side * 0.05); l.knee.rotation.set(1.1 + 0.5 * Math.sin(ph + 1.2), 0, 0); }
    for (const a of p.arms) { a.upper.rotation.set(-1.25, 0, -a.side * 0.12); a.fore.rotation.set(-0.35, 0, 0); }
    p.spine.rotation.x = 0.35; p.head.rotation.x = -0.3;
  } else if (mode === 'horse') {
    for (const l of p.legs) { l.hip.rotation.set(-0.55, 0, l.side * 0.55); l.knee.rotation.set(1.0, 0, 0); }
    for (const a of p.arms) { a.upper.rotation.set(-0.8, 0, -a.side * 0.1); a.fore.rotation.set(-0.9, 0, 0); }
    const bob = Math.abs(Math.sin(v.gait)) * Math.min(1, sp / 5) * 0.06; p.body.position.y += bob; p.spine.rotation.x = 0.05 + sp * 0.01;
  } else if (mode === 'cart') {
    for (const a of p.arms) { a.upper.rotation.set(-1.0, 0, -a.side * 0.25); a.fore.rotation.set(-0.6, 0, 0); }
  }
}

export class Ride {
  constructor(scene) { this.scene = scene; this.models = {}; this.mode = 'walk'; this.speed = 0; this.crankA = 0; this.gait = 0; this.wheelA = 0; this.lean = 0; }
  model(mode) {
    if (!this.models[mode] && MODES[mode].make) { this.models[mode] = MODES[mode].make(); this.models[mode].group.visible = false; this.scene.add(this.models[mode].group); }
    return this.models[mode];
  }
  set(mode, player, pos, yaw) {
    for (const k in this.models) this.models[k].group.visible = false;
    this.mode = mode; this.speed = 0;
    const m = this.model(mode);
    if (!m) { this.scene.add(player.root); player.root.position.copy(pos); player.root.rotation.y = yaw; return; }
    m.group.visible = true; m.group.add(player.root);
    player.root.position.set(m.seat[0], m.seat[1] - (mode === 'scooter' ? 0 : 0.38), m.seat[2]); player.root.rotation.set(0, 0, 0);
    m.group.position.copy(pos); m.group.rotation.y = yaw;
  }
  // Steering physics: W/S speed, A/D steer. Returns the new [x, z, yaw].
  drive(dt, input, pos, yaw, walls) {
    const S = MODES[this.mode], max = input.boost ? S.boost : S.max;
    if (input.throttle > 0.05) this.speed = Math.min(max * input.throttle, this.speed + S.accel * dt * (this.speed < 0 ? 3 : 1));
    else if (input.throttle < -0.05) this.speed = this.speed > 0.2 ? this.speed - 7 * dt : Math.max(-S.rev, this.speed - S.accel * 0.6 * dt);
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 2.2 * dt);
    if (this.speed > max) this.speed -= Math.min(this.speed - max, 4 * dt);
    const grip = Math.min(1, Math.abs(this.speed) / 1.5) * Math.sign(this.speed || 1);
    yaw -= input.steer * S.turn * grip * dt;
    this.lean += (input.steer * Math.min(1, Math.abs(this.speed) / 6) * 0.3 - this.lean) * Math.min(1, dt * 6);
    let nx = pos.x + Math.sin(yaw) * this.speed * dt, nz = pos.z + Math.cos(yaw) * this.speed * dt;
    [nx, nz] = walls.resolve(nx, nz, S.r);
    const want = Math.abs(this.speed) * dt, got = Math.hypot(nx - pos.x, nz - pos.z);
    if (want > 0.02 && got < want * 0.35) this.speed *= 0.6;           // bumped into something
    return [nx, nz, yaw];
  }
  animate(dt, player, pos, yaw, t) {
    const m = this.models[this.mode]; if (!m) return;
    m.group.position.copy(pos); m.group.rotation.y = yaw;
    this.wheelA += this.speed * dt / 0.34;
    if (m.wheels) for (const w of m.wheels) w.rotation.x = this.wheelA * (this.mode === 'scooter' ? 3 : this.mode === 'cart' ? 1.3 : 1);
    if (m.crank) { this.crankA += this.speed * dt * 2.4; m.crank.rotation.x = this.crankA; }
    if (m.legs) {
      const sp = Math.abs(this.speed), rate = sp < 0.2 ? 0 : 2.4 + sp * 0.9;
      this.gait += dt * rate * Math.sign(this.speed || 1);
      const amp = Math.min(0.7, sp * 0.12);
      for (const l of m.legs) {
        const off = (l.front ? 0 : Math.PI * (sp > 7 ? 0.5 : 1)) + (l.side > 0 ? Math.PI * (sp > 7 ? 0.25 : 1) : 0);
        const s = Math.sin(this.gait + off);
        l.hip.rotation.x = s * amp; l.knee.rotation.x = Math.max(0, -Math.cos(this.gait + off)) * amp * (l.front ? -1.4 : 1.4);
      }
      m.neck.rotation.x = Math.sin(this.gait * 2) * 0.04 * Math.min(1, sp / 3);
      m.tail.rotation.z = Math.sin(t * 1.7) * 0.15; m.tail.rotation.x = -0.1 - Math.min(0.5, sp * 0.05);
      m.group.position.y = Math.abs(Math.sin(this.gait)) * Math.min(0.08, sp * 0.008);
    }
    if (this.mode === 'bike' || this.mode === 'scooter') m.group.rotation.z = THREE.MathUtils.clamp(-this.lean, -0.35, 0.35);
    poseRider(player, this.mode, this, t);
  }
}
