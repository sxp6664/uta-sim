// Procedural textures drawn on canvases at load time, so the game ships with no image files.
import * as THREE from 'three';

let seed = 20261229;
export function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
export function rr(a, b) { return a + (b - a) * rnd(); }
export function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTexture(c, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
function noise(g, w, h, n, a, colors) {
  g.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    const s = rr(1, 3);
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
  g.globalAlpha = 1;
}

// Texas campus lawn: green with dry, sun-bleached patches. Every patch and speck wraps around the
// edges, so the texture tiles with no visible seams or squares.
export function grassTexture(base = '#6f8f3e') {
  const N = 512;
  const [c, g] = canvas(N, N);
  g.fillStyle = base; g.fillRect(0, 0, N, N);
  const wrapDraw = (x, y, r, fn) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox + r > 0 && x + ox - r < N && y + oy + r > 0 && y + oy - r < N) fn(x + ox, y + oy); };
  for (let i = 0; i < 60; i++) {
    const r = rr(30, 110), x = rr(0, N), y = rr(0, N);
    const tone = rnd() < 0.5 ? 'rgba(150,145,80,0.13)' : 'rgba(40,80,25,0.13)';
    wrapDraw(x, y, r, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, tone); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(px - r, py - r, 2 * r, 2 * r); });
  }
  const cols = ['#4e6b2a', '#87a24c', '#5d7a31', '#9aa860', '#3f5a22'];
  g.globalAlpha = 0.33;
  for (let i = 0; i < 36000; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; const sz = rr(1, 2.6); g.fillRect(rnd() * N, rnd() * N, sz, sz); }
  g.globalAlpha = 1;
  return toTexture(c);
}

export function asphaltTexture(base = '#3b3c3e') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 14000, 0.4, ['#2c2d2f', '#4a4b4d', '#55565a', '#333436']);
  g.globalAlpha = 0.18; g.strokeStyle = '#1e1f20'; g.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { g.beginPath(); let x = rr(0, 256), y = rr(0, 256); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rr(-18, 18); y += rr(-18, 18); g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1;
  return c;
}

// A road strip: u runs across the road (0..1), v along it (one tile = 12 m).
export function roadTexture(marked) {
  const src = asphaltTexture();
  const [c, g] = canvas(128, 256);
  g.drawImage(src, 0, 0, 128, 256);
  if (marked) {
    g.fillStyle = 'rgba(235,235,225,0.85)';
    g.fillRect(5, 0, 3, 256); g.fillRect(120, 0, 3, 256);
    g.fillStyle = 'rgba(230,180,40,0.9)';
    g.fillRect(61, 0, 2.5, 256); g.fillRect(65.5, 0, 2.5, 256);
  }
  return toTexture(c);
}

// Parking lot: one tile is one stall (2.75 m x 5.5 m) with its painted line.
export function parkingTexture() {
  const src = asphaltTexture('#46474a');
  const [c, g] = canvas(64, 128);
  g.drawImage(src, 0, 0, 64, 128);
  g.fillStyle = 'rgba(240,240,235,0.85)';
  g.fillRect(0, 8, 3, 112);
  return toTexture(c);
}

// Concrete sidewalk with expansion joints every 1.5 m (one tile = 3 m).
export function concreteTexture(base = '#c9c3b6') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  noise(g, 128, 128, 3500, 0.25, ['#b3ad9f', '#d8d3c7', '#a9a294']);
  g.fillStyle = 'rgba(90,85,75,0.35)';
  g.fillRect(0, 0, 128, 1.5); g.fillRect(0, 64, 128, 1.5);
  return toTexture(c);
}

export function pitchTexture() {
  const [c, g] = canvas(128, 128);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#4f8a35' : '#5a9a3c'; g.fillRect(0, i * 32, 128, 32); }
  noise(g, 128, 128, 2500, 0.25, ['#3f7428', '#6aa648']);
  return toTexture(c);
}

export function waterTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#3d6f83'; g.fillRect(0, 0, 128, 128);
  noise(g, 128, 128, 1200, 0.25, ['#5a8fa3', '#2f5a6c', '#79a9b8']);
  return toTexture(c);
}

// Facades: one tile is 4 window bays (12 m) by 4 floors (14.4 m). White walls, so the per-building
// vertex colour tints them. The second canvas is the night emissive map: some windows lit, some dark.
export function facadeTextures() {
  const [c, g] = canvas(512, 512), [e, ge] = canvas(512, 512);
  // staggered bricks with light mortar; each brick varies a little in tone
  g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, 512, 512);
  for (let y = 0, row = 0; y < 512; y += 6, row++) {
    for (let x = (row % 2) * 8 - 8; x < 512; x += 16) {
      const v = 225 + Math.floor(rnd() * 30);
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(x + 1, y + 1, 15, 5);
    }
  }
  noise(g, 512, 512, 6000, 0.15, ['#bdbdbd', '#f0f0f0']);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 128, y = j * 128;
    const gr = g.createLinearGradient(0, y + 22, 0, y + 96);
    gr.addColorStop(0, '#5d7286'); gr.addColorStop(0.55, '#33414f'); gr.addColorStop(1, '#26303a');
    g.fillStyle = '#e4e1da'; g.fillRect(x + 17, y + 20, 94, 80);
    g.fillStyle = gr; g.fillRect(x + 21, y + 24, 86, 72);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(x + 21, y + 24); g.lineTo(x + 60, y + 24); g.lineTo(x + 28, y + 96); g.lineTo(x + 21, y + 96); g.fill();
    g.fillStyle = '#e4e1da'; g.fillRect(x + 62, y + 24, 4, 72);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 15, y + 100, 98, 4);
    if (rnd() < 0.45) {
      const warm = rnd() < 0.7;
      const lg = ge.createLinearGradient(0, y + 24, 0, y + 96);
      lg.addColorStop(0, warm ? '#ffd9a0' : '#d8ecff'); lg.addColorStop(1, warm ? '#c98a3e' : '#8fb3d6');
      ge.fillStyle = lg; ge.fillRect(x + 21, y + 24, 86, 72);
      ge.fillStyle = '#000'; ge.fillRect(x + 62, y + 24, 4, 72);
    }
  }
  return [toTexture(c), toTexture(e)];
}

// Newer buildings: ribbon windows. One tile is 12 m by 4 floors; each floor has a light spandrel band
// and a band of glass split by mullions every 1.5 m.
export function modernTextures() {
  const [c, g] = canvas(512, 512), [e, ge] = canvas(512, 512);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 512);
  noise(g, 512, 512, 4000, 0.12, ['#e2e2e2', '#f7f7f7']);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 512, 512);
  for (let f = 0; f < 4; f++) {
    const y = f * 128 + 30, h = 92;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#8fb2cc'); gr.addColorStop(0.45, '#4f6f88'); gr.addColorStop(1, '#2c3f50');
    g.fillStyle = gr; g.fillRect(0, y, 512, h);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    for (let k = 0; k < 6; k++) { const x0 = rnd() * 512; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + 40, y); g.lineTo(x0 + 10, y + h); g.lineTo(x0 - 30, y + h); g.fill(); }
    g.fillStyle = '#d9dde0';
    for (let x = 0; x <= 512; x += 64) g.fillRect(x - 2, y, 4, h);
    g.fillRect(0, y + h - 3, 512, 3);
    for (let x = 0; x < 512; x += 64) if (rnd() < 0.5) { ge.fillStyle = rnd() < 0.6 ? '#ffe3b0' : '#dbeeff'; ge.fillRect(x + 2, y, 60, h - 3); }
  }
  return [toTexture(c), toTexture(e)];
}

// Houses: siding with windows; one tile is 2 windows (12 m) by 2 floors (6.4 m).
export function houseTextures() {
  const [c, g] = canvas(256, 256), [e, ge] = canvas(256, 256);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 256; y += 8) g.fillRect(0, y, 256, 1.5);
  noise(g, 256, 256, 3000, 0.15, ['#dcdcdc', '#c9c9c9']);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * 128, y = j * 128;
    g.fillStyle = '#f4f2ec'; g.fillRect(x + 40, y + 34, 48, 52);
    g.fillStyle = '#3b4652'; g.fillRect(x + 44, y + 38, 40, 44);
    g.fillStyle = '#f4f2ec'; g.fillRect(x + 62, y + 38, 3, 44); g.fillRect(x + 44, y + 58, 40, 3);
    if (rnd() < 0.5) { ge.fillStyle = '#ffc77a'; ge.fillRect(x + 44, y + 38, 40, 44); ge.fillStyle = '#000'; ge.fillRect(x + 62, y + 38, 3, 44); ge.fillRect(x + 44, y + 58, 40, 3); }
  }
  return [toTexture(c), toTexture(e)];
}

export function roofTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  noise(g, 128, 128, 6000, 0.35, ['#cfcfcf', '#b5b5b5', '#e6e6e6', '#9e9e9e']);
  return toTexture(c);
}

export function shingleTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 10) {
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y, 128, 2);
    const off = (y / 10) % 2 ? 0 : 8;
    for (let x = off; x < 128; x += 16) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, y, 1.5, 10); }
  }
  noise(g, 128, 128, 2500, 0.2, ['#9a9a9a', '#dedede']);
  return toTexture(c);
}

export function barkTexture() {
  const [c, g] = canvas(64, 64);
  g.fillStyle = '#5a4634'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.3)';
  for (let x = 0; x < 64; x += 6) g.fillRect(x + rr(-1, 1), 0, 2, 64);
  return toTexture(c);
}

export function leafTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  noise(g, 128, 128, 5000, 0.45, ['#8a8a8a', '#bdbdbd', '#6f6f6f', '#e8e8e8']);
  return toTexture(c);
}

// Fabric with a faint weave, for shirts.
export function clothTexture(base, stripe) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  if (stripe) { g.fillStyle = stripe; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 5, 128); }
  g.globalAlpha = 0.08;
  for (let i = 0; i < 128; i += 2) { g.fillStyle = i % 4 ? '#000' : '#fff'; g.fillRect(0, i, 128, 1); g.fillRect(i, 0, 1, 128); }
  g.globalAlpha = 1;
  return toTexture(c, 1);
}

export function softDot() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return toTexture(c, 1);
}

// ---- Building families seen on the UTA campus (from photos). Every tile is 12 m wide by 4 floors
// (14.4 m) tall, 512 px square, so one floor is 128 px and a metre is about 42 px. Walls are near
// white, so each building's vertex colour gives its own brick, stone or glass tone. The second canvas
// is the night map: which windows glow.
function brickBase(g, mortar = '#d6d2ca', lo = 222, span = 30) {
  g.fillStyle = mortar; g.fillRect(0, 0, 512, 512);
  for (let y = 0, row = 0; y < 512; y += 6, row++) for (let x = (row % 2) * 8 - 8; x < 512; x += 16) {
    const v = lo + Math.floor(rnd() * span); g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(x + 1, y + 1, 15, 5);
  }
  noise(g, 512, 512, 5000, 0.14, ['#bdbdbd', '#f2f2f2']);
}
function stoneBase(g, joints = 64) {
  g.fillStyle = '#f1efe9'; g.fillRect(0, 0, 512, 512);
  noise(g, 512, 512, 9000, 0.12, ['#d9d6cf', '#ffffff', '#cfcac0']);
  g.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 0; y < 512; y += joints / 2) g.fillRect(0, y, 512, 1.5);
  for (let y = 0, r = 0; y < 512; y += joints / 2, r++) for (let x = (r % 2) * joints / 2; x < 512; x += joints) g.fillRect(x, y, 1.5, joints / 2);
}
function glassFill(g, x, y, w, h, light = '#8fb0c8', mid = '#3e5a70', dark = '#24323e') {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, light); gr.addColorStop(0.5, mid); gr.addColorStop(1, dark);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
function glow(ge, x, y, w, h, p = 0.45) {
  if (rnd() > p) return;
  const warm = rnd() < 0.7, lg = ge.createLinearGradient(0, y, 0, y + h);
  lg.addColorStop(0, warm ? '#ffdcaa' : '#dbeeff'); lg.addColorStop(1, warm ? '#c88d45' : '#8fb3d6');
  ge.fillStyle = lg; ge.fillRect(x, y, w, h);
}
export function styleTextures(kind) {
  const [c, g] = canvas(512, 512), [e, ge] = canvas(512, 512);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 512, 512);
  if (kind === 'strip') {                 // buff brick with long ribbon windows (Nedderman, Library, ERB)
    brickBase(g);
    for (let f = 0; f < 4; f++) {
      const y = f * 128 + 44, h = 52;
      g.fillStyle = '#ecebe6'; g.fillRect(0, y - 5, 512, 5); g.fillRect(0, y + h, 512, 7);
      glassFill(g, 0, y, 512, h, '#a9c2d4', '#5d7b92', '#33485a');
      g.fillStyle = '#5f6366'; for (let x = 0; x < 512; x += 32) g.fillRect(x, y, 3, h);
      for (let x = 0; x < 512; x += 64) glow(ge, x + 3, y, 61, h, 0.5);
    }
  } else if (kind === 'grid') {           // buff brick with a grid of small deep windows (Business, Life Science)
    brickBase(g);
    for (let f = 0; f < 4; f++) for (let i = 0; i < 8; i++) {
      const x = i * 64 + 19, y = f * 128 + 40;
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x - 3, y - 3, 32, 54);
      glassFill(g, x, y, 26, 46, '#6f879a', '#38495a', '#1f2a34');
      g.fillStyle = '#e6e3dc'; g.fillRect(x - 3, y + 46, 32, 5);
      glow(ge, x, y, 26, 46, 0.4);
    }
  } else if (kind === 'classical') {      // cream stone, tall arched windows, pilasters, belt courses (Ransom, Preston)
    stoneBase(g, 48);
    for (let f = 0; f < 4; f++) {
      const y0 = f * 128;
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, y0 + 118, 512, 10);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y0 + 128 - 1, 512, 2);
      for (let i = 0; i < 4; i++) {
        const bx = i * 128;
        g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(bx, y0, 12, 118);
        g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(bx + 12, y0, 3, 118);
        for (const wx of [bx + 34, bx + 78]) {
          const wy = y0 + 22, ww = 26, wh = 78;
          g.fillStyle = '#fbfaf6'; g.beginPath(); g.moveTo(wx - 4, wy + wh + 4); g.lineTo(wx - 4, wy + 10); g.arc(wx + ww / 2, wy + 10, ww / 2 + 4, Math.PI, 0); g.lineTo(wx + ww + 4, wy + wh + 4); g.fill();
          const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#7f97a8'); gr.addColorStop(1, '#2a3540');
          g.fillStyle = gr; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + 10); g.arc(wx + ww / 2, wy + 10, ww / 2, Math.PI, 0); g.lineTo(wx + ww, wy + wh); g.fill();
          g.fillStyle = '#fbfaf6'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); for (let k = 1; k < 4; k++) g.fillRect(wx, wy + 10 + k * 17, ww, 2);
          g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(wx - 6, wy + wh + 4, ww + 12, 4);
          if (rnd() < 0.5) { ge.fillStyle = '#ffd7a0'; ge.beginPath(); ge.moveTo(wx, wy + wh); ge.lineTo(wx, wy + 10); ge.arc(wx + ww / 2, wy + 10, ww / 2, Math.PI, 0); ge.lineTo(wx + ww, wy + wh); ge.fill(); }
        }
      }
    }
  } else if (kind === 'band') {           // white concrete with thin dark ribbon windows (Woolf Hall)
    g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, 7000, 0.12, ['#dcdad4', '#ffffff']);
    g.fillStyle = 'rgba(0,0,0,0.06)'; for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 2, 512);
    for (let f = 0; f < 4; f++) {
      const y = f * 128 + 54, h = 26;
      glassFill(g, 0, y, 512, h, '#4a5660', '#262e35', '#161b20');
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, y + h, 512, 4);
      for (let x = 0; x < 512; x += 64) glow(ge, x + 2, y, 60, h, 0.45);
    }
  } else if (kind === 'glass') {          // curtain wall: glass with a mullion grid (SEIR, MAC, Trinity)
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 512);
    for (let f = 0; f < 4; f++) {
      const y = f * 128;
      glassFill(g, 0, y + 14, 512, 114, '#a9c4d8', '#5a7c96', '#2e4458');
      g.fillStyle = 'rgba(255,255,255,0.13)';
      for (let k = 0; k < 5; k++) { const x0 = rnd() * 512; g.beginPath(); g.moveTo(x0, y + 14); g.lineTo(x0 + 50, y + 14); g.lineTo(x0 + 10, y + 128); g.lineTo(x0 - 40, y + 128); g.fill(); }
      g.fillStyle = '#d4d8db'; g.fillRect(0, y, 512, 14);
      g.fillStyle = '#c9ced2'; for (let x = 0; x <= 512; x += 64) g.fillRect(x - 2, y, 4, 128);
      for (let x = 0; x < 512; x += 64) glow(ge, x + 2, y + 14, 60, 112, 0.42);
    }
  } else if (kind === 'tower') {          // tall brick tower with few small windows (Hammond, Carlisle)
    brickBase(g);
    for (let f = 0; f < 4; f++) for (let i = 0; i < 4; i++) {
      const x = i * 128 + 52, y = f * 128 + 40;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - 3, y - 3, 30, 52);
      glassFill(g, x, y, 24, 44, '#55606b', '#2b333b', '#191e23');
      glow(ge, x, y, 24, 44, 0.45);
    }
  } else if (kind === 'blank') {          // mostly solid brick, a few narrow slot windows (Science Hall, Texas Hall)
    brickBase(g);
    for (let f = 0; f < 4; f++) {
      const y = f * 128 + 70;
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, f * 128 + 125, 512, 3);
      for (let i = 0; i < 2; i++) { const x = i * 256 + 120; glassFill(g, x, y, 90, 30, '#6d8292', '#36475a', '#1e2833'); g.fillStyle = '#ddd8cf'; g.fillRect(x - 3, y + 30, 96, 4); glow(ge, x, y, 90, 30, 0.4); }
    }
  } else if (kind === 'block') {          // Pickard Hall: smooth sandstone with one wide glass band; the tile spans the full height
    stoneBase(g, 96);
    const y = 175, h = 150;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y - 8, 512, 8);
    glassFill(g, 0, y, 512, h, '#9fbcd2', '#4d6f8a', '#25384a');
    g.fillStyle = 'rgba(255,255,255,0.12)'; for (let k = 0; k < 4; k++) { const x0 = rnd() * 512; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + 60, y); g.lineTo(x0 + 10, y + h); g.lineTo(x0 - 50, y + h); g.fill(); }
    g.fillStyle = '#7a8086'; for (let x = 0; x < 512; x += 43) g.fillRect(x, y, 3, h); g.fillRect(0, y + h / 2, 512, 3);
    for (let x = 0; x < 512; x += 43) glow(ge, x + 3, y, 40, h, 0.55);
  }
  return [toTexture(c), toTexture(e)];
}
