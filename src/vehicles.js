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
// A bay horse (brown coat, black mane, tail and lower legs, a small white star) in UTA-coloured
// tack: a blue saddle pad with orange trim, a brown leather saddle, bridle, reins and stirrups.
function makeHorse() {
  const g = new THREE.Group();
  const coat = std('#6e3f22', 0.62), points = std('#1e140d', 0.7), hairM = std('#1a110b', 0.85), hoofM = std('#2b2420', 0.5);
  const leather = std('#4a2c17', 0.5), leatherDk = std('#2c1a0e', 0.55), metal = std('#c9ccd1', 0.3, 0.8);
  const blue = std('#0064b1', 0.75), orange = std('#f58025', 0.7), white = std('#f3efe6', 0.6);
  const ball = (parent, m, x, y, z, sx, sy, sz) => { const o = add(parent, new THREE.SphereGeometry(1, 18, 12), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
  // body: barrel, deep chest, round hindquarters, a little belly, withers
  ball(g, coat, 0, 1.36, -0.02, 0.4, 0.43, 0.78);
  ball(g, coat, 0, 1.42, 0.6, 0.37, 0.46, 0.42);
  ball(g, coat, 0, 1.45, -0.62, 0.41, 0.44, 0.44);
  ball(g, coat, 0, 1.22, 0.05, 0.36, 0.3, 0.6);
  ball(g, coat, 0, 1.68, 0.55, 0.16, 0.16, 0.3);
  for (const sx of [-1, 1]) { ball(g, coat, 0.2 * sx, 1.36, 0.62, 0.17, 0.3, 0.22); ball(g, coat, 0.22 * sx, 1.36, -0.7, 0.2, 0.34, 0.3); }   // shoulders and thighs
  // neck, arched up and forward, with a mane along the crest
  const neck = new THREE.Group(); neck.position.set(0, 1.62, 0.82); g.add(neck);
  add(neck, new THREE.CylinderGeometry(0.15, 0.25, 0.95, 14), coat, 0, 0.34, 0.2, 0.62, 0, 0);
  for (let k = 0; k < 9; k++) {
    const t = k / 8, m = add(neck, new THREE.BoxGeometry(0.05, 0.16, 0.12), hairM, (k % 2 ? 0.02 : -0.02), 0.07 + t * 0.7, -0.2 + t * 0.52, 0.62 + 0.25, 0, (k % 2 ? 0.12 : -0.12));
    m.scale.y = 1 + 0.4 * Math.sin(t * Math.PI);
  }
  // head: long face tapering to the muzzle, cheeks, ears, eyes, nostrils, forelock, a white star
  const head = new THREE.Group(); head.position.set(0, 0.74, 0.5); head.rotation.x = -0.95; neck.add(head);
  add(head, new THREE.CylinderGeometry(0.075, 0.12, 0.56, 12), coat, 0, -0.2, 0.02);
  ball(head, coat, 0, 0.02, -0.02, 0.13, 0.13, 0.12);
  for (const sx of [-1, 1]) ball(head, coat, 0.075 * sx, -0.04, -0.05, 0.06, 0.1, 0.09);
  ball(head, points, 0, -0.47, 0.03, 0.085, 0.07, 0.09);
  for (const sx of [-1, 1]) { ball(head, std('#0a0705', 0.4), 0.04 * sx, -0.5, 0.09, 0.015, 0.02, 0.012); ball(head, std('#0b0806', 0.2), 0.105 * sx, -0.02, 0.06, 0.022, 0.026, 0.02); }
  for (const sx of [-1, 1]) add(head, new THREE.ConeGeometry(0.035, 0.14, 8), coat, 0.06 * sx, 0.14, -0.06, -0.3, 0, -0.2 * sx);
  add(head, new THREE.BoxGeometry(0.1, 0.08, 0.04), hairM, 0, 0.1, 0.07, 0.3, 0, 0);
  add(head, new THREE.CircleGeometry(0.03, 10), white, 0, -0.04, 0.112, -0.35, 0, 0);
  // bridle: noseband, browband, cheek straps, bit rings
  add(head, new THREE.TorusGeometry(0.1, 0.012, 6, 18), leatherDk, 0, -0.33, 0.03, Math.PI / 2, 0, 0);
  add(head, new THREE.TorusGeometry(0.12, 0.012, 6, 18), leatherDk, 0, 0.05, -0.01, Math.PI / 2 - 0.3, 0, 0);
  for (const sx of [-1, 1]) { add(head, new THREE.BoxGeometry(0.012, 0.36, 0.02), leatherDk, 0.105 * sx, -0.16, 0.0); add(head, new THREE.TorusGeometry(0.025, 0.006, 6, 12), metal, 0.09 * sx, -0.45, 0.05, 0, Math.PI / 2, 0); }
  // tail: a dock and a long, slightly swinging fall of hair
  const tail = new THREE.Group(); tail.position.set(0, 1.62, -1.02); g.add(tail);
  add(tail, new THREE.CylinderGeometry(0.05, 0.07, 0.3, 8), coat, 0, -0.1, -0.06, -0.5, 0, 0);
  for (let k = 0; k < 5; k++) add(tail, new THREE.CylinderGeometry(0.06 + k * 0.012, 0.09 + k * 0.01, 0.24, 8), hairM, 0, -0.28 - k * 0.19, -0.12 - k * 0.025, -0.12, 0, 0);
  // saddle pad (UTA blue, orange trim), saddle with pommel and cantle, girth, stirrups
  add(g, new THREE.BoxGeometry(0.86, 0.025, 0.78), blue, 0, 1.79, 0.05, 0, 0, 0).scale.set(1, 1, 1);
  for (const sx of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.03, 0.42, 0.78), blue, 0.43 * sx, 1.6, 0.05, 0, 0, 0.12 * sx);
    add(g, new THREE.BoxGeometry(0.035, 0.04, 0.8), orange, 0.455 * sx, 1.4, 0.05, 0, 0, 0.12 * sx);
    add(g, new THREE.BoxGeometry(0.035, 0.42, 0.04), orange, 0.437 * sx, 1.6, 0.44, 0, 0, 0.12 * sx);
    add(g, new THREE.BoxGeometry(0.035, 0.42, 0.04), orange, 0.437 * sx, 1.6, -0.34, 0, 0, 0.12 * sx);
  }
  add(g, new THREE.BoxGeometry(0.58, 0.07, 0.6), leather, 0, 1.84, 0.04);
  add(g, new THREE.BoxGeometry(0.34, 0.12, 0.1), leather, 0, 1.9, 0.32, -0.3, 0, 0);
  add(g, new THREE.BoxGeometry(0.42, 0.15, 0.1), leather, 0, 1.93, -0.24, 0.3, 0, 0);
  add(g, new THREE.TorusGeometry(0.44, 0.03, 6, 24, Math.PI), leatherDk, 0, 1.38, 0.18, 0, Math.PI / 2, Math.PI);
  for (const sx of [-1, 1]) {
    tube(g, [0.3 * sx, 1.82, 0.06], [0.47 * sx, 1.46, 0.1], 0.012, leatherDk);
    add(g, new THREE.TorusGeometry(0.06, 0.012, 6, 14), metal, 0.48 * sx, 1.4, 0.1, 0, Math.PI / 2, 0);
  }
  // reins from the bit back to the saddle's front
  for (const sx of [-1, 1]) tube(g, [0.09 * sx, 2.11, 1.72], [0.16 * sx, 1.92, 0.42], 0.009, leatherDk);
  // legs: forearm or gaskin, knee or hock, cannon, fetlock, pastern and hoof; black below the knee
  const legs = [];
  for (const [x, z, front] of [[-0.19, 0.66, 1], [0.19, 0.66, 1], [-0.2, -0.7, 0], [0.2, -0.7, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x, 1.18, z); g.add(hip);
    add(hip, new THREE.CylinderGeometry(front ? 0.07 : 0.085, front ? 0.11 : 0.14, 0.56, 10), coat, 0, -0.24, front ? 0 : -0.03, front ? 0 : 0.12, 0, 0);
    const knee = new THREE.Group(); knee.position.y = -0.52; hip.add(knee);
    ball(knee, points, 0, 0, 0, 0.065, 0.07, 0.065);
    add(knee, new THREE.CylinderGeometry(0.04, 0.048, 0.38, 10), points, 0, -0.2, 0);
    ball(knee, points, 0, -0.42, 0.01, 0.055, 0.05, 0.055);
    add(knee, new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), points, 0, -0.5, 0.03, 0.35, 0, 0);
    add(knee, new THREE.CylinderGeometry(0.065, 0.078, 0.09, 12), hoofM, 0, -0.6, 0.05);
    legs.push({ hip, knee, front, side: x > 0 ? 1 : -1 });
  }
  return { group: g, legs, neck, tail, seat: [0, 1.9, 0.02] };
}

// A skateboard: maple deck with kicked-up ends, grip tape, trucks and four wheels.
function makeSkate() {
  const g = new THREE.Group(), deck = std('#c8935a', 0.6), grip = std('#1c1d20', 0.95), truck = std('#b9bec4', 0.35, 0.7);
  add(g, new THREE.BoxGeometry(0.22, 0.025, 0.62), deck, 0, 0.1, 0);
  add(g, new THREE.BoxGeometry(0.222, 0.004, 0.6), grip, 0, 0.114, 0);
  for (const z of [-1, 1]) { add(g, new THREE.BoxGeometry(0.22, 0.025, 0.14), deck, 0, 0.125, z * 0.36, z * -0.35, 0, 0); add(g, new THREE.BoxGeometry(0.16, 0.03, 0.05), truck, 0, 0.075, z * 0.24); }
  const wheels = [];
  for (const z of [-0.24, 0.24]) for (const x of [-0.09, 0.09]) wheels.push(wheel(g, 0.03, 0.03, x, 0.03, z, '#f2efe6'));
  return { group: g, wheels, seat: [0, 0.5, 0] };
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
  skate: { label: 'Skateboard', key: '7', r: 0.35, cam: 7.5, max: 6, boost: 8.5, accel: 2.6, turn: 2.5, rev: 0.6, make: makeSkate },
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
  if (mode === 'skate') {   // standing, knees soft, arms out for balance, leaning into turns
    p.pose({ blend: 0, time: t });
    for (const l of p.legs) { l.hip.rotation.set(-0.18, 0, l.side * 0.14); l.knee.rotation.set(0.32, 0, 0); }
    for (const a of p.arms) { a.upper.rotation.set(0.1, 0, a.side * (0.55 + 0.1 * Math.sin(t * 1.3))); a.fore.rotation.set(-0.3, 0, 0); }
    p.spine.rotation.x = 0.12 + Math.min(0.15, sp * 0.02); p.body.position.y -= 0.06;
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
    for (const l of p.legs) { l.hip.rotation.set(-0.45, 0, l.side * 1.3); l.knee.rotation.set(0.55, 0, -l.side * 1.2); }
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
    if (m.wheels) for (const w of m.wheels) w.rotation.x = this.wheelA * (this.mode === 'scooter' ? 3 : this.mode === 'cart' ? 1.3 : this.mode === 'skate' ? 11 : 1);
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
    if (this.mode === 'bike' || this.mode === 'scooter' || this.mode === 'skate') m.group.rotation.z = THREE.MathUtils.clamp(-this.lean, -0.35, 0.35);
    poseRider(player, this.mode, this, t);
  }
}
