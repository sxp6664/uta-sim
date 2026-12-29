// Your real location on the campus map, like a phone's maps app: a blue dot from the phone's GPS,
// the direction you face from its compass, and a route that follows you as you walk.
// Nothing leaves the device: positions are used in the page and never sent or stored.
//
// Positions use the same map projection as tools/build_world.py, so a GPS fix lands on the
// right sidewalk. Away from campus (or to test), you can set your spot by hand on the map, or
// simulate a walk along the current route.
const LAT0 = 32.7305, LON0 = -97.1145;
const KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KZ = 110540;

export const toWorld = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
export const toLatLon = (x, z) => [LAT0 - z / KZ, LON0 + x / KX];

// Great-circle distance from campus, in km.
export function kmFromCampus(lat, lon) {
  const R = 6371, r = Math.PI / 180, dLat = (lat - LAT0) * r, dLon = (lon - LON0) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(LAT0 * r) * Math.cos(lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function createLocator(bounds, on) {
  const [bx0, bz0, bx1, bz1] = bounds;
  const L = { mode: 'off', x: 0, z: 0, acc: 0, heading: null, lastFix: 0, watch: null, sim: null, compassOn: false };
  const inside = (x, z) => x > bx0 && x < bx1 && z > bz0 && z < bz1;

  const fix = (x, z, acc, heading, src) => {
    L.x = x; L.z = z; L.acc = acc; L.lastFix = performance.now();
    if (heading != null && !Number.isNaN(heading)) L.gpsHeading = heading;
    on.fix?.(L, src);
  };

  function startGPS() {
    stop();
    if (!('geolocation' in navigator)) { on.error?.('nogps'); return; }
    if (!window.isSecureContext) { on.error?.('insecure'); return; }
    L.mode = 'waiting';
    let first = true;
    L.watch = navigator.geolocation.watchPosition((p) => {
      const { latitude: lat, longitude: lon, accuracy, heading, speed } = p.coords;
      const [x, z] = toWorld(lat, lon);
      if (!inside(x, z)) { const km = kmFromCampus(lat, lon); stop(); on.away?.(km); return; }
      L.mode = 'gps';
      fix(x, z, accuracy || 10, speed > 0.5 ? heading : null, first ? 'first' : 'gps');
      first = false;
    }, (err) => {
      // A brief dropout while already tracking (indoors, between buildings) is normal: keep the
      // watch running and the last fix on screen. Only stop when there was never a fix, or when
      // permission is refused.
      if (err.code !== 1 && L.mode === 'gps') { on.weak?.(); return; }
      stop(); on.error?.(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable');
    },
    { enableHighAccuracy: true, maximumAge: 1500, timeout: 20000 });
    startCompass();
  }

  // Compass: iOS gives webkitCompassHeading after a permission tap; Android gives an absolute alpha.
  function startCompass() {
    if (L.compassOn) return;
    const handler = (e) => {
      let h = null;
      if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
      else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
      if (h != null) L.heading = h;
    };
    const attach = () => {
      L.compassOn = true;
      window.addEventListener('deviceorientationabsolute', handler, true);
      window.addEventListener('deviceorientation', handler, true);
    };
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') attach(); }).catch(() => {});
    else if (D) attach();
  }

  function setManual(x, z) {
    stop();
    L.mode = 'manual';
    fix(x, z, 5, null, 'first');
  }

  // Feed GPS-like fixes along a path (flat [x, z, ...]) at walking pace, once a second, with a
  // little jitter, so the whole live flow can be tried anywhere.
  function simulate(pts, startX, startZ) {
    stop();
    const P = [startX, startZ, ...pts];
    const seg = []; let total = 0;
    for (let i = 0; i + 3 < P.length; i += 2) { const d = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]); seg.push(d); total += d; }
    let s = 0; L.mode = 'sim';
    const at = (dist) => {
      let i = 0; while (i < seg.length - 1 && dist > seg[i]) { dist -= seg[i]; i++; }
      const t = Math.min(1, dist / (seg[i] || 1));
      return [P[2 * i] + (P[2 * i + 2] - P[2 * i]) * t, P[2 * i + 1] + (P[2 * i + 3] - P[2 * i + 1]) * t];
    };
    const tick = () => {
      s = Math.min(total, s + 1.4);
      const [x, z] = at(s), j = () => (Math.random() - 0.5) * 3;
      fix(x + j(), z + j(), 6 + Math.random() * 4, null, s <= 1.4 ? 'first' : 'sim');
      if (s >= total) { clearInterval(L.sim); L.sim = null; on.simDone?.(); }
    };
    tick(); L.sim = setInterval(tick, 1000);
  }

  function stop() {
    if (L.watch != null) navigator.geolocation.clearWatch(L.watch);
    if (L.sim) clearInterval(L.sim);
    L.watch = null; L.sim = null;
    if (L.mode !== 'off') { L.mode = 'off'; on.stop?.(); }
  }

  return { L, startGPS, setManual, simulate, stop, startCompass, inside };
}
