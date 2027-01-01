// UTA Simulator: walk, ride or fly around the UT Arlington campus, rebuilt in 3D from OpenStreetMap.
import * as THREE from 'three';
import { Sky } from '../vendor/addons/Sky.js';
import { buildCampus } from './campus.js';
import { grassTexture } from './textures.js';
import { WalkGraph } from './nav.js';
import { Ride, MODES } from './vehicles.js';
import { buildLife } from './life.js';
import { buildDetails, CODES } from './details.js';
import { loadLook, personFromLook, openCreator } from './creator.js';
import { initAudio, sfx, updateAudio, setVolumes, toggleMute } from './audio.js';
import { sunPosition, arlingtonNow, arlingtonToDate, fmtClock } from './sun.js';
import { loadSettings, saveSettings, openSettings, keysFor } from './settings.js';
import { openTimetable, loadClasses, nextClass, describeWhen } from './timetable.js';
import { createActivities } from './activities.js';
import { createLocator } from './locate.js';
import { createMultiplayer, QUICK } from './multiplayer.js';
import { createWeather, PRESETS } from './weather.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const S = loadSettings();
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
if (isTouch && !localStorage.getItem('uta-sim-settings')) S.quality = 'low';

// ---------- renderer, sky and light
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.08, 5000);
const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
const sun = new THREE.DirectionalLight('#fff3e0', 3);
sun.castShadow = true;
const SH = 70;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 700 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#cfe2ff', '#8a7658', 0.9); scene.add(hemi);
const weather = createWeather(scene, S.quality);
scene.fog = new THREE.Fog('#cdd8e0', 180, 1300);
const pmrem = new THREE.PMREMGenerator(renderer);

// three looks, blended by the sun's height: night, golden hour, full day
const LOOKS = {
  night: { turbidity: 2, rayleigh: 0.5, mie: 0.002, sun: '#a9bcff', sunI: 1.1, hemiSky: '#5668a0', hemiGround: '#2a2420', hemiI: 1.1, fog: '#121a2a', exposure: 1.3, env: 0.25 },
  golden: { turbidity: 9, rayleigh: 3, mie: 0.008, sun: '#ffb066', sunI: 5.2, hemiSky: '#ffd2a6', hemiGround: '#5c4430', hemiI: 0.45, fog: '#e7b07e', exposure: 0.82, env: 0.45 },
  day: { turbidity: 5, rayleigh: 1.1, mie: 0.004, sun: '#fff4e2', sunI: 3.3, hemiSky: '#cfe2ff', hemiGround: '#8a7658', hemiI: 0.95, fog: '#c9d6e2', exposure: 0.6, env: 0.6 },
};
const ca = new THREE.Color(), cb = new THREE.Color();
const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : '#' + ca.set(a[k]).lerp(cb.set(b[k]), t).getHexString(); return o; };
const lightDir = new THREE.Vector3();
let campus = null, details = null, envRT = null, envElev = 999, isNight = false, sunElev = 40;
function setSun(elev, azim) {
  sunElev = elev;
  const L = elev >= 18 ? LOOKS.day : elev >= 2 ? mix(LOOKS.golden, LOOKS.day, (elev - 2) / 16) : elev >= -6 ? mix(LOOKS.night, LOOKS.golden, (elev + 6) / 8) : LOOKS.night;
  const u = sky.material.uniforms;
  u.turbidity.value = L.turbidity; u.rayleigh.value = L.rayleigh; u.mieCoefficient.value = L.mie; u.mieDirectionalG.value = 0.8;
  const theta = THREE.MathUtils.degToRad(180 - azim);
  u.sunPosition.value.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), theta);
  if (elev > -3) lightDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(elev, 4)), theta);
  else lightDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(50), THREE.MathUtils.degToRad(150));   // moonlight
  sun.color.set(L.sun); sun.intensity = L.sunI;
  hemi.color.set(L.hemiSky); hemi.groundColor.set(L.hemiGround); hemi.intensity = L.hemiI;
  scene.fog.color.set(L.fog); renderer.toneMappingExposure = L.exposure; scene.environmentIntensity = L.env;
  weather.light({ sky, sun, hemi, scene, renderer });
  if (Math.abs(elev - envElev) > 2.5) {
    envElev = elev;
    const envScene = new THREE.Scene(), s2 = new Sky(); s2.scale.setScalar(100);
    for (const k in u) if (s2.material.uniforms[k]) s2.material.uniforms[k].value = u[k].value;
    envScene.add(s2);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0, 0.1, 300); scene.environment = envRT.texture;
  }
  const night = elev < -3;
  if (night !== isNight) { isNight = night; campus?.setNight(night); }
}

// the clock: game time (default, starts at 10 AM) or real Arlington time
let gameMin = 10 * 60, clockT = 0;
const today = arlingtonNow();
function clockMinutes() { return S.clock === 'real' ? arlingtonNow().minutes : gameMin; }
function updateSun() { const s = sunPosition(arlingtonToDate(today.y, today.m, today.d, clockMinutes())); setSun(s.elev, s.azim); }
updateSun();

const gTex = grassTexture('#8a8f55'); gTex.repeat.set(600, 600);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: gTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.renderOrder = -1;
scene.add(ground);

const QUALITY = { low: { shadow: 0, pr: 1 }, medium: { shadow: 1024, pr: 1.25 }, high: { shadow: 2048, pr: 2 }, ultra: { shadow: 4096, pr: 2 } };
function applyQuality() {
  const Q = QUALITY[S.quality] || QUALITY.high;
  renderer.shadowMap.enabled = Q.shadow > 0; sun.castShadow = Q.shadow > 0;
  if (Q.shadow && sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  resize();
  life?.setQuality(S.quality);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, (QUALITY[S.quality] || QUALITY.high).pr));
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
function applySetting(k, v) {
  if (k === 'quality') applyQuality();
  if (k === 'viewDist') { scene.fog.far = v; }
  if (k === 'crowd') life?.setCrowd(v);
  if (k === 'traffic') life?.setTraffic(v);
  if (['master', 'effects', 'ambience'].includes(k)) setVolumes({ [k]: v });
  if (k === 'bigText') document.body.classList.toggle('big', v);
  if (k === 'contrast') document.body.classList.toggle('contrast', v);
  if (k === 'labels') $('labels').style.display = v ? '' : 'none';
  if (k === 'online' && state === 'play') startOnline();
  if (k === 'weather') applyWeather?.();
  if (k === 'minimap') $('mini').style.display = v ? '' : 'none';
  if (k === 'hints') $('hint').style.display = v ? '' : 'none';
  if (k === 'clock' || k === 'timeSpeed') updateSun();
}
for (const k of ['bigText', 'contrast', 'labels', 'minimap', 'hints']) applySetting(k, S[k]);
setVolumes({ master: S.master, effects: S.effects, ambience: S.ambience });

// ---------- state
let world = null, named = [], places = [], graph = null, life = null, ride = null, acts = null, mapCanvas = null, MAPK = 1, map0 = [0, 0];
let state = 'loading', player = null, look = loadLook(), seated = null, camMode = 'third';
const pos = new THREE.Vector3(), vel = new THREE.Vector3(), titleCenter = new THREE.Vector3();
let yaw = 0, camYaw = 0, camPitch = 0.24, camDist = 7.5, vy = 0, phase = 0, speedNow = 0, sprintLatch = false, lastStepPh = 0;
const drone = { pos: new THREE.Vector3(), yaw: 0, vel: new THREE.Vector3(), flying: false, thrust: 0 };
const focus = new THREE.Vector3();

function rebuildPlayer() {
  const old = player; player = personFromLook(look);
  if (old) { old.root.parent?.remove(old.root); }
  scene.add(player.root); player.root.position.copy(pos); player.root.rotation.y = yaw;
  if (ride && ride.mode !== 'walk' && ride.mode !== 'drone') ride.set(ride.mode, player, pos, yaw);
}

// ---------- title screen: search for a start, character, settings
const status = (t) => { $('status').textContent = t; };
const QUIPS = ['Looking for a parking spot near Nedderman Hall…', 'Refreshing Canvas. It will be fine.', 'Walking from ERB to the Library in August heat…', 'Finding an outlet in the Central Library…', 'Waiting for the line at the University Center to move…', 'Counting the steps between classes…'];
let qi = 0; $('quip').textContent = QUIPS[0];
const quipTimer = setInterval(() => { qi = (qi + 1) % QUIPS.length; $('quip').textContent = QUIPS[qi]; }, 2600);
let startPlace = null, startCat = 'popular';
const POPULAR = ['UTA University Library', 'Engineering Research Building', 'Nedderman Hall', 'EH Hereford University Center', 'College Park Center', 'Maverick Activities Center', 'Kalpana Chawla Hall', 'Texas Hall'];
function listStarts() {
  const q = $('sq').value.trim().toLowerCase(), box = $('slist'); box.replaceChildren();
  let list = places;
  if (startCat === 'popular' && !q) list = POPULAR.map(n => places.find(p => p.name === n)).filter(Boolean);
  else list = places.filter(p => (startCat === 'popular' || p.cat === startCat) && (!q || p.name.toLowerCase().includes(q) || (CODES[p.name] || '').toLowerCase() === q)).sort((a, b) => q ? rank(a, q) - rank(b, q) || a.name.localeCompare(b.name) : 0);
  for (const p of list.slice(0, 60)) {
    const b = el('button', 'srow' + (startPlace === p ? ' on' : ''));
    b.append(el('b', '', p.name), el('span', '', (CODES[p.name] ? CODES[p.name] + ' · ' : '') + p.sub));
    b.onclick = () => { startPlace = p; $('starting').textContent = 'Starting at ' + p.name; listStarts(); };
    box.append(b);
  }
}
function setupStartUI() {
  const cats = [['popular', 'Popular'], ['academic', 'Buildings'], ['housing', 'Housing'], ['food', 'Food & coffee'], ['parking', 'Parking']];
  for (const [k, t] of cats) { const b = el('button', 'chip' + (k === startCat ? ' on' : ''), t); b.onclick = () => { startCat = k; [...$('scats').children].forEach(x => x.classList.toggle('on', x === b)); listStarts(); }; $('scats').append(b); }
  $('sq').addEventListener('input', listStarts);
  startPlace = places.find(p => p.name === 'UTA University Library') || places[0];
  $('starting').textContent = 'Starting at ' + startPlace.name;
  listStarts();
}
$('charBtn').onclick = () => openCreator((l) => { look = l; if (player) rebuildPlayer(); });
$('setBtn').onclick = () => showSettings();
function showSettings() { openSettings(S, applySetting, { howTo: () => showHowTo(true) }); }

// ---------- loading
async function load() {
  resize();
  const res = await fetch('./data/world.json');
  world = await res.json();
  status('Raising the buildings…');
  await new Promise(r => requestAnimationFrame(r));
  campus = buildCampus(world, scene, { quality: 'high' }, (t) => status(t + '…'));
  named = campus.named.map(n => {
    const f = world.buildings[n.b].p; let a = 0;
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) a += f[j] * f[i + 1] - f[i] * f[j + 1];
    return { ...n, r: Math.sqrt(Math.abs(a) / 2) / 2 };
  });
  const lib = named.find(n => n.n === 'UTA University Library') || { x: 0, z: 0 };
  titleCenter.set(lib.x, 0, lib.z);
  life = buildLife(world, campus, scene, { quality: 'high' });
  details = buildDetails(world, campus, scene, { quality: 'high' });
  for (const [x, z, by] of life.benchList) details.interact.push({ x, z, kind: 'bench', label: 'Sit on the bench', yaw: by });
  ride = new Ride(scene);
  campus.setNight(isNight);
  graph = new WalkGraph(world, (x, z) => campus.insideBuilding(x, z) >= 0);
  buildPlaces();
  setupStartUI();
  rebuildPlayer();
  drawMap();
  setupLocator();
  setupHunt();
  applyQuality(); applySetting('crowd', S.crowd); applySetting('traffic', S.traffic); applySetting('viewDist', S.viewDist);
  acts = createActivities({
    get pos() { return focusPos(); }, places, graph, scene, makeBeacon, teleport, sfx, toast,
    guide: (p) => guideTo(p), clearRoute: () => clearRoute(true),
    hud: (on) => { $('chal').classList.toggle('on', on); if (!on) $('nav').classList.toggle('on', !!route); },
    hudText: (t) => { $('chal').textContent = t; },
    done: (title, time, bestTxt) => { $('doneTitle').textContent = title; $('doneTime').textContent = time; $('doneBest').textContent = bestTxt; $('done').classList.add('open'); keys.clear(); },
  });
  status('Ready');
  clearInterval(quipTimer);
  $('quip').textContent = `${world.buildings.length} buildings, ${campus.trees} trees, ${life.parked} parked cars, ${details.signs} building signs.`;
  $('go').disabled = false;
  state = 'title';
}

// ---------- places, search and guided routes
let route = null, routeMesh = null, beacon = null, rerouteT = 0, routeIdx = 0;
const RES_NAMES = new Set(['Arlington Hall', 'Kalpana Chawla Hall', 'West Hall', 'Vandergriff Hall', 'Timber Brook', 'Arbor Oaks', 'Meadow Run', 'The Lofts', 'Liv+ Arlington', 'The Heights on Pecan', 'University Village', 'Center Point', 'Park Place at Arlington', 'Maverick Hall', 'Trinity Hall', 'Park North', 'Park South', 'Park Central', '848 Mitchell', 'Wellspring on Main', 'Richlyn Apartments']);
const FOOD = new Set(['restaurant', 'cafe', 'fast_food', 'ice_cream', 'bar', 'food_court']);
const CATS = [['all', 'All'], ['academic', 'Academic'], ['housing', 'Housing'], ['food', 'Food & coffee'], ['parking', 'Parking'], ['around', 'Around campus']];
let cat = 'all';
function buildPlaces() {
  const seen = new Set();
  for (const n of named) {
    if (seen.has(n.n)) continue; seen.add(n.n);
    const b = world.buildings[n.b];
    const c = b.t === 'parking' || /Parking|Garage/.test(n.n) ? 'parking' : RES_NAMES.has(n.n) || ['dormitory', 'apartments', 'residential'].includes(b.t) ? 'housing' : n.campus ? 'academic' : 'around';
    const f = b.p, step = Math.max(2, Math.floor(f.length / 2 / 24) * 2), targets = [];
    for (let i = 0; i < f.length; i += step) targets.push([f[i], f[i + 1]]);
    places.push({ name: n.n, cat: c, x: n.x, z: n.z, r: n.r, targets, sub: { parking: 'Parking', housing: 'Housing', academic: 'UTA building', around: 'Near campus' }[c] });
  }
  for (const p of world.pois) {
    if (p.k === 'building' || seen.has(p.n + p.k)) continue; seen.add(p.n + p.k);
    const food = FOOD.has(p.k);
    if (!food && !['library', 'theatre', 'bank', 'pharmacy', 'police', 'studio', 'cinema'].includes(p.k)) continue;
    places.push({ name: p.n, cat: food ? 'food' : campus.onCampus(p.x, p.z) ? 'academic' : 'around', x: p.x, z: p.z, r: 3, targets: [[p.x, p.z]], sub: p.k.replace('_', ' ').replace(/^\w/, c => c.toUpperCase()) });
  }
  places.sort((a, b) => a.name.localeCompare(b.name));
  for (const [k, label] of CATS) {
    const b = el('button', 'chip' + (k === cat ? ' on' : ''), label);
    b.onclick = () => { cat = k; for (const e of $('cats').children) e.classList.toggle('on', e === b); listPlaces(); };
    $('cats').appendChild(b);
  }
}
const arrowFor = (x, z) => {
  const f = focusPos(), dx = x - f.x, dz = z - f.z;
  return Math.atan2(dx * -Math.cos(camYaw) + dz * Math.sin(camYaw), dx * Math.sin(camYaw) + dz * Math.cos(camYaw));
};
// Search order: exact code, then names that start with the query, then campus places, then the rest.
function rank(p, q) {
  const n = p.name.toLowerCase();
  return ((CODES[p.name] || '').toLowerCase() === q ? 0 : 4) + (n.startsWith(q) || n.split(' ').some(w => w.startsWith(q)) ? 0 : 2) + (p.cat === 'around' ? 1 : 0);
}
function listPlaces() {
  const q = $('q').value.trim().toLowerCase(), f = focusPos();
  const list = places.filter(p => (cat === 'all' || p.cat === cat) && (!q || p.name.toLowerCase().includes(q) || p.sub.toLowerCase().includes(q) || (CODES[p.name] || '').toLowerCase() === q))
    .map(p => ({ p, d: Math.hypot(p.x - f.x, p.z - f.z) })).sort((a, b) => q ? rank(a.p, q) - rank(b.p, q) || a.d - b.d : a.d - b.d).slice(0, 80);
  const box = $('results'); box.replaceChildren();
  for (const { p, d } of list) {
    const row = el('div', 'res'), nm = el('div', 'nm');
    const arrow = el('span', 'arr', '↑'); arrow.dataset.x = p.x; arrow.dataset.z = p.z; arrow.style.transform = `rotate(${arrowFor(p.x, p.z)}rad)`;
    nm.append(el('b', '', (found.has(p.name) ? '✓ ' : '') + p.name), el('span', '', `${CODES[p.name] ? CODES[p.name] + ' · ' : ''}${p.sub} · ${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km'} · ${Math.max(1, Math.round(d * 1.25 / 80))} min`));
    const g = el('button', 'g', 'Guide me'); g.onclick = () => { closeFind(); guideTo(p); };
    const t = el('button', 't', 'Go now');
    t.onclick = () => { closeFind(); clearRoute(true); const a = Math.atan2(pos.z - p.z, pos.x - p.x); teleport(p.x + Math.cos(a) * (p.r + 8), p.z + Math.sin(a) * (p.r + 8), p.x, p.z); toast(p.name); };
    row.append(arrow, nm, g, t); box.appendChild(row);
  }
  if (!list.length) box.appendChild(el('div', 'empty', 'Nothing matches. Try a shorter word or a building code like ERB.'));
}
function openFind() { $('find').classList.add('open'); keys.clear(); listPlaces(); setTimeout(() => $('q').focus(), 0); }
function closeFind() { $('find').classList.remove('open'); $('q').blur(); }
$('q').addEventListener('input', listPlaces);
$('findX').onclick = closeFind; $('findBtn').onclick = openFind;
$('navX').onclick = () => { clearRoute(true); acts?.stop(); };

const chevron = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = 'rgba(245,128,37,0.55)'; g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#fff4e6'; g.beginPath(); g.moveTo(10, 84); g.lineTo(32, 44); g.lineTo(54, 84); g.lineTo(44, 84); g.lineTo(32, 62); g.lineTo(20, 84); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const routeMat = new THREE.MeshBasicMaterial({ map: chevron, transparent: true, depthWrite: false, fog: false });
function setRouteMesh(pts) {
  if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); }
  const p2 = [], uv = [], idx = []; let dist = 0; const hw = 0.9, n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const pi = Math.max(0, i - 1), ni = Math.min(n - 1, i + 1);
    let tx = pts[2 * ni] - pts[2 * pi], tz = pts[2 * ni + 1] - pts[2 * pi + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (i) dist += Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
    p2.push(pts[2 * i] - tz * hw, 0, pts[2 * i + 1] + tx * hw, pts[2 * i] + tz * hw, 0, pts[2 * i + 1] - tx * hw);
    uv.push(1, dist / 2.2, 0, dist / 2.2);
    if (i) { const a = 2 * (i - 1); idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  routeMesh = new THREE.Mesh(g, routeMat); routeMesh.position.y = 0.16; routeMesh.renderOrder = 9; routeMesh.frustumCulled = false;
  scene.add(routeMesh);
}
function makeBeacon(color) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 70, 20, 1, true), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  m.geometry.translate(0, 35, 0); m.renderOrder = 20;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 8, 40), new THREE.MeshBasicMaterial({ color, fog: false }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; m.add(ring);
  return m;
}
function guideTo(p) {
  if (!p) return;
  const f = focusPos();
  const r = graph.route(f.x, f.z, p.targets);
  if (!r) { toast('No walking route found from here'); return; }
  route = { ...r, place: p }; routeIdx = 0; setRouteMesh(r.pts);
  if (!beacon) { beacon = makeBeacon('#f58025'); scene.add(beacon); }
  beacon.visible = !acts?.active; beacon.position.set(r.end[0], 0, r.end[1]);
  $('nav').classList.add('on'); $('navTo').textContent = 'To ' + p.name;
}
function clearRoute() {
  route = null; if (routeMesh) { scene.remove(routeMesh); routeMesh = null; } if (beacon) beacon.visible = false;
  $('nav').classList.remove('on');
}
function remaining(look = 12) {
  const f = focusPos(), P = route.pts, n = P.length / 2;
  let best = routeIdx, bd = Infinity, bt = 0;
  for (let i = Math.max(0, routeIdx - 3); i < Math.min(n - 1, routeIdx + 30); i++) {
    const x1 = P[2 * i], z1 = P[2 * i + 1], dx = P[2 * i + 2] - x1, dz = P[2 * i + 3] - z1, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((f.x - x1) * dx + (f.z - z1) * dz) / L2));
    const d = Math.hypot(f.x - x1 - t * dx, f.z - z1 - t * dz);
    if (d < bd - 1e-6) { bd = d; best = i; bt = t; }
  }
  routeIdx = best;
  const seg = (i) => Math.hypot(P[2 * i + 2] - P[2 * i], P[2 * i + 3] - P[2 * i + 1]);
  let len = seg(best) * (1 - bt);
  for (let i = best + 1; i < n - 1; i++) len += seg(i);
  let i = best, along = seg(best) * bt + look;
  while (i < n - 2 && along > seg(i)) { along -= seg(i); i++; }
  const fr = Math.min(1, along / (seg(i) || 1));
  return { off: bd, len: len + bd, ax: P[2 * i] + (P[2 * i + 2] - P[2 * i]) * fr, az: P[2 * i + 1] + (P[2 * i + 3] - P[2 * i + 1]) * fr };
}
function updateNav(dt, t) {
  chevron.offset.y = -((t * 0.9) % 1);
  if (beacon && beacon.visible) beacon.children[0].scale.setScalar(1 + 0.08 * Math.sin(t * 4));
  acts?.update(dt);
  if (!route) return;
  const r = remaining(), f = focusPos();
  $('navArrow').style.transform = `rotate(${arrowFor(r.ax, r.az)}rad)`;
  const md = ride ? ride.mode : 'walk', perMin = md === 'walk' ? 80 : MODES[md].max * 60 * 0.6;
  const mins = Math.max(1, Math.round(r.len / perMin));
  $('navInfo').textContent = `${r.len < 1000 ? Math.round(r.len / 5) * 5 + ' m' : (r.len / 1000).toFixed(1) + ' km'} · about ${mins} min ${md === 'walk' ? 'walk' : md === 'drone' ? 'by drone' : 'by ' + MODES[md].label.toLowerCase()}`;
  const p = route.place;
  if (!acts?.active && (Math.hypot(route.end[0] - f.x, route.end[1] - f.z) < 7 || Math.hypot(p.x - f.x, p.z - f.z) < p.r + 4)) { toast(`You've arrived at ${p.name}`); sfx.chime(); clearRoute(); return; }
  rerouteT -= dt;
  if (r.off > 20 && rerouteT <= 0) { rerouteT = 1.5; guideTo(p); }
}

// ---------- my real location (GPS), like a phone's maps app
// "My location" puts you where you really are on campus and follows you as you walk: the
// avatar walks to each new GPS fix, the route reroutes when you leave it, and you arrive like
// in a maps app. Off campus you can set your spot on the map or simulate a walk instead.
let loc = null, live = false, liveTarget = null, accRing = null, pickSpot = false;
function setupLocator() {
  loc = createLocator(campus.bounds, {
    fix(L, src) {
      liveTarget = { x: L.x, z: L.z };
      if (src === 'first') {
        if (ride.mode === 'drone' || ride.mode !== 'walk') setMode('walk', true);
        const [fx, fz] = freeSpot(L.x, L.z); teleport(fx, fz); liveTarget = { x: fx, z: fz };
        live = true; showLive();
        toast(L.mode === 'manual' ? 'This is you. Pick a place with Find, then walk there.' : L.mode === 'sim' ? 'Simulated walk started' : 'Found you. Pick a place with Find and start walking.');
      }
      showLive();
    },
    away(km) { openLocDlg('away', km); },
    error(code) { openLocDlg(code); },
    stop() { live = false; liveTarget = null; showLive(); },
    simDone() { toast('Simulated walk finished'); },
  });
  accRing = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#2f9bff', transparent: true, opacity: 0.18, depthWrite: false, fog: false }));
  accRing.rotation.x = -Math.PI / 2; accRing.position.y = 0.12; accRing.renderOrder = 8; accRing.visible = false; scene.add(accRing);
}
function showLive() {
  const on = !!loc && loc.L.mode !== 'off';
  $('live').classList.toggle('on', on);
  if (!on) { if (accRing) accRing.visible = false; return; }
  const L = loc.L, what = L.mode === 'sim' ? 'Simulated GPS' : L.mode === 'manual' ? 'Your spot (set by hand)' : L.mode === 'waiting' ? 'Finding you…' : 'Live location';
  $('liveTxt').textContent = live ? `${what}${L.mode === 'gps' || L.mode === 'sim' ? ` · ±${Math.round(L.acc)} m` : ''}` : `${what} · paused`;
  $('liveGo').style.display = live ? 'none' : '';
}
function startLocate() {
  initAudio();
  if (loc.L.mode === 'gps' || loc.L.mode === 'sim') { live = true; showLive(); return; }
  loc.startGPS(); showLive();
}
function openLocDlg(kind, km) {
  const msg = {
    away: [`You're ${km == null ? 'far' : km > 100 ? Math.round(km).toLocaleString() + ' km' : km.toFixed(1) + ' km'} from UTA`, 'Your live location works once you are on or near campus. Until then, set your spot on the map or try a simulated walk.'],
    denied: ['Location is turned off for this site', 'Allow location for this page in your browser settings (iPhone Safari: tap aA, then Website Settings, then Location), then tap My location again.'],
    insecure: ['Location needs a secure link', 'Open the game from its https:// address (the GitHub Pages link) to use your location.'],
    nogps: ['This browser has no location', 'Set your spot on the map instead.'],
    timeout: ['Could not find you', 'GPS took too long. Step outside or near a window and try again, or set your spot on the map.'],
    unavailable: ['Could not find you', 'Your device did not give a location. Try again, or set your spot on the map.'],
  }[kind] || ['Location', ''];
  $('locH').textContent = msg[0]; $('locP').textContent = msg[1];
  $('locDlg').classList.add('open'); keys.clear();
}
function stopLive() { loc?.stop(); live = false; liveTarget = null; showLive(); }
// Each frame while live: walk the avatar toward the latest fix (jump if far), face the way you move,
// or your compass heading when you stand still.
function followLive(dt) {
  if (!live || !liveTarget) return false;
  const dx = liveTarget.x - pos.x, dz = liveTarget.z - pos.z, d = Math.hypot(dx, dz);
  if (d > 40) { const [fx, fz] = freeSpot(liveTarget.x, liveTarget.z); pos.set(fx, 0, fz); snapCam = true; return true; }
  const want = d < 0.6 ? 0 : Math.min(d * 1.2, d > 8 ? 4.5 : 1.6);
  const k = 1 - Math.exp(-dt * 6);
  vel.x += ((d > 0.01 ? dx / d : 0) * want - vel.x) * k; vel.z += ((d > 0.01 ? dz / d : 0) * want - vel.z) * k;
  let nx = pos.x + vel.x * dt, nz = pos.z + vel.z * dt;
  [nx, nz] = campus.walls.resolve(nx, nz, 0.35);
  speedNow = Math.hypot(nx - pos.x, nz - pos.z) / Math.max(dt, 1e-4);
  pos.x = nx; pos.z = nz;
  let face = null;
  if (speedNow > 0.3) face = Math.atan2(vel.x, vel.z);
  else if (loc.L.heading != null) face = Math.PI - loc.L.heading * Math.PI / 180;   // compass: 0 = north = -z
  if (face != null) { let a = face - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); yaw += a * Math.min(1, dt * 5); }
  if (performance.now() - lastDrag > 1500 && camMode === 'third') { let a = yaw - camYaw; a = Math.atan2(Math.sin(a), Math.cos(a)); camYaw += a * Math.min(1, dt * 1.5); }
  accRing.visible = true; accRing.position.set(loc.L.x, 0.12, loc.L.z); accRing.scale.setScalar(Math.max(2, Math.min(60, loc.L.acc)));
  return true;
}
$('locBtn').onclick = startLocate;
$('liveX').onclick = stopLive;
$('liveGo').onclick = () => { live = true; showLive(); };
$('locClose').onclick = () => $('locDlg').classList.remove('open');
$('locMap').onclick = () => { $('locDlg').classList.remove('open'); pickSpot = true; $('map').querySelector('.t2').textContent = 'Tap where you are · Esc to cancel'; if (!$('map').classList.contains('open')) toggleMap(); };
$('locSim').onclick = () => {
  $('locDlg').classList.remove('open');
  if (!route) { toast('Pick a destination first: Find, then Guide me. Then tap My location → Simulate.'); openFind(); return; }
  const pts = route.pts.slice(); loc.simulate(pts, pos.x, pos.z);
};

// ---------- places discovered and the horseshoe hunt
// Walking up to a campus building marks it discovered (kept in this browser). Twelve blue-and-orange
// horseshoes are hidden beside buildings around campus; walk or ride through one to collect it.
const found = new Set((() => { try { return JSON.parse(localStorage.getItem('uta-sim-found') || '[]'); } catch (e) { return []; } })());
const shoesGot = new Set((() => { try { return JSON.parse(localStorage.getItem('uta-sim-shoes') || '[]'); } catch (e) { return []; } })());
let campusNamed = [], shoes = [];
function setupHunt() {
  campusNamed = named.filter(n => n.campus);
  // pick 12 buildings spread across campus (stable on every visit), and a clear spot beside each
  const cand = campusNamed.slice().sort((a, b) => ((a.x * 73.1 + a.z * 19.7) % 97) - ((b.x * 73.1 + b.z * 19.7) % 97));
  const picked = [];
  for (const n of cand) { if (picked.length >= 12) break; if (picked.every(p => Math.hypot(p.x - n.x, p.z - n.z) > 110)) picked.push(n); }
  const geo = new THREE.TorusGeometry(0.42, 0.09, 10, 24, Math.PI * 1.45);
  const mat = new THREE.MeshStandardMaterial({ color: '#f58025', emissive: '#f58025', emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.3 });
  const ringM = new THREE.MeshBasicMaterial({ color: '#2f9bff', transparent: true, opacity: 0.55, depthWrite: false });
  picked.forEach((n, i) => {
    let spot = null;
    for (let k = 0; k < 16 && !spot; k++) {
      const a = k * Math.PI / 8 + i, d = n.r + 6 + (k % 3) * 3, x = n.x + Math.cos(a) * d, z = n.z + Math.sin(a) * d;
      if (campus.insideBuilding(x, z) < 0 && campus.walls.clearance(x, z, 3) > 1.5 && campus.roads.clearance(x, z, 2) > 1) spot = [x, z];
    }
    if (!spot) return;
    const g = new THREE.Group(); g.position.set(spot[0], 1.1, spot[1]);
    const shoe = new THREE.Mesh(geo, mat); shoe.rotation.z = Math.PI * 0.72; shoe.castShadow = true; g.add(shoe);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 32), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = -1.05; g.add(ring);
    const id = n.n;
    g.visible = !shoesGot.has(id); scene.add(g);
    shoes.push({ id, g, near: n.n });
  });
  showHunt();
}
function showHunt() {
  $('disc').textContent = `${found.size} / ${campusNamed.length} places · 🐴 ${shoesGot.size} / ${shoes.length}`;
}
function save(key, set) { try { localStorage.setItem(key, JSON.stringify([...set])); } catch (e) { /* storage unavailable */ } }
function updateHunt(dt, t) {
  const f = focusPos(), low = ride.mode !== 'drone' || drone.pos.y < 4;
  for (const sh of shoes) {
    if (!sh.g.visible) continue;
    sh.g.rotation.y += dt * 1.6; sh.g.children[0].position.y = Math.sin(t * 2 + sh.g.position.x) * 0.15;
    if (low && Math.hypot(sh.g.position.x - f.x, sh.g.position.z - f.z) < 2.4) {
      sh.g.visible = false; shoesGot.add(sh.id); save('uta-sim-shoes', shoesGot); sfx.chime?.(); showHunt();
      toast(shoesGot.size === shoes.length ? `🎉 All ${shoes.length} horseshoes found! You know this campus.` : `🐴 Horseshoe ${shoesGot.size} / ${shoes.length} · near ${sh.near}`);
    }
  }
}
function checkDiscovered() {
  const f = focusPos();
  for (const n of campusNamed) {
    if (found.has(n.n) || Math.hypot(n.x - f.x, n.z - f.z) > n.r + 14) continue;
    found.add(n.n); save('uta-sim-found', found); showHunt();
    toast(`📍 Discovered ${n.n}${CODES[n.n] ? ' (' + CODES[n.n] + ')' : ''} · ${found.size} / ${campusNamed.length}`);
    break;
  }
}

// ---------- fly-in when you press Play: from high over campus down to your character
let introT = 0; const introFrom = new THREE.Vector3(), introLook = new THREE.Vector3();
function startIntro() {
  if (S.reduceMotion) return;
  introT = 3.2; introFrom.set(pos.x - 220, 260, pos.z + 260);
}

// ---------- weather: live Arlington conditions, or one picked in Settings (O cycles)
let weatherT = 0;
const WEATHER_ORDER = ['live', 'clear', 'cloudy', 'rain', 'storm', 'fog', 'snow'];
function applyWeather() { weather.set(S.weather); weatherT = 4; }
function cycleWeather() {
  S.weather = WEATHER_ORDER[(WEATHER_ORDER.indexOf(S.weather) + 1) % WEATHER_ORDER.length];
  saveSettings(S); applyWeather();
  toast(S.weather === 'live' ? `Live Arlington weather: ${weather.label()}` : `Weather: ${PRESETS[S.weather].label}`);
}
weather.fetchLive().then(() => { applyWeather(); });
setInterval(() => weather.fetchLive().then(ok => { if (ok && S.weather === 'live') weatherT = 4; }), 15 * 60 * 1000);
applyWeather();

// ---------- other players on campus (multiplayer)
// Other students appear as their own characters and vehicles, with an automatic name and a speech
// bubble for quick messages. Positions are smoothed between the five updates a second.
const remotes = new Map();
const mp = createMultiplayer({
  status(M) { showOnline(); if (M.status === 'unavailable') toast('Multiplayer could not connect on this network'); if (M.status === 'full') toast('Campus is full right now, playing solo'); },
  players() { showOnline(); },
  message(id, k) { const r = remotes.get(id); if (r) { r.say = QUICK[k]; r.sayT = 5; } sfx.ui?.(); },
});
function mpState() {
  const d = ride.mode === 'drone';
  return { look, x: d ? drone.pos.x : pos.x, z: d ? drone.pos.z : pos.z, y: d ? drone.pos.y : 0, yaw: d ? drone.yaw : yaw, m: ride.mode, v: d ? drone.vel.length() : ride.mode === 'walk' ? speedNow : ride.speed };
}
function showOnline() {
  const el = $('online'); if (!el) return;
  const n = mp.count();
  el.className = mp.status;
  el.querySelector('b').textContent = mp.status === 'online' ? `${n} on campus` : mp.status === 'connecting' ? 'Connecting…' : 'Offline';
  el.style.display = S.online ? '' : 'none';
}
function startOnline() { if (S.online) mp.start(mpState); else mp.stop(); showOnline(); }
function sayQuick(k) { if (mp.say(k)) { mySay = QUICK[k]; mySayT = 5; $('say').classList.remove('open'); } else toast('Nobody else is online right now'); }
let mySay = '', mySayT = 0;
$('say').innerHTML = QUICK.map((q, i) => `<button data-k="${i}"><span class="keyhint">${i + 1}</span> ${q}</button>`).join('');
$('say').addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (b) sayQuick(+b.dataset.k); });
$('online').onclick = () => $('say').classList.toggle('open');
function updateRemotes(dt, t) {
  for (const [id, p] of mp.players) {
    let r = remotes.get(id);
    if (!r) {
      const person = personFromLook(p.look), rr = new Ride(scene);
      rr.set('walk', person, new THREE.Vector3(p.x, 0, p.z), p.yaw);
      const tag = document.createElement('div'); tag.className = 'ptag'; $('labels').appendChild(tag);
      r = { person, ride: rr, x: p.x, z: p.z, y: p.y, yaw: p.yaw, m: 'walk', phase: 0, tag, say: '', sayT: 0, drone: null };
      remotes.set(id, r);
    }
    if (p.m !== r.m) {
      r.m = p.m;
      if (r.drone) r.drone.visible = false;
      if (p.m === 'drone') { r.drone = r.ride.model('drone').group; r.drone.visible = true; r.person.root.visible = false; }
      else { r.person.root.visible = true; r.ride.set(p.m, r.person, new THREE.Vector3(r.x, 0, r.z), r.yaw); }
    }
    const k = 1 - Math.exp(-dt * 8);
    if (Math.hypot(p.x - r.x, p.z - r.z) > 30) { r.x = p.x; r.z = p.z; }
    r.x += (p.x - r.x) * k; r.z += (p.z - r.z) * k; r.y += (p.y - r.y) * k;
    let dy = p.yaw - r.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.yaw += dy * k;
    const sp = Math.abs(p.v);
    if (r.m === 'drone') { r.drone.position.set(r.x, r.y, r.z); r.drone.rotation.set(0, r.yaw, 0); }
    else if (r.m === 'walk') {
      r.phase += dt * (sp > 0.2 ? 2.2 + sp * 1.75 : 0);
      r.person.root.position.set(r.x, 0, r.z); r.person.root.rotation.y = r.yaw;
      r.person.pose({ phase: r.phase, blend: THREE.MathUtils.clamp(sp / 6.5, 0, 1) * (sp > 3 ? 1 : 0.75), time: t });
    } else { r.ride.speed = p.v; r.ride.animate(dt, r.person, new THREE.Vector3(r.x, 0, r.z), r.yaw, t); }
    if (r.sayT > 0) r.sayT -= dt;
  }
  for (const [id, r] of remotes) if (!mp.players.has(id)) {
    scene.remove(r.person.root); for (const k in r.ride.models) scene.remove(r.ride.models[k].group);
    r.tag.remove(); remotes.delete(id);
  }
  if (mySayT > 0) mySayT -= dt;
  // name tags and speech bubbles
  for (const [id, r] of remotes) {
    const p = mp.players.get(id);
    tv.set(r.x, (r.m === 'drone' ? r.y : 0) + 2.4, r.z).project(camera);
    const dist = Math.hypot(r.x - pos.x, r.z - pos.z);
    if (tv.z > 1 || Math.abs(tv.x) > 1.1 || Math.abs(tv.y) > 1.1 || dist > 120) { r.tag.style.display = 'none'; continue; }
    r.tag.style.display = 'block';
    r.tag.style.left = ((tv.x + 1) / 2 * innerWidth) + 'px'; r.tag.style.top = ((1 - tv.y) / 2 * innerHeight) + 'px';
    r.tag.innerHTML = (r.sayT > 0 ? `<i>${r.say}</i>` : '') + `<b></b>`;
    r.tag.querySelector('b').textContent = p?.n || 'Maverick';
    r.tag.style.opacity = String(THREE.MathUtils.clamp(1.3 - dist / 120, 0.35, 1));
  }
  const myTag = $('mytag');
  if (mySayT > 0 && state === 'play') {
    tv.set(pos.x, 2.4, pos.z).project(camera);
    myTag.style.display = 'block'; myTag.textContent = mySay;
    myTag.style.left = ((tv.x + 1) / 2 * innerWidth) + 'px'; myTag.style.top = ((1 - tv.y) / 2 * innerHeight) + 'px';
  } else myTag.style.display = 'none';
}
function drawRemoteDots(g, toX, toY, r) {
  g.fillStyle = '#2f9bff'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, r * 0.4);
  for (const p of mp.players.values()) { g.beginPath(); g.arc(toX(p.x), toY(p.z), r, 0, 7); g.fill(); g.stroke(); }
}

// ---------- moving around
function freeSpot(x, z) {
  const ok = (a, b) => campus.insideBuilding(a, b) < 0 && campus.walls.clearance(a, b, 2) > 0.9;
  if (ok(x, z)) return [x, z];
  for (let r = 2; r < 160; r += 2) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (ok(px, pz)) return [px, pz]; }
  return [x, z];
}
function teleport(x, z, faceX, faceZ) {
  if (ride?.mode === 'drone') setMode('walk');
  const [fx, fz] = freeSpot(x, z);
  seated = null;
  pos.set(fx, 0, fz); vel.set(0, 0, 0); vy = 0;
  if (faceX !== undefined) { yaw = Math.atan2(faceX - fx, faceZ - fz); camYaw = yaw; }
  if (!ride || ride.mode === 'walk') { player.root.position.copy(pos); player.root.rotation.y = yaw; } else { ride.speed = 0; ride.animate(0, player, pos, yaw, 0); }
  snapCam = true;
}
// A sidewalk point with the whole building in view: on the walk network, 15-40 m from its walls.
function startSpot(p) {
  const wallDist = (x, z) => Math.min(...p.targets.map(([tx, tz]) => Math.hypot(tx - x, tz - z)));
  const a0 = Math.random() * Math.PI * 2;
  for (const want of [28, 20, 36]) for (let k = 0; k < 16; k++) {
    const a = a0 + k / 16 * Math.PI * 2;
    const n = graph.nearest(p.x + Math.cos(a) * (p.r + want), p.z + Math.sin(a) * (p.r + want), 30);
    if (n < 0) continue;
    const x = graph.x[n], z = graph.z[n], d = wallDist(x, z);
    if (d < 15 || d > 40 || campus.insideBuilding(x, z) >= 0) continue;
    // the first wall on the way to the building's centre must be the building's own
    const t = campus.walls.firstHit(x, z, 1.7, p.x, p.z, 1.7);
    const hx = x + (p.x - x) * t, hz = z + (p.z - z) * t;
    if (t < 1 && wallDist(hx, hz) > 4 && !campus.walls.near(hx, hz, 0.5).size) continue;
    if (t < 1 && Math.hypot(hx - x, hz - z) < d - 3) continue;
    return [x, z];
  }
  return [p.x + Math.cos(a0) * (p.r + 20), p.z + Math.sin(a0) * (p.r + 20)];
}
function unstuck() {
  const n = graph.nearest(pos.x, pos.z, 400);
  if (n >= 0) teleport(graph.x[n], graph.z[n]);
  toast('Moved you to the nearest path');
}
function focusPos() { return ride?.mode === 'drone' ? drone.pos : pos; }
function setMode(m, force = false) {
  if (!ride || (m === ride.mode && !force)) return;
  if (ride.mode === 'drone') { const d = ride.model('drone'); d.group.visible = false; d.remote.parent?.remove(d.remote); drone.flying = false; camMode = 'third'; }
  if (camMode === 'third' && camPitch < 0.05) camPitch = 0.24;
  seated = null; vel.set(0, 0, 0); vy = 0; pos.y = 0;
  if (m === 'drone') {
    ride.set('walk', player, pos, yaw); ride.mode = 'drone';
    const d = ride.model('drone'); d.group.visible = true;
    drone.pos.set(pos.x + Math.sin(yaw) * 1.6, 0.12, pos.z + Math.cos(yaw) * 1.6); drone.yaw = yaw; drone.vel.set(0, 0, 0); drone.flying = false;
    d.group.position.copy(drone.pos); d.group.rotation.set(0, drone.yaw, 0);
    d.remote.position.set(0, 0.22, 0.32); player.spine.add(d.remote);
    camDist = MODES.drone.cam; camYaw = yaw;
    $('gauge').classList.add('on');
  } else { ride.set(m, player, pos, yaw); camDist = MODES[m].cam; $('gauge').classList.remove('on'); }
  for (const b of $('modes').children) b.classList.toggle('on', b.dataset.m === m);
  document.body.classList.toggle('drone', m === 'drone');
  const k = (a) => keysFor(S, a).map(c => c.replace(/^Key/, '').replace('ShiftLeft', 'Shift').replace('Space', 'Space'))[0];
  $('hint').innerHTML = m === 'walk'
    ? `<kbd>${k('forward')}</kbd><kbd>${k('left')}</kbd><kbd>${k('back')}</kbd><kbd>${k('right')}</kbd> walk · <kbd>${k('sprint')}</kbd> run · <kbd>${k('jump')}</kbd> jump · <kbd>${k('interact')}</kbd> interact · <kbd>${k('camera')}</kbd> camera · <kbd>${k('find')}</kbd> find · <kbd>${k('timetable')}</kbd> classes · <kbd>Esc</kbd> menu`
    : m === 'drone'
      ? `<kbd>${k('jump')}</kbd> up · <kbd>${k('sprint')}</kbd> down · <kbd>${k('forward')}</kbd><kbd>${k('back')}</kbd> fly · <kbd>${k('left')}</kbd><kbd>${k('right')}</kbd> turn · <kbd>${k('camera')}</kbd> drone camera · <kbd>1</kbd> land and walk`
      : `<kbd>${k('forward')}</kbd> go · <kbd>${k('back')}</kbd> brake · <kbd>${k('left')}</kbd><kbd>${k('right')}</kbd> steer · <kbd>${k('sprint')}</kbd> ${m === 'horse' ? 'gallop' : 'faster'} · <kbd>${k('camera')}</kbd> camera · <kbd>1</kbd> walk`;
  toast(m === 'walk' ? 'Walking' : m === 'drone' ? `Drone ready. Press ${k('jump')} to lift off.` : 'Riding a ' + MODES[m].label.toLowerCase());
  sfx.click();
}
for (const [k, m] of Object.entries(MODES)) {
  const b = el('button', k === 'walk' ? 'on' : ''); b.dataset.m = k;
  const kb = el('kbd', '', m.key); b.append(kb, ' ' + m.label);
  b.onclick = () => setMode(k); $('modes').appendChild(b);
}

// ---------- input
const keys = new Set();
const down = (a) => keysFor(S, a).some(k => keys.has(k));
const is = (a, e) => keysFor(S, a).includes(e.code);
function startGame() {
  if ($('go').textContent === 'RESUME') { resume(); return; }
  initAudio();
  const p = startPlace || places[0];
  const [sx, sz] = startSpot(p);
  teleport(sx, sz, p.x, p.z);
  $('title').style.display = 'none'; document.body.classList.add('playing'); state = 'play';
  toast(`Welcome to ${p.name}`);
  showHowTo(false);
  setMode('walk', true); updateNextClass();
  startOnline(); startIntro();
}
$('go').onclick = startGame;
function resume() { $('pause').classList.remove('open'); $('title').style.display = 'none'; document.body.classList.add('playing'); state = 'play'; }
function pause() { state = 'paused'; keys.clear(); $('pause').classList.add('open'); }
function anyPanel() { return ['find', 'map', 'classes', 'acts', 'settings', 'creator', 'pause', 'howto', 'info', 'done', 'locDlg', 'res'].find(id => $(id).classList.contains('open')); }
function closePanel(id) { if (id === 'map') toggleMap(); else if (id === 'find') closeFind(); else { $(id).classList.remove('open'); if (id === 'pause') resume(); } }
addEventListener('keydown', (e) => {
  initAudio();
  if (e.target.tagName === 'INPUT') { if (e.code === 'Escape') closeFind(); return; }
  if (state !== 'play') { if (state === 'paused' && e.code === 'Escape' && !$('settings').classList.contains('open') && !$('creator').classList.contains('open')) resume(); return; }
  if (e.code === 'Escape') { const p = anyPanel(); if (p) closePanel(p); else pause(); return; }
  if (anyPanel() && !['map'].includes(anyPanel())) { if (is('find', e) && anyPanel() === 'find') closeFind(); return; }
  if ($('say').classList.contains('open') && /^Digit[1-8]$/.test(e.code)) { e.preventDefault(); sayQuick(+e.code.slice(5) - 1); return; }
  if (introT > 0) introT = 0.001;
  keys.add(e.code);
  if (is('say', e)) { e.preventDefault(); if (!S.online) toast('Turn on Play online in Settings to talk to other players'); else $('say').classList.toggle('open'); }
  if (is('weather', e)) cycleWeather();
  if (is('map', e)) toggleMap();
  if (is('find', e)) { e.preventDefault(); openFind(); }
  if (is('timetable', e)) showClasses();
  if (is('activities', e)) showActs();
  if (is('settings', e)) showSettings();
  if (is('photo', e)) document.body.classList.toggle('photo');
  if (is('mute', e)) toast(toggleMute() ? 'Sound off' : 'Sound on');
  if (is('camera', e)) toggleCamera();
  if (is('time', e)) cycleTime();
  if (is('interact', e)) doInteract();
  if (is('cycle', e)) { nearIdx++; }
  if (is('sprint', e) && S.sprintMode === 'toggle') sprintLatch = !sprintLatch;
  if (e.code === 'KeyG') { if (!acts.active) acts.start(acts.byId('mavrun')); }
  const mk = Object.keys(MODES).find(k => 'Digit' + MODES[k].key === e.code);
  if (mk) setMode(mk);
  if (is('jump', e) && ride.mode === 'walk' && pos.y <= 0.001 && !seated) { vy = 4.2; sfx.jump(); }
  if (is('jump', e) && ride.mode === 'drone' && !drone.flying) { drone.flying = true; toast('Lift-off!'); }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let drag = null, lastDrag = 0;
canvas.addEventListener('pointerdown', (e) => { initAudio(); if (state === 'play') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  camYaw -= (e.clientX - drag.x) * 0.0055 * S.sens;
  camPitch = THREE.MathUtils.clamp(camPitch + (e.clientY - drag.y) * 0.004 * S.sens * (S.invertY ? -1 : 1), camMode === 'first' || camMode === 'fpv' ? -1.2 : 0.04, 1.35);
  drag.x = e.clientX; drag.y = e.clientY; lastDrag = performance.now();
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { camDist = THREE.MathUtils.clamp(camDist * (1 + Math.sign(e.deltaY) * 0.12), 2.5, 60); }, { passive: true });
const joy = { x: 0, y: 0, id: null };
$('joy').addEventListener('pointerdown', (e) => { joy.id = e.pointerId; $('joy').setPointerCapture(e.pointerId); moveJoy(e); });
$('joy').addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) moveJoy(e); });
$('joy').addEventListener('pointerup', () => { joy.id = null; joy.x = joy.y = 0; $('knob').style.transform = ''; });
function moveJoy(e) {
  const r = $('joy').getBoundingClientRect(); let dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  joy.x = dx; joy.y = dy; $('knob').style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
}
let touchRun = false;
$('bRun').onclick = () => { touchRun = !touchRun; $('bRun').classList.toggle('on', touchRun); };
$('bLoc').onclick = () => startLocate(); $('bMap').onclick = () => toggleMap(); $('bFind').onclick = () => openFind(); $('bUse').onclick = () => doInteract(); $('bMenu').onclick = () => pause();
$('bUp').addEventListener('pointerdown', () => { keys.add('Space'); if (ride.mode === 'drone') drone.flying = true; }); $('bUp').addEventListener('pointerup', () => keys.delete('Space'));
$('bDown').addEventListener('pointerdown', () => keys.add('ShiftLeft')); $('bDown').addEventListener('pointerup', () => keys.delete('ShiftLeft'));

function toggleCamera() {
  if (ride.mode === 'drone') { camMode = camMode === 'fpv' ? 'third' : 'fpv'; toast(camMode === 'fpv' ? "Drone's-eye view" : 'Chase view'); camPitch = camMode === 'fpv' ? -0.25 : 0.3; return; }
  camMode = camMode === 'first' ? 'third' : 'first';
  camPitch = camMode === 'first' ? 0 : 0.24;
  if (camMode === 'third') camDist = MODES[ride.mode].cam;
  toast(camMode === 'first' ? 'First-person view' : 'Third-person view');
}
const TIME_STEPS = [[8 * 60, 'Morning'], [12 * 60 + 30, 'Midday'], [17 * 60 + 10, 'Golden hour'], [21 * 60 + 30, 'Night']];
function cycleTime() {
  if (S.clock === 'real') { S.clock = 'game'; gameMin = arlingtonNow().minutes; }
  const nxt = TIME_STEPS.find(([m]) => m > gameMin + 5) || TIME_STEPS[0];
  gameMin = nxt[0]; updateSun(); toast(`${nxt[1]} · ${fmtClock(gameMin)}`);
}

// ---------- interacting with the world
let nearIdx = 0, nearList = [];
function updateNearby() {
  if (ride.mode === 'drone' || !details) { nearList = []; $('prompt').classList.remove('on'); return; }
  nearList = details.interact.filter(i => Math.hypot(i.x - pos.x, i.z - pos.z) < (i.kind === 'building' ? 4 : 2.4)).sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z));
  if (seated) nearList = [{ kind: 'stand', label: 'Stand up' }];
  if (!nearList.length) { $('prompt').classList.remove('on'); return; }
  const it = nearList[nearIdx % nearList.length];
  const k = keysFor(S, 'interact')[0].replace('Key', '');
  $('prompt').textContent = `${k} · ${it.label}${nearList.length > 1 ? `   (${keysFor(S, 'cycle')[0].replace('Key', '')} for more)` : ''}`;
  $('prompt').classList.add('on');
}
function doInteract() {
  if (!nearList.length) return;
  const it = nearList[nearIdx % nearList.length];
  if (it.kind === 'stand') { seated = null; return; }
  if (it.kind === 'bench') { seated = { x: it.x, z: it.z, yaw: it.yaw }; if (ride.mode !== 'walk') setMode('walk'); toast('Taking a break. Move to stand up.'); return; }
  if (it.kind === 'water') { sfx.sip(); toast('Refreshing. Stay hydrated in the Texas heat!'); return; }
  if (it.kind === 'rack') { setMode('bike'); return; }
  if (it.kind === 'repair') { sfx.bell(); toast('Tyres pumped. Ride safe!'); return; }
  if (it.kind === 'building') showInfo(it.data);
}
function showInfo(d) {
  const p = places.find(q => q.name === d.name);
  const box = $('info'); box.replaceChildren(); box.classList.add('open');
  const x = el('button', 'x', '×'); x.onclick = () => box.classList.remove('open');
  box.append(x, el('div', 'kicker', d.code ? 'BUILDING ' + d.code : 'UTA BUILDING'), el('h3', 'serif', d.name));
  const classes = loadClasses().filter(c => c.building === d.name);
  box.append(el('p', '', classes.length ? `You have ${classes.length} class${classes.length > 1 ? 'es' : ''} here: ${classes.map(c => c.course).join(', ')}.` : "You don't have classes here yet."));
  const add = el('button', 'g', 'Add a class here'); add.onclick = () => { box.classList.remove('open'); showClasses(); setTimeout(() => { const w = document.querySelector('#classes .tt-in[list]'); if (w) w.value = (d.code ? d.code + ' ' : d.name + ' '); }, 0); };
  const near = el('button', 't', 'Food nearby'); near.onclick = () => { box.classList.remove('open'); cat = 'food'; [...$('cats').children].forEach(c => c.classList.toggle('on', c.textContent === 'Food & coffee')); openFind(); };
  box.append(add, near);
  void p;
}

// ---------- panels: classes, activities, pause, how to play, finish
let nextC = null;
function updateNextClass() {
  const n = nextClass(loadClasses()); nextC = n;
  if (!n) { $('next').classList.remove('on'); return; }
  $('nextTitle').textContent = n.c.course;
  $('nextInfo').textContent = `${describeWhen(n)} · ${n.c.building ? (CODES[n.c.building] || n.c.building) : ''} ${n.c.room || ''}`;
  $('next').classList.add('on');
}
setInterval(() => { if (state === 'play') updateNextClass(); }, 20000);
$('nextGo').onclick = () => { if (nextC) guideTo(places.find(p => p.name === nextC.c.building)); };
function showClasses() { keys.clear(); openTimetable(places, (c) => guideTo(places.find(p => p.name === c.building)), updateNextClass); }
function showActs() {
  keys.clear();
  const box = $('acts'); box.replaceChildren(); box.classList.add('open');
  const x = el('button', 'x', '×'); x.onclick = () => box.classList.remove('open');
  box.append(x, el('h3', '', 'Activities'));
  for (const d of acts.list()) {
    const row = el('div', 'res'), nm = el('div', 'nm');
    nm.append(el('b', '', d.title), el('span', '', d.blurb + (d.best ? ` · Best ${d.best}` : '')));
    const go = el('button', 'g', 'Start'); go.onclick = () => { box.classList.remove('open'); acts.start(d); };
    row.append(nm, go); box.append(row);
  }
  if (acts.active) { const s = el('button', 't wide', 'Stop the current activity'); s.onclick = () => { acts.stop(); box.classList.remove('open'); }; box.append(s); }
}
$('again').onclick = () => { $('done').classList.remove('open'); };
$('resClose').onclick = () => $('res').classList.remove('open');
$('bSay').onclick = () => { if (!S.online) toast('Turn on Play online in Settings'); else $('say').classList.toggle('open'); };
$('roam').onclick = () => { $('done').classList.remove('open'); showActs(); };
const PAUSE = [
  ['Resume', () => resume(), 'Esc'], ['Map', () => { resume(); toggleMap(); }, 'M'], ['Activities', () => { resume(); showActs(); }, 'J'],
  ['My classes', () => { resume(); showClasses(); }, 'K'], ['Your character', () => openCreator((l) => { look = l; rebuildPlayer(); }), ''],
  ['Controls & Settings', () => showSettings(), 'H'], ['Campus resources', () => { $('res').classList.add('open'); }, ''], ['Get unstuck', () => { resume(); unstuck(); }, ''],
  ['How to play', () => { resume(); showHowTo(true); }, ''], ['Back to home screen', () => { $('pause').classList.remove('open'); state = 'title'; $('title').style.display = 'flex'; document.body.classList.remove('playing'); $('go').textContent = 'RESUME'; }, ''],
];
for (const [t, f, k] of PAUSE) { const b = el('button', 'prow'); b.append(el('span', '', t)); if (k) b.append(el('kbd', '', k)); b.onclick = f; $('pmenu').append(b); }
const bug = el('a', 'prow', 'Report a bug'); bug.href = 'https://github.com/sxp6664/uta-sim/issues/new'; bug.target = '_blank'; bug.rel = 'noopener'; $('pmenu').append(bug);
function showHowTo(force) {
  let seen = false; try { seen = !!localStorage.getItem('uta-sim-howto'); } catch (e) { /* ignore */ }
  if (seen && !force) return;
  $('howto').classList.add('open');
  try { localStorage.setItem('uta-sim-howto', '1'); } catch (e) { /* ignore */ }
}
$('howtoGo').onclick = () => $('howto').classList.remove('open');

let toastT = 0;
function toast(t) { $('toast').textContent = t; $('toast').style.opacity = 1; toastT = 2.4; }

// ---------- maps
function drawMap() {
  const [x0, z0, x1, z1] = campus.bounds;
  MAPK = 1; map0 = [x0, z0];
  const W = Math.ceil((x1 - x0) * MAPK), H = Math.ceil((z1 - z0) * MAPK);
  mapCanvas = document.createElement('canvas'); mapCanvas.width = W; mapCanvas.height = H;
  const g = mapCanvas.getContext('2d');
  const P = (f) => { g.beginPath(); for (let i = 0; i < f.length; i += 2) { const X = (f[i] - x0) * MAPK, Y = (f[i + 1] - z0) * MAPK; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); };
  g.fillStyle = '#d9d3bf'; g.fillRect(0, 0, W, H);
  const fill = (polys, c) => { g.fillStyle = c; for (const f of polys) { P(f); g.fill(); } };
  fill(world.campus, '#cfe0b4'); fill(world.areas.grass, '#b7d39a'); fill(world.areas.park, '#a9cc8c'); fill(world.areas.pitch, '#8cc06e');
  fill(world.areas.parking, '#c4c1bb'); fill(world.areas.water, '#8fc1e3'); fill(world.areas.plaza, '#e8e1d2');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const lines = (arr, c, k = 1) => { g.strokeStyle = c; for (const r of arr) { g.lineWidth = r.w * MAPK * k; g.beginPath(); for (let i = 0; i < r.p.length; i += 2) { const X = (r.p[i] - x0) * MAPK, Y = (r.p[i + 1] - z0) * MAPK; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); } };
  lines(world.paths, '#efe9dc', 1.2);
  lines(world.roads, '#ffffff', 1.25); lines(world.roads.filter(r => r.w >= 10), '#f6d48f', 1.0);
  for (const b of world.buildings) { g.fillStyle = b.u ? '#c46d45' : '#a59c92'; P(b.p); g.fill(); }
}
function toggleMap() { const m = $('map'), open = !m.classList.contains('open'); m.classList.toggle('open', open); if (open) renderBigMap(); else if (pickSpot) { pickSpot = false; m.querySelector('.t2').innerHTML = MAP_HINT; } }
function renderBigMap() {
  const c = $('mapc'), s = Math.min(innerWidth * 0.94 / mapCanvas.width, innerHeight * 0.82 / mapCanvas.height);
  c.width = Math.round(mapCanvas.width * s * devicePixelRatio); c.height = Math.round(mapCanvas.height * s * devicePixelRatio);
  c.style.width = mapCanvas.width * s + 'px'; c.style.height = mapCanvas.height * s + 'px';
  const g = c.getContext('2d'), k = c.width / mapCanvas.width;
  g.drawImage(mapCanvas, 0, 0, c.width, c.height);
  g.font = `600 ${Math.round(11 * devicePixelRatio)}px -apple-system, Segoe UI, sans-serif`; g.textAlign = 'center';
  const placed = [];
  for (const n of [...named].filter(n => n.campus && n.r > 12).sort((a, b) => b.r - a.r)) {
    const label = CODES[n.n] ? `${n.n} (${CODES[n.n]})` : n.n;
    const X = (n.x - map0[0]) * k, Y = (n.z - map0[1]) * k, w = g.measureText(label).width + 6, hh = 14 * devicePixelRatio;
    if (placed.some(p => Math.abs(p[0] - X) < (p[2] + w) / 2 && Math.abs(p[1] - Y) < hh)) continue;
    placed.push([X, Y, w]);
    g.lineWidth = 3 * devicePixelRatio; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.strokeText(label, X, Y); g.fillStyle = '#3b2416'; g.fillText(label, X, Y);
  }
  if (route) { g.strokeStyle = '#f58025'; g.lineWidth = 4 * devicePixelRatio; g.beginPath(); for (let i = 0; i < route.pts.length; i += 2) { const X = (route.pts[i] - map0[0]) * k, Y = (route.pts[i + 1] - map0[1]) * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); }
  drawRemoteDots(g, (x) => (x - map0[0]) * k, (z) => (z - map0[1]) * k, 5 * devicePixelRatio);
  if (loc && loc.L.mode !== 'off' && loc.L.mode !== 'waiting') {
    const LX = (loc.L.x - map0[0]) * k, LY = (loc.L.z - map0[1]) * k;
    g.fillStyle = 'rgba(47,155,255,0.2)'; g.beginPath(); g.arc(LX, LY, Math.max(8 * devicePixelRatio, loc.L.acc * k), 0, 7); g.fill();
    g.fillStyle = '#1a73e8'; g.strokeStyle = '#fff'; g.lineWidth = 3 * devicePixelRatio; g.beginPath(); g.arc(LX, LY, 7 * devicePixelRatio, 0, 7); g.fill(); g.stroke();
  }
  const f = focusPos(), X = (f.x - map0[0]) * k, Y = (f.z - map0[1]) * k;
  g.save(); g.translate(X, Y); g.rotate(Math.PI - (ride.mode === 'drone' ? drone.yaw : yaw)); g.fillStyle = '#0064b1'; g.strokeStyle = '#fff'; g.lineWidth = 2 * devicePixelRatio;
  const a = 9 * devicePixelRatio; g.beginPath(); g.moveTo(0, -a * 1.3); g.lineTo(a, a); g.lineTo(0, a * 0.4); g.lineTo(-a, a); g.closePath(); g.fill(); g.stroke(); g.restore();
}
const MAP_HINT = $('map').querySelector('.t2').innerHTML;
$('mapc').addEventListener('click', (e) => {
  const r = $('mapc').getBoundingClientRect();
  const x = map0[0] + (e.clientX - r.left) / r.width * mapCanvas.width / MAPK, z = map0[1] + (e.clientY - r.top) / r.height * mapCanvas.height / MAPK;
  if (pickSpot) { pickSpot = false; $('map').querySelector('.t2').innerHTML = MAP_HINT; toggleMap(); loc.setManual(x, z); return; }
  teleport(x, z); toggleMap(); toast('You went there');
});
function drawMini() {
  if (!S.minimap) return;
  const c = $('mini'), g = c.getContext('2d'), W = c.width, R = W / 2, zoom = ride.mode === 'drone' ? 0.8 + 0.6 * Math.max(0, 1 - drone.pos.y / 80) : 1.4;
  const f = focusPos(), heading = ride.mode === 'drone' ? drone.yaw : yaw;
  g.save(); g.clearRect(0, 0, W, W);
  g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#d9d3bf'; g.fillRect(0, 0, W, W);
  g.translate(R, R); g.rotate(Math.PI + camYaw); g.scale(zoom, zoom);
  g.drawImage(mapCanvas, -(f.x - map0[0]) * MAPK, -(f.z - map0[1]) * MAPK);
  if (route) { g.strokeStyle = '#f58025'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < route.pts.length; i += 2) { const X = (route.pts[i] - f.x) * MAPK, Y = (route.pts[i + 1] - f.z) * MAPK; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); }
  if (ride.mode === 'drone') { g.fillStyle = '#23262b'; g.beginPath(); g.arc((pos.x - f.x) * MAPK, (pos.z - f.z) * MAPK, 5, 0, 7); g.fill(); }
  if (loc && loc.L.mode !== 'off' && loc.L.mode !== 'waiting') {
    const X = (loc.L.x - f.x) * MAPK, Y = (loc.L.z - f.z) * MAPK;
    g.fillStyle = 'rgba(47,155,255,0.18)'; g.beginPath(); g.arc(X, Y, Math.max(6, loc.L.acc * MAPK), 0, 7); g.fill();
    g.fillStyle = '#1a73e8'; g.strokeStyle = '#fff'; g.lineWidth = 3 / zoom; g.beginPath(); g.arc(X, Y, 7 / zoom, 0, 7); g.fill(); g.stroke();
  }
  drawRemoteDots(g, (x) => (x - f.x) * MAPK, (z) => (z - f.z) * MAPK, 4.5 / zoom);
  g.restore();
  g.save(); g.translate(R, R); g.rotate(camYaw - heading); g.fillStyle = ride.mode === 'drone' ? '#f58025' : '#0064b1'; g.strokeStyle = '#fff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 5); g.lineTo(-11, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
  const na = Math.PI + camYaw, nx = R + (R - 18) * Math.sin(na), ny = R - (R - 18) * Math.cos(na);
  g.font = 'bold 22px -apple-system, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 4; g.strokeText('N', nx, ny); g.fillText('N', nx, ny);
}

// ---------- labels over nearby buildings
const labelPool = [];
for (let i = 0; i < 7; i++) { const d = document.createElement('div'); $('labels').appendChild(d); labelPool.push(d); }
const tv = new THREE.Vector3();
function updateLabels() {
  if (!S.labels) return;
  const f = focusPos();
  const near = named.filter(n => n.campus && Math.hypot(n.x - f.x, n.z - f.z) < (ride.mode === 'drone' ? 350 : 150)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z)).slice(0, labelPool.length);
  const boxes = [];
  labelPool.forEach((d, i) => {
    const n = near[i];
    if (!n) { d.style.display = 'none'; return; }
    tv.set(n.x, n.h + 3, n.z).project(camera);
    if (tv.z > 1 || Math.abs(tv.x) > 1.1 || Math.abs(tv.y) > 1.1) { d.style.display = 'none'; return; }
    const sx = (tv.x + 1) / 2 * innerWidth, sy = (1 - tv.y) / 2 * innerHeight, w = n.n.length * 7.5;
    if (boxes.some(b => Math.abs(b[0] - sx) < (b[2] + w) / 2 && Math.abs(b[1] - sy) < 20)) { d.style.display = 'none'; return; }
    boxes.push([sx, sy, w]);
    d.style.display = 'block'; d.textContent = CODES[n.n] ? `${n.n} · ${CODES[n.n]}` : n.n; d.className = 'campus';
    d.style.left = sx + 'px'; d.style.top = sy + 'px';
    d.style.opacity = String(THREE.MathUtils.clamp(1.4 - Math.hypot(n.x - f.x, n.z - f.z) / (ride.mode === 'drone' ? 330 : 140), 0.25, 1));
  });
}
function updateWhere() {
  const f = focusPos();
  let best = null, bd = 40;
  for (const n of named) { const d = Math.hypot(n.x - f.x, n.z - f.z) - n.r; if (d < bd) { bd = d; best = n; } }
  const on = campus.onCampus(f.x, f.z);
  $('wk').textContent = on ? 'ON CAMPUS' : 'ARLINGTON, TX';
  $('wn').textContent = best ? best.n : on ? 'UT Arlington' : 'Around campus';
  const m = clockMinutes();
  $('clock').textContent = `${fmtClock(m)} ${sunElev > -3 ? '☀' : '☾'} · ${weather.label()}`;
}

// ---------- the main loop
let snapCam = true, last = performance.now(), hudT = 0, frames = 0, fpsT = 0, fps = 0, nearT = 0;
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3();
function step(dt) {
  const t = performance.now() / 1000;
  // clock and sun
  clockT += dt;
  if (S.clock === 'game') gameMin = (gameMin + dt * S.timeSpeed) % 1440;
  if (clockT > 0.5) { clockT = 0; updateSun(); }
  if (state === 'paused') return;
  if (state !== 'play') {
    const a = t * 0.05;
    camera.position.set(titleCenter.x + Math.sin(a) * 330, 170, titleCenter.z + Math.cos(a) * 330);
    camera.lookAt(titleCenter.x, 10, titleCenter.z);
    scene.fog.near = 450; scene.fog.far = Math.max(2600, S.viewDist);
    sun.position.copy(titleCenter).addScaledVector(lightDir, 300); sun.target.position.copy(titleCenter);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -260; sun.shadow.camera.right = sun.shadow.camera.top = 260; sun.shadow.camera.updateProjectionMatrix();
    details?.update(dt, isNight);
    return;
  }
  scene.fog.near = 180 * weather.fogScale(); scene.fog.far = Math.max(150, S.viewDist * weather.fogScale());
  if (weather.update(dt, camera, isNight) > 0 || weatherT > 0) { updateSun(); }
  weatherT = Math.max(0, weatherT - dt);
  if (sun.shadow.camera.right !== SH) { Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH }); sun.shadow.camera.updateProjectionMatrix(); }
  // input
  let ix = 0, iz = 0;
  if (down('forward')) iz += 1;
  if (down('back')) iz -= 1;
  if (down('left')) ix -= 1;
  if (down('right')) ix += 1;
  if (joy.id !== null) { ix = joy.x; iz = -joy.y; }
  const run = (S.sprintMode === 'toggle' ? sprintLatch : down('sprint')) || touchRun || (joy.id !== null && Math.hypot(joy.x, joy.y) > 0.92);
  if (seated && (Math.abs(ix) > 0.1 || Math.abs(iz) > 0.1)) seated = null;
  if (live && (Math.abs(ix) > 0.1 || Math.abs(iz) > 0.1)) { live = false; showLive(); toast('Live location paused. Tap Follow me to resume.'); }
  if (live && ride.mode === 'walk') {
    seated = null; followLive(dt);
    phase += dt * (speedNow > 0.2 ? 2.2 + speedNow * 1.75 : 0);
    player.root.position.copy(pos); player.root.rotation.y = yaw;
    player.pose({ phase, blend: THREE.MathUtils.clamp(speedNow / 6.5, 0, 1) * (speedNow > 3 ? 1 : 0.75), time: t });
    if (speedNow > 0.5) { const stepNo = Math.floor(phase / Math.PI); if (stepNo !== lastStepPh) { lastStepPh = stepNo; sfx.step(campus.roads.clearance(pos.x, pos.z, 1) <= 0 ? 'concrete' : 'grass', false); } }
  } else if (ride.mode === 'walk' || ride.mode === 'drone') {
    if (accRing) accRing.visible = false;
    const pilot = ride.mode === 'drone';
    const mag = pilot ? 0 : Math.min(1, Math.hypot(ix, iz));
    const want = mag > 0.05 ? (run ? 6.2 : 1.9 * S.walkSpeed) * mag : 0;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = 1 - Math.exp(-dt * 10);
    vel.x += (mx * want - vel.x) * k; vel.z += (mz * want - vel.z) * k;
    let nx = pos.x + vel.x * dt, nz = pos.z + vel.z * dt;
    [nx, nz] = campus.walls.resolve(nx, nz, 0.35);
    speedNow = pilot ? 0 : Math.hypot(nx - pos.x, nz - pos.z) / Math.max(dt, 1e-4);
    if (!pilot && !seated) { pos.x = nx; pos.z = nz; }
    vy -= 12 * dt; pos.y = Math.max(0, pos.y + vy * dt); if (pos.y === 0) vy = Math.min(vy, 0);
    if (camMode === 'first' && !pilot) yaw = camYaw;
    else if (want > 0.1) { let d = Math.atan2(mx, mz) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 12); }
    if (pilot) { let d = Math.atan2(drone.pos.x - pos.x, drone.pos.z - pos.z) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 3); }
    phase += dt * (2.2 + speedNow * 1.75);
    if (seated) { pos.set(seated.x, 0, seated.z); yaw = seated.yaw; }
    player.root.position.copy(pos); player.root.rotation.y = yaw;
    if (seated) player.pose({ sit: true, time: t });
    else player.pose({ phase, blend: THREE.MathUtils.clamp(speedNow / 6.5, 0, 1) * (speedNow > 3 ? 1 : 0.75), time: t });
    if (seated) { player.body.position.y += 0.03; }
    if (pilot) for (const a of player.arms) { a.upper.rotation.set(-0.9, 0, -a.side * 0.25); a.fore.rotation.set(-0.9, 0, 0); }
    if (pos.y > 0.01) player.body.position.y += 0.05;
    // footsteps, twice per stride
    if (seated) speedNow = 0;
    if (!pilot && !seated && speedNow > 0.5 && pos.y < 0.01) { const stepNo = Math.floor(phase / Math.PI); if (stepNo !== lastStepPh) { lastStepPh = stepNo; sfx.step(campus.roads.clearance(pos.x, pos.z, 1) <= 0 ? 'concrete' : 'grass', speedNow > 3); } }
    if (pilot) flyDrone(dt, iz, ix, t);
  } else {
    // on a guided route, holding W alone follows the orange path; A/D always take over
    let steer = ix;
    if (route && Math.abs(ix) < 0.05 && iz > 0.05) {
      const r = remaining(12 + Math.abs(ride.speed));
      let d = Math.atan2(r.ax - pos.x, r.az - pos.z) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      steer = THREE.MathUtils.clamp(-d * 2, -1, 1);
    }
    const [nx, nz, ny] = ride.drive(dt, { throttle: iz, steer, boost: run }, pos, yaw, campus.walls);
    speedNow = Math.abs(ride.speed); pos.x = nx; pos.z = nz; pos.y = 0; yaw = ny;
    const gaitBefore = Math.floor(ride.gait / Math.PI);
    ride.lean *= S.reduceMotion ? 0 : 1;
    ride.animate(dt, player, pos, yaw, t);
    if (ride.mode === 'horse' && Math.floor(ride.gait / Math.PI) !== gaitBefore && speedNow > 0.4) sfx.hoof(campus.roads.clearance(pos.x, pos.z, 1) <= 0 ? 'concrete' : 'grass');
    if (S.autoCam && performance.now() - lastDrag > 1500 && speedNow > 0.6 && camMode === 'third') { let d = yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * Math.min(1, dt * 2.2); }
    if (camMode === 'first') camYaw = yaw;
  }
  for (const c of life.carsNear(pos.x, pos.z, 4)) {
    const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), r = 1.7 + (MODES[ride.mode]?.r ?? 0.35);
    if (d < r && d > 1e-3) { pos.x = c.x + dx / d * r; pos.z = c.z + dz / d * r; }
  }

  // camera
  const f = focusPos();
  if (ride.mode === 'drone' && camMode === 'fpv') {
    camera.position.set(drone.pos.x, drone.pos.y + 0.02, drone.pos.z);
    camYaw = drone.yaw;
    camera.lookAt(drone.pos.x + Math.sin(drone.yaw) * Math.cos(camPitch), drone.pos.y + Math.sin(camPitch), drone.pos.z + Math.cos(drone.yaw) * Math.cos(camPitch));
    player.root.visible = true;
  } else if (camMode === 'first' && ride.mode !== 'drone') {
    const eye = ride.mode === 'walk' ? 1.62 : ride.mode === 'horse' ? 2.55 : ride.mode === 'cart' ? 1.45 : 1.75;
    camera.position.set(pos.x + Math.sin(yaw) * 0.12, pos.y + eye, pos.z + Math.cos(yaw) * 0.12);
    camera.lookAt(camera.position.x + Math.sin(camYaw) * Math.cos(camPitch), camera.position.y + Math.sin(camPitch), camera.position.z + Math.cos(camYaw) * Math.cos(camPitch));
    player.root.visible = ride.mode !== 'walk';
  } else {
    player.root.visible = true;
    camTarget.set(f.x, (ride.mode === 'drone' ? drone.pos.y + 0.3 : pos.y + 1.55), f.z);
    const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
    camWant.set(camTarget.x - Math.sin(camYaw) * cp * camDist, camTarget.y + sp * camDist, camTarget.z - Math.cos(camYaw) * cp * camDist);
    const hit = campus.walls.firstHit(camTarget.x, camTarget.z, camTarget.y, camWant.x, camWant.z, camWant.y);
    if (hit < 1) camWant.lerpVectors(camTarget, camWant, Math.max(0.12, hit - 0.06));
    if (snapCam) { camera.position.copy(camWant); snapCam = false; } else camera.position.lerp(camWant, 1 - Math.exp(-dt * 14));
    camera.position.y = Math.max(0.6, camera.position.y);
    camera.lookAt(camTarget);
    if (introT > 0) {
      introT = Math.max(0, introT - dt); const e = 1 - Math.pow(introT / 3.2, 3);
      camera.position.lerpVectors(introFrom, camera.position, e);
      introLook.copy(camTarget); camera.lookAt(introLook);
    }
  }
  focus.copy(f);
  sun.position.copy(f).setY(0).addScaledVector(lightDir, 300); sun.target.position.copy(f).setY(0);

  life.update(dt, f.x, f.z, t, speedNow);
  details.update(dt, isNight);
  updateNav(dt, t);
  updateAudio(dt, { mode: ride.mode, speed: ride.mode === 'drone' ? drone.vel.length() : speedNow, night: isNight, traffic: Math.max(0, 1 - Math.min(...life.carsNear(f.x, f.z, 80).map(c => Math.hypot(c.x - f.x, c.z - f.z)), 80) / 80), campus: campus.onCampus(f.x, f.z), flying: drone.flying, thrust: drone.thrust });
  hudT -= dt; if (hudT <= 0) { hudT = 0.25; updateWhere(); checkDiscovered(); if ($('find').classList.contains('open')) for (const a of document.querySelectorAll('#results .arr')) a.style.transform = `rotate(${arrowFor(+a.dataset.x, +a.dataset.z)}rad)`; }
  nearT -= dt; if (nearT <= 0) { nearT = 0.2; updateNearby(); }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  updateRemotes(dt, t);
  updateHunt(dt, t);
  updateLabels(); drawMini();
}

// The drone: you stay on the ground holding the remote while it flies.
function flyDrone(dt, iz, ix, t) {
  const d = ride.model('drone');
  const up = down('jump') ? 1 : 0, dn = down('sprint') ? 1 : 0;
  if (drone.flying) {
    drone.yaw -= ix * MODES.drone.turn * dt;
    const want = iz * MODES.drone.max;
    const fx = Math.sin(drone.yaw), fz = Math.cos(drone.yaw);
    const k = 1 - Math.exp(-dt * 2.5);
    drone.vel.x += (fx * want - drone.vel.x) * k; drone.vel.z += (fz * want - drone.vel.z) * k;
    drone.vel.y += ((up - dn) * 5 - drone.vel.y) * (1 - Math.exp(-dt * 4));     // height hold when no input
    let nx = drone.pos.x + drone.vel.x * dt, nz = drone.pos.z + drone.vel.z * dt;
    [nx, nz] = campus.walls.resolve(nx, nz, MODES.drone.r, drone.pos.y + 0.2);
    drone.pos.x = nx; drone.pos.z = nz;
    drone.pos.y = THREE.MathUtils.clamp(drone.pos.y + drone.vel.y * dt, 0.12, 120);
    const range = Math.hypot(drone.pos.x - pos.x, drone.pos.z - pos.z);
    if (range > 600) { const a = Math.atan2(drone.pos.x - pos.x, drone.pos.z - pos.z); drone.pos.x = pos.x + Math.sin(a) * 600; drone.pos.z = pos.z + Math.cos(a) * 600; if (toastT <= 0) toast('Signal weak: the drone can fly 600 m from you'); }
    if (drone.pos.y <= 0.13 && dn) { drone.flying = false; toast('Landed'); }
    drone.thrust = Math.min(1, 0.4 + Math.abs(iz) * 0.4 + up * 0.4);
  } else { drone.vel.set(0, 0, 0); drone.thrust = 0; }
  for (const p of d.props) p.rotation.y += dt * (drone.flying ? 60 : 0);
  d.group.position.copy(drone.pos);
  d.group.rotation.set(S.reduceMotion ? 0 : drone.vel.dot(new THREE.Vector3(Math.sin(drone.yaw), 0, Math.cos(drone.yaw))) * 0.025, drone.yaw, S.reduceMotion ? 0 : ix * -0.12 * (drone.flying ? 1 : 0));
  if (drone.flying) d.group.position.y += Math.sin(t * 3) * 0.02;
  const kmh = Math.round(Math.hypot(drone.vel.x, drone.vel.z) * 3.6);
  $('gaugeAlt').textContent = `${drone.pos.y.toFixed(1)} m`; $('gaugeSpd').textContent = `${kmh} km/h`;
  $('gaugeBar').style.height = Math.min(100, drone.pos.y / 120 * 100) + '%';
}

function frame(now) {
  const realDt = (now - last) / 1000, dt = Math.min(0.05, realDt); last = now;
  if (world || state === 'loading') step(dt);
  renderer.render(scene, camera);
  frames++; fpsT += realDt; if (fpsT > 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('lost').classList.add('open'); });
$('lostLow').onclick = () => { S.quality = 'low'; try { localStorage.setItem('uta-sim-settings', JSON.stringify(S)); } catch (e) { /* ignore */ } location.reload(); };
$('lostRetry').onclick = () => location.reload();
load().catch((e) => { status('Could not load the campus: ' + e.message); console.error(e); });

// for tests
window.__sim = {
  setMode, get ride() { return ride; }, get life() { return life; }, get details() { return details; }, get route() { return route; }, ahead: () => route && remaining(),
  guideTo: (n) => guideTo(places.find(p => p.name === n)), get acts() { return acts; }, get places() { return places; }, get pos() { return pos; }, get yaw() { return yaw; },
  set camYaw(v) { camYaw = v; }, get camYaw() { return camYaw; }, keys, teleport, setClock: (m) => { S.clock = 'game'; gameMin = m; updateSun(); }, get fps() { return fps; }, get state() { return state; },
  get campus() { return campus; }, get named() { return named; }, get drone() { return drone; }, toggleCamera, doInteract, get nearList() { return nearList; }, get seated() { return seated; },
  camera, renderer, scene, step: (dt) => step(dt), start: startGame, S, get loc() { return loc; }, get live() { return live; }, shoes: () => shoes.map(x => ({ x: x.g.position.x, z: x.g.position.z, got: !x.g.visible })), weather, mp, setWeather: (w) => { S.weather = w; applyWeather(); }, startLocate, stopLive,
};
