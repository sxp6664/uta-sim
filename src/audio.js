// Sound, synthesised in the browser (no audio files): footsteps, hooves, motors, a drone, birds by
// day, crickets at night, passing traffic and small interface chimes.
let ctx = null, master, sfxBus, ambBus, noiseBuf;
let vol = { master: 0.8, effects: 0.8, ambience: 0.6 }, muted = false;
const loops = {};
let birdT = 2, cricketGain = null, trafficGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ctx.createGain(); master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  ambBus = ctx.createGain(); ambBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  // steady layers: distant traffic (brown-ish noise) and night crickets
  const tn = noiseSrc(); const tf = ctx.createBiquadFilter(); tf.type = 'lowpass'; tf.frequency.value = 320;
  trafficGain = ctx.createGain(); trafficGain.gain.value = 0; tn.connect(tf).connect(trafficGain).connect(ambBus); tn.start();
  const cr = ctx.createOscillator(); cr.frequency.value = 4400; const am = ctx.createOscillator(); am.frequency.value = 28;
  const amG = ctx.createGain(); amG.gain.value = 0.5; am.connect(amG); const crG = ctx.createGain(); crG.gain.value = 0; amG.connect(crG.gain);
  cricketGain = ctx.createGain(); cricketGain.gain.value = 0; cr.connect(crG).connect(cricketGain).connect(ambBus); cr.start(); am.start();
}
function noiseSrc() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
function applyVolumes() {
  if (!ctx) return;
  master.gain.setTargetAtTime(muted ? 0 : vol.master, ctx.currentTime, 0.05);
  sfxBus.gain.value = vol.effects; ambBus.gain.value = vol.ambience;
}
export function setVolumes(v) { vol = { ...vol, ...v }; applyVolumes(); }
export function toggleMute() { muted = !muted; applyVolumes(); return muted; }

function burst(freq, q, dur, gain, type = 'bandpass', when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when, s = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(f0, f1, dur, gain, type = 'sine', when = 0, bus = sfxBus) {
  if (!ctx) return;
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  // soft scuffs, well below the ambience: a footstep should be felt more than heard
  step(surface = 'concrete', run = false) {
    const k = (run ? 1.25 : 1) * (0.8 + Math.random() * 0.4);
    if (surface === 'grass') burst(500 + Math.random() * 200, 0.7, 0.08, 0.035 * k, 'lowpass');
    else burst(900 + Math.random() * 300, 0.9, 0.05, 0.045 * k, 'lowpass');
  },
  hoof(surface = 'concrete') { const hard = surface !== 'grass'; tone(140, 70, 0.09, 0.4); burst(hard ? 2600 : 900, 2, 0.05, hard ? 0.3 : 0.12); },
  jump() { burst(400, 1, 0.12, 0.2, 'lowpass'); },
  chime() { tone(880, 880, 0.18, 0.18, 'triangle'); tone(1320, 1320, 0.3, 0.14, 'triangle', 0.12); },
  done() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.35, 0.16, 'triangle', i * 0.11)); },
  click() { tone(1200, 900, 0.04, 0.06, 'square'); },
  sip() { for (let i = 0; i < 3; i++) tone(500 + i * 60, 300, 0.08, 0.12, 'sine', i * 0.16); },
  bell() { tone(2100, 2000, 0.4, 0.12, 'sine'); tone(2100, 2000, 0.3, 0.1, 'sine', 0.18); },
};

// Called every frame: engine loops follow the vehicle, ambience follows time of day and traffic.
export function updateAudio(dt, s) {
  if (!ctx) return;
  const want = { cart: s.mode === 'cart', scooter: s.mode === 'scooter', drone: s.mode === 'drone', bike: s.mode === 'bike' || s.mode === 'skate' };
  for (const k of Object.keys(want)) {
    if (want[k] && !loops[k]) loops[k] = makeLoop(k);
    if (loops[k]) {
      const target = want[k] ? loops[k].level(s) : 0;
      loops[k].g.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      loops[k].tune(s);
    }
  }
  trafficGain.gain.setTargetAtTime(Math.min(0.5, s.traffic * 0.5) + 0.03, ctx.currentTime, 0.3);
  cricketGain.gain.setTargetAtTime(s.night ? 0.035 : 0, ctx.currentTime, 1.5);
  if (!s.night) {
    birdT -= dt;
    if (birdT <= 0) {
      birdT = 1.5 + Math.random() * 5;
      const f = 2200 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) tone(f * (1 + Math.random() * 0.15), f * (0.75 + Math.random() * 0.5), 0.09 + Math.random() * 0.06, 0.035 * (s.campus ? 1 : 0.5), 'sine', i * 0.12, ambBus);
    }
  }
}
function makeLoop(kind) {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(sfxBus);
  // tyres on pavement: low, soft noise that rises with speed (bike, scooter and cart share it)
  const rolling = (lp) => { const n = noiseSrc(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n.connect(f).connect(g); n.start(); return f; };
  if (kind === 'cart') {
    const o = ctx.createOscillator(); o.type = 'sine'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const og = ctx.createGain(); og.gain.value = 0.6; o.connect(f).connect(og).connect(g); o.start();
    const rf = rolling(300);
    return { g, level: s => s.speed < 0.2 ? 0.006 : 0.01 + Math.min(1, s.speed / 7) * 0.02, tune: s => { o.frequency.setTargetAtTime(55 + s.speed * 8, ctx.currentTime, 0.2); rf.frequency.setTargetAtTime(200 + s.speed * 40, ctx.currentTime, 0.2); } };
  }
  if (kind === 'scooter') {
    const o = ctx.createOscillator(); o.type = 'sine'; const og = ctx.createGain(); og.gain.value = 0.35; o.connect(og).connect(g); o.start();
    const rf = rolling(260);
    return { g, level: s => Math.min(1, s.speed / 6) * 0.014, tune: s => { o.frequency.setTargetAtTime(110 + s.speed * 12, ctx.currentTime, 0.2); rf.frequency.setTargetAtTime(180 + s.speed * 35, ctx.currentTime, 0.2); } };
  }
  if (kind === 'drone') {
    const o = ctx.createOscillator(); o.type = 'triangle'; const o2 = ctx.createOscillator(); o2.type = 'triangle';
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.3;
    o.connect(f); o2.connect(f); f.connect(g); o.start(); o2.start();
    return { g, level: s => s.flying ? 0.008 + Math.min(1, s.thrust) * 0.01 : 0, tune: s => { const b = 140 + s.thrust * 40; o.frequency.setTargetAtTime(b, ctx.currentTime, 0.15); o2.frequency.setTargetAtTime(b * 1.5, ctx.currentTime, 0.15); } };
  }
  // bike: just a quiet roll of the tyres
  const rf = rolling(240);
  return { g, level: s => Math.min(1, s.speed / 9) * 0.012, tune: s => { rf.frequency.setTargetAtTime(160 + s.speed * 30, ctx.currentTime, 0.2); } };
}
