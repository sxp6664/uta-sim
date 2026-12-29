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
