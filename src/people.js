// Procedural people: jointed bodies made of capsules, animated in code (run, crouch, throw, carry, sit).
import * as THREE from 'three';
import { clothTexture } from './textures.js';

const capGeo = new Map();
function capsule(r, len) {
  const k = r.toFixed(3) + '_' + len.toFixed(3);
  if (!capGeo.has(k)) capGeo.set(k, new THREE.CapsuleGeometry(r, len, 3, 8));
  return capGeo.get(k);
}
const sphereGeo = new THREE.SphereGeometry(1, 10, 7), smallSphere = new THREE.SphereGeometry(1, 6, 4);
// A torso shaped like one: narrow waist, fuller chest, sloping shoulders (lathe profile, then flattened front to back).
export const torsoGeo = new THREE.LatheGeometry([[0, -0.02], [0.135, -0.02], [0.14, 0.06], [0.152, 0.18], [0.168, 0.3], [0.17, 0.36], [0.15, 0.42], [0.1, 0.46], [0.05, 0.475], [0, 0.48]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
export const capDomeGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const soleGeo = new THREE.BoxGeometry(0.1, 0.03, 0.24), shoeGeo = new THREE.CapsuleGeometry(0.045, 0.13, 4, 8);
const matCache = new Map();
function mat(color, rough = 0.8, tex = null) {
  const k = color + rough + (tex ? tex.uuid : '');
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, map: tex }));
  return matCache.get(k);
}

export const SKINS = ['#f1c9a5', '#e2b08a', '#c99068', '#a8714a', '#8d5a3b', '#6e4229', '#4f2f1d', '#b07a52'];
const HAIR = ['#1a1210', '#231813', '#120d0b', '#2e1f17', '#4a3020', '#6b4a2e'];

function limb(parent, r, len, material, y) {
  // A pivot at the joint with the capsule hanging below it, so rotating the pivot swings the limb.
  const pivot = new THREE.Group();
  pivot.position.y = y;
  const m = new THREE.Mesh(capsule(r, len), material);
  m.position.y = -(len / 2 + r * 0.6);
  m.castShadow = true;
  pivot.add(m);
  parent.add(pivot);
  return { pivot, mesh: m, len: len + r * 1.2 };
}

export function makePerson(opts = {}) {
  const skinC = opts.skin ?? SKINS[(Math.random() * SKINS.length) | 0];
  const skin = mat(skinC, 0.62);
  const shirt = mat('#ffffff', 0.85, clothTexture(opts.shirt ?? '#f2efe6', opts.stripe));
  const shorts = mat(opts.shorts ?? '#24314f', 0.9);
  const shoes = mat(opts.shoes ?? '#2a2522', 0.7);
  const hairM = mat(opts.hair ?? HAIR[(Math.random() * HAIR.length) | 0], 0.55);
  const scale = opts.scale ?? 1;

  const root = new THREE.Group();          // on the ground, rotated by yaw
  const body = new THREE.Group();          // moves up and down (bob, crouch)
  root.add(body);
  root.scale.setScalar(scale);

  const hips = new THREE.Group(); hips.position.y = 0.80; body.add(hips);
  const pelvis = new THREE.Mesh(capsule(0.12, 0.12), shorts); pelvis.rotation.z = Math.PI / 2; pelvis.scale.set(1, 1, 0.85); pelvis.castShadow = true; hips.add(pelvis);

  const spine = new THREE.Group(); spine.position.y = 0.06; hips.add(spine);
  const torso = new THREE.Mesh(torsoGeo, shirt); torso.position.y = 0.02; torso.scale.set(1.08, 1.02, 0.66); torso.castShadow = true; spine.add(torso);
  if (opts.hoodie) { const hood = new THREE.Mesh(sphereGeo, shirt); hood.scale.set(0.12, 0.07, 0.07); hood.position.set(0, 0.47, -0.09); spine.add(hood); }
  if (opts.kurta) { const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.32, 14, 1, true), shirt); skirt.position.y = -0.08; skirt.castShadow = true; spine.add(skirt); }

  const neck = new THREE.Group(); neck.position.y = 0.52; spine.add(neck);
  const neckM = new THREE.Mesh(capsule(0.045, 0.06), skin); neckM.position.y = 0.03; neck.add(neckM);
  const head = new THREE.Group(); head.position.y = 0.16; neck.add(head);
  const skull = new THREE.Mesh(sphereGeo, skin); skull.scale.set(0.105, 0.125, 0.11); skull.castShadow = true; head.add(skull);
  const style = opts.style ?? (opts.long ? 'long' : 'short');
  const hair = new THREE.Mesh(sphereGeo, hairM);
  if (style === 'buzz') { hair.scale.set(0.108, 0.1, 0.113); hair.position.set(0, 0.03, -0.006); }
  else if (style === 'curly') { hair.scale.set(0.13, 0.12, 0.13); hair.position.set(0, 0.045, -0.015); }
  else { hair.scale.set(0.112, 0.105, 0.118); hair.position.set(0, 0.035, -0.012); }
  hair.castShadow = true; head.add(hair);
  if (style === 'bun') { const bun = new THREE.Mesh(sphereGeo, hairM); bun.scale.setScalar(0.055); bun.position.set(0, 0.1, -0.09); head.add(bun); }
  if (style === 'long') { const back = new THREE.Mesh(sphereGeo, hairM); back.scale.set(0.11, 0.16, 0.06); back.position.set(0, -0.06, -0.08); head.add(back); }
  if (opts.glasses) { const gm = mat('#141414', 0.3); for (const s2 of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 14), gm); ring.position.set(0.04 * s2, 0.01, 0.105); head.add(ring); } const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.005), gm); br.position.set(0, 0.012, 0.108); head.add(br); }
  if (opts.long) { const pony = new THREE.Mesh(capsule(0.035, 0.16), hairM); pony.position.set(0, -0.06, -0.11); pony.rotation.x = 0.3; head.add(pony); }
  const eyeM = mat('#140d0a', 0.3);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(smallSphere, eyeM); e.scale.setScalar(0.013); e.position.set(0.038 * s, 0.01, 0.098); head.add(e); }
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(smallSphere, skin); ear.scale.set(0.018, 0.03, 0.02); ear.position.set(0.104 * s, 0.0, 0.0); head.add(ear); }
  const nose = new THREE.Mesh(smallSphere, skin); nose.scale.set(0.017, 0.022, 0.02); nose.position.set(0, -0.015, 0.108); head.add(nose);
  if (opts.cap) {
    const cm = mat(opts.cap, 0.8), capG = new THREE.Group(); capG.position.y = 0.035; if (opts.capBack) capG.rotation.y = Math.PI; head.add(capG);
    const dome = new THREE.Mesh(capDomeGeo, cm); dome.scale.set(0.118, 0.1, 0.124); capG.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.01, 14, 1, false, -Math.PI / 2, Math.PI), cm); brim.scale.set(1, 1, 0.9); brim.position.set(0, 0.002, 0.1); brim.rotation.x = 0.12; capG.add(brim);
    const btn = new THREE.Mesh(smallSphere, cm); btn.scale.setScalar(0.012); btn.position.y = 0.1; capG.add(btn);
  }

  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(0.2 * s, 0.44, 0); spine.add(shoulder);
    const sleeves = opts.longSleeve || opts.hoodie;
    const upper = limb(shoulder, 0.048, 0.2, sleeves ? shirt : skin, 0);
    const sleeve = new THREE.Mesh(capsule(0.058, 0.08), shirt); sleeve.position.y = -0.07; upper.pivot.add(sleeve); sleeve.castShadow = true;
    const fore = limb(upper.pivot, 0.042, 0.19, sleeves ? shirt : skin, -upper.len);
    const hand = new THREE.Mesh(smallSphere, skin); hand.scale.set(0.04, 0.058, 0.03); hand.position.y = -fore.len - 0.015; fore.pivot.add(hand);
    arms.push({ shoulder, upper: upper.pivot, fore: fore.pivot, hand, side: s });

    const hip = new THREE.Group(); hip.position.set(0.085 * s, 0, 0); hips.add(hip);
    const thigh = limb(hip, 0.068, 0.26, shorts, 0);
    const knee = new THREE.Group(); knee.position.y = -0.37; thigh.pivot.add(knee);
    const shin = limb(knee, 0.052, 0.27, opts.trousers ? shorts : skin, 0);
    const foot = new THREE.Mesh(shoeGeo, shoes); foot.rotation.x = Math.PI / 2; foot.scale.set(1, 1, 0.9); foot.position.set(0, -0.375, 0.045); foot.castShadow = true; knee.add(foot);
    const sole = new THREE.Mesh(soleGeo, mat(opts.sole ?? '#efeee9', 0.7)); sole.position.set(0, -0.415, 0.045); knee.add(sole);
    legs.push({ hip: thigh.pivot, knee, side: s });
  }

  if (opts.phone) { const ph = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.14), mat('#121417', 0.3)); ph.position.set(0, -0.23, 0.04); arms[0].fore.add(ph); }
  if (opts.pack) {
    const pm = mat(opts.pack, 0.85), strap = mat('#1d1f22', 0.8);
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.16, 4, 10), pm); pack.scale.set(1.05, 1, 0.55); pack.position.set(0, 0.25, -0.17); pack.castShadow = true; spine.add(pack);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.05), pm); pocket.position.set(0, 0.17, -0.245); spine.add(pocket);
    for (const s2 of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.02), strap); st.position.set(0.085 * s2, 0.28, 0.105); st.rotation.x = -0.12; spine.add(st); }
  }
  // team ring under the feet, so you can tell who is who from far away
  let ring = null;
  if (opts.ring) {
    ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: opts.ring, transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; root.add(ring);
  }

  const p = { root, body, hips, spine, head, neck, arms, legs, ring, t: Math.random() * 10 };
  p.pose = (s) => animate(p, s);
  return p;
}

// s: { phase, blend (0 idle .. 1 sprint), throwAnim (1 -> 0), crouch (0..1), carry, holdBall, charge, sit, wave, time }
function animate(p, s) {
  const run = s.blend ?? 0;
  const ph = s.phase ?? 0;
  const t = s.time ?? 0;
  const sw = Math.sin(ph), cw = Math.cos(ph);
  let crouch = s.crouch ?? 0;

  // reset
  p.spine.rotation.set(0, 0, 0); p.head.rotation.set(0, 0, 0); p.hips.rotation.set(0, 0, 0);
  p.body.position.set(0, 0, 0);

  if (s.sit) {
    p.body.position.y = -0.42;
    for (const l of p.legs) { l.hip.rotation.set(-1.45, 0, l.side * 0.12); l.knee.rotation.set(1.5, 0, 0); }
    for (const a of p.arms) { a.upper.rotation.set(-0.5, 0, a.side * 0.15); a.fore.rotation.set(-0.9, 0, 0); }
    p.spine.rotation.x = 0.12 + Math.sin(t * 1.3 + p.t) * 0.03;
    p.head.rotation.y = Math.sin(t * 0.4 + p.t) * 0.5;
    if (s.cheer) { const c = Math.abs(Math.sin(t * 9 + p.t)); for (const a of p.arms) { a.upper.rotation.set(-2.6 - c * 0.3, 0, a.side * 0.35); a.fore.rotation.set(-0.2, 0, 0); } p.body.position.y += c * 0.04; }
    return;
  }

  // legs and arms: a walking gait at low speed, a running gait at high speed, blended between.
  // Walking: shorter stride, the knee bends in early swing, arms swing gently opposite the legs,
  // the body rises at mid-stance (twice a cycle) and the hips sway. Running: long stride, forward lean.
  const moving = run > 0.02;
  const wmix = moving ? THREE.MathUtils.clamp((0.6 - run) / 0.25, 0, 1) : 0;
  const wamp = Math.min(1, run / 0.22);
  const L = (a, b) => a + (b - a) * wmix;
  for (const l of p.legs) {
    const o = l.side > 0 ? 0 : Math.PI;
    const sv = Math.sin(ph + o), cv = Math.cos(ph + o);
    const hip = L(-sv * 0.95 * run, -sv * 0.4 * wamp);
    const knee = L(Math.max(0, -cv) * 1.5 * run, (0.06 + 0.9 * Math.pow(Math.max(0, Math.cos(ph + o + 0.6)), 1.5)) * wamp);
    l.hip.rotation.set(hip - crouch * 1.25, 0, l.side * 0.03);
    l.knee.rotation.set(knee + crouch * 2.1, 0, 0);
  }
  p.body.position.y = L(Math.abs(cw) * 0.05 * run, Math.cos(2 * ph) * 0.018 * wamp) - crouch * 0.33 + Math.sin(t * 2.1 + p.t) * 0.006 * (moving ? 0 : 1);
  p.spine.rotation.x = L(0.22 * run, 0.04 * wamp) + crouch * 0.55;
  p.hips.rotation.y = sw * L(0.12 * run, 0.09 * wamp);
  p.hips.rotation.z = sw * 0.035 * wamp * wmix;
  p.spine.rotation.y = -sw * L(0.18 * run, 0.1 * wamp);
  p.spine.rotation.z = -sw * 0.02 * wamp * wmix;

  for (const a of p.arms) {
    const o = a.side > 0 ? Math.PI : 0, sa = Math.sin(ph + o);
    a.upper.rotation.set(L(sa * 0.9 * run + 0.05, sa * 0.38 * wamp + 0.04), 0, a.side * (0.1 + 0.03 * Math.sin(t * 2 + p.t)));
    a.fore.rotation.set(L(-0.25 - 0.9 * run, -0.18 - 0.22 * wamp * Math.max(0, -sa)), 0, 0);
  }
  if (s.phone && run < 0.5) {   // looking at a phone: right forearm up, head down
    const a = p.arms[0]; a.upper.rotation.set(-0.35, 0, 0.12); a.fore.rotation.set(-1.45, 0, 0.15);
  }
  if (crouch > 0.01) for (const a of p.arms) { a.upper.rotation.x = -0.9 * crouch; a.fore.rotation.x = -0.3; }

  if (s.ready && run < 0.2) {   // defender's ready stance: knees bent, hands out, weight shifting
    const shift = Math.sin(t * 2.6 + p.t);
    p.body.position.x = shift * 0.05; p.body.position.y -= 0.08;
    for (const l of p.legs) { l.hip.rotation.x -= 0.35; l.knee.rotation.x += 0.6; l.hip.rotation.z = l.side * 0.16; }
    p.spine.rotation.x += 0.3; p.spine.rotation.z = shift * 0.05;
    for (const a of p.arms) { a.upper.rotation.set(-0.75, 0, a.side * 0.35); a.fore.rotation.set(-0.7, 0, 0); }
  }
  if (s.clap && run < 0.2) {    // waiting teammates clap and bounce
    const c = Math.max(0, Math.sin(t * 7 + p.t * 3));
    p.body.position.y += c * 0.025;
    for (const a of p.arms) { a.upper.rotation.set(-1.2, 0, -a.side * (0.25 + c * 0.35)); a.fore.rotation.set(-1.3, 0, 0); }
    p.head.rotation.y = Math.sin(t * 0.9 + p.t) * 0.25;
  }
  if (s.carry) {   // both hands hold a stone in front of the chest
    for (const a of p.arms) { a.upper.rotation.set(-1.0, 0, -a.side * 0.25); a.fore.rotation.set(-1.0, 0, 0); }
  }

  if (s.holdBall || (s.throwAnim ?? 0) > 0) {
    const R = p.arms[1];   // right arm (+x side when facing +z is the character's left; mirror for right hand)
    const arm = p.arms[0];
    if ((s.throwAnim ?? 0) > 0) {
      const k = 1 - s.throwAnim;   // 0 -> 1 over the throw
      const swing = k < 0.25 ? -2.6 * (k / 0.25) : -2.6 + 3.6 * Math.min(1, (k - 0.25) / 0.35);
      arm.upper.rotation.set(swing, 0, -0.25);
      arm.fore.rotation.set(-0.4, 0, 0);
      p.spine.rotation.x += 0.35 * Math.sin(Math.min(1, k * 1.6) * Math.PI);
      p.spine.rotation.y = -0.5 + k * 0.9;
      R.upper.rotation.set(-0.6 + k * 0.8, 0, 0.3);
    } else {
      const c = s.charge ?? 0;
      arm.upper.rotation.set(-2.1 - c * 0.7, 0, -0.35);
      arm.fore.rotation.set(-0.9 - c * 0.4, 0, 0);
      p.spine.rotation.y = -0.35 - c * 0.35;
      R.upper.rotation.set(-1.1, 0, 0.25); R.fore.rotation.set(-0.2, 0, 0);
    }
  }
  if (s.wave) { const a = p.arms[1]; a.upper.rotation.set(-2.7, 0, 0.3); a.fore.rotation.set(-0.3 + Math.sin(t * 10) * 0.35, 0, 0); }
  p.head.rotation.x = -p.spine.rotation.x * 0.6 + (s.phone ? 0.38 : 0);
}

// Where the right hand is in world space (for placing the ball).
export function handWorld(p, out) {
  p.arms[0].hand.getWorldPosition(out);
  return out;
}
