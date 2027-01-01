// Weather: live Arlington conditions from Open-Meteo (free, no key), or one picked by hand.
// Each preset sets cloud cover, fog, rain, snow and lightning; the renderer reads them to dim the
// sun, grey the sky, thicken the fog and drop rain streaks or snowflakes around the camera.
import * as THREE from 'three';

const LAT = 32.7305, LON = -97.1145;
export const PRESETS = {
  clear: { label: 'Clear', cloud: 0.05, fog: 0, rain: 0, snow: 0, storm: 0 },
  partly: { label: 'Partly cloudy', cloud: 0.35, fog: 0, rain: 0, snow: 0, storm: 0 },
  cloudy: { label: 'Overcast', cloud: 0.85, fog: 0.15, rain: 0, snow: 0, storm: 0 },
  drizzle: { label: 'Drizzle', cloud: 0.85, fog: 0.25, rain: 0.35, snow: 0, storm: 0 },
  rain: { label: 'Rain', cloud: 0.95, fog: 0.3, rain: 0.8, snow: 0, storm: 0 },
  storm: { label: 'Thunderstorm', cloud: 1, fog: 0.35, rain: 1, snow: 0, storm: 1 },
  fog: { label: 'Fog', cloud: 0.7, fog: 1, rain: 0, snow: 0, storm: 0 },
  snow: { label: 'Snow', cloud: 0.9, fog: 0.35, rain: 0, snow: 0.8, storm: 0 },
};
// WMO weather codes, as Open-Meteo reports them, to a preset.
function fromCode(c) {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2) return 'partly';
  if (c === 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'partly';
}

export function createWeather(scene, quality) {
  const W = { kind: 'clear', live: null, tempF: null, cur: { ...PRESETS.clear }, flash: 0 };
  let target = { ...PRESETS.clear };

  // rain: short streaks in a box that follows the camera
  const N = quality === 'low' ? 1400 : 4200, BOX = 44, H = 26;
  const rp = new Float32Array(N * 6), rv = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * BOX, y = Math.random() * H, z = (Math.random() - 0.5) * BOX; rp.set([x, y, z, x + 0.06, y - 0.9, z], i * 6); rv[i] = 16 + Math.random() * 6; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#dfe8f0', transparent: true, opacity: 0.0, depthWrite: false, fog: false }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  // snow: slow drifting points
  const SN = quality === 'low' ? 1200 : 3500, sp = new Float32Array(SN * 3), sph = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { sp.set([(Math.random() - 0.5) * BOX, Math.random() * H, (Math.random() - 0.5) * BOX], i * 3); sph[i] = Math.random() * 6.28; }
  // tiny instanced flakes rather than GL points, whose size some GPUs clamp to one pixel
  const snow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.055, 0),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false }), SN);
  const sm = snow.instanceMatrix.array;
  for (let i = 0; i < SN; i++) { const o = i * 16; sm[o] = sm[o + 5] = sm[o + 10] = sm[o + 15] = 1; }
  snow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  snow.frustumCulled = false; snow.visible = false; scene.add(snow);
  // a cloud layer high above campus, fading in with cloud cover
  const ct = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 60;
      for (const [dx, dy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
  })();
  const cloudM = new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0, depthWrite: false, fog: false, color: '#ffffff' });
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), cloudM);
  clouds.rotation.x = Math.PI / 2; clouds.position.y = 420; clouds.renderOrder = -1; scene.add(clouds);

  W.set = (kind) => { W.kind = kind === 'live' ? (W.live || 'clear') : kind; target = { ...PRESETS[W.kind] }; W.mode = kind; };
  W.label = () => {
    const name = PRESETS[W.kind]?.label || 'Clear';
    return W.mode === 'live' && W.tempF != null ? `${Math.round(W.tempF)}°F · ${name}` : W.mode === 'live' ? name : `${name} (set)`;
  };
  W.fetchLive = async () => {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover&temperature_unit=fahrenheit&timezone=America%2FChicago`;
      const r = await fetch(url); if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      const code = Number(j?.current?.weather_code), tf = Number(j?.current?.temperature_2m);
      if (!Number.isFinite(code)) throw new Error('no code');
      W.live = fromCode(code); W.tempF = Number.isFinite(tf) ? tf : null;
      if (W.mode === 'live') W.set('live');
      return true;
    } catch (e) { return false; }
  };
  // Change lighting after the time-of-day look has been set.
  W.light = ({ sky, sun, hemi, scene: sc, renderer }) => {
    const c = W.cur.cloud, u = sky.material.uniforms;
    u.turbidity.value += 9 * c; u.rayleigh.value *= 1 - 0.55 * c; u.mieCoefficient.value *= 1 + 2 * c;
    sun.intensity *= 1 - 0.85 * c; hemi.intensity *= 1 + 0.15 * c - 0.25 * W.cur.rain;
    sc.fog.color.lerp(new THREE.Color(W.cur.snow > 0.3 ? '#d7dde3' : '#8f99a3'), 0.7 * Math.max(c, W.cur.fog));
    renderer.toneMappingExposure *= 1 - 0.22 * W.cur.rain + 0.1 * W.cur.snow;
    if (W.flash > 0) { hemi.intensity += W.flash * 3; }
  };
  W.fogScale = () => 1 - 0.9 * W.cur.fog - 0.35 * Math.max(W.cur.rain, W.cur.snow);
  W.update = (dt, cam, night) => {
    const k = 1 - Math.exp(-dt * 0.8);
    for (const f of ['cloud', 'fog', 'rain', 'snow', 'storm']) W.cur[f] += (target[f] - W.cur[f]) * k;
    const R = W.cur.rain, S = W.cur.snow;
    rain.visible = R > 0.02; snow.visible = S > 0.02;
    cloudM.opacity = Math.min(0.9, W.cur.cloud * 0.95); cloudM.color.set(night ? '#2c3444' : W.cur.cloud > 0.7 ? '#c8cdd2' : '#ffffff');
    ct.offset.x += dt * 0.004; clouds.position.x = cam.position.x; clouds.position.z = cam.position.z;
    if (rain.visible) {
      rain.material.opacity = 0.55 + 0.4 * R; rain.position.set(cam.position.x, cam.position.y - 10, cam.position.z);
      const a = rg.attributes.position.array, n = Math.floor(N * Math.min(1, R));
      for (let i = 0; i < N; i++) {
        const o = i * 6; if (i >= n) { a[o + 1] = a[o + 4] = -999; continue; }
        let y = a[o + 1] - rv[i] * dt; if (y < 0 || y < -500) { y = H + Math.random() * 4; a[o] = (Math.random() - 0.5) * BOX; a[o + 2] = (Math.random() - 0.5) * BOX; }
        a[o + 1] = y; a[o + 3] = a[o] + 0.06; a[o + 4] = y - 0.9; a[o + 5] = a[o + 2];
      }
      rg.attributes.position.needsUpdate = true;
    }
    if (snow.visible) {
      snow.material.opacity = Math.min(1, 1.2 * S); snow.position.set(cam.position.x, cam.position.y - 10, cam.position.z);
      const a = sp, n = Math.floor(SN * Math.min(1, S));
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        sph[i] += dt; let y = a[o + 1] - 1.2 * dt; a[o] += Math.sin(sph[i]) * 0.3 * dt;
        if (y < 0) { y = H; a[o] = (Math.random() - 0.5) * BOX; a[o + 2] = (Math.random() - 0.5) * BOX; }
        a[o + 1] = y; const m = i * 16; sm[m + 12] = a[o]; sm[m + 13] = y; sm[m + 14] = a[o + 2];
      }
      snow.count = n; snow.instanceMatrix.needsUpdate = true;
    }
    // lightning in storms
    if (W.cur.storm > 0.5 && Math.random() < dt * 0.25) W.flash = 1;
    W.flash = Math.max(0, W.flash - dt * 4);
    return W.flash;
  };
  W.set('live');
  return W;
}
