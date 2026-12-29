// Character creator: skin, hair, top, bottoms, shoes and extras, with preset outfits, a randomise
// button and a live 3D preview you can spin. The look is saved in the browser.
import * as THREE from 'three';
import { makePerson } from './people.js';

export const SKINS = ['#f1d3b8', '#e3b48f', '#c98f63', '#a86d45', '#8d5a3b', '#734528', '#5a3520', '#3f2416'];
const HAIRS = ['#151110', '#3b2618', '#6b4426', '#b07a3e', '#d8c28a', '#8a8a8a'];
const STYLES = [['short', 'Short'], ['buzz', 'Buzz'], ['curly', 'Curly'], ['long', 'Long'], ['bun', 'Bun']];
const TOPS = ['#0064b1', '#f58025', '#f2efe6', '#23262b', '#7d8792', '#7a2e3a', '#2f7d4f', '#e3c2d2'];
const BOTTOMS = ['#2c3953', '#1f2124', '#5a4a3a', '#7d8792', '#c9b37e', '#3c5a7a'];
const SHOES = ['#e8e6e1', '#23262b', '#f58025', '#0064b1', '#8a5a34'];
const PACKS = ['none', '#23262b', '#0064b1', '#f58025', '#7a2e3a'];
const CAPS = ['none', '#0064b1', '#f58025', '#23262b', '#f2efe6'];

export const DEFAULT_LOOK = { skin: 4, style: 'short', hair: 0, top: 0, stripe: false, sleeve: false, bottom: 0, trousers: true, shoes: 0, pack: 1, cap: 0, glasses: false };
const OUTFITS = {
  'Maverick spirit': { top: 1, stripe: false, sleeve: false, bottom: 0, trousers: true, shoes: 0, cap: 1, pack: 2 },
  'Engineering all-nighter': { top: 4, sleeve: true, bottom: 1, trousers: true, shoes: 1, cap: 0, pack: 1, glasses: true },
  'Game day': { top: 0, stripe: true, bottom: 1, trousers: false, shoes: 2, cap: 2, pack: 0 },
  'Texas summer': { top: 2, stripe: false, sleeve: false, bottom: 4, trousers: false, shoes: 0, cap: 4, pack: 0 },
};

export function loadLook() {
  try { return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem('uta-sim-look') || '{}') }; } catch (e) { return { ...DEFAULT_LOOK }; }
}
function saveLook(look) { try { localStorage.setItem('uta-sim-look', JSON.stringify(look)); } catch (e) { /* storage unavailable */ } }

export function personFromLook(L) {
  const p = makePerson({
    skin: SKINS[L.skin], hair: HAIRS[L.hair], style: L.style, shirt: TOPS[L.top], stripe: L.stripe ? (L.top === 1 ? '#0064b1' : '#f58025') : undefined,
    longSleeve: L.sleeve, shorts: BOTTOMS[L.bottom], trousers: L.trousers, shoes: SHOES[L.shoes],
    cap: CAPS[L.cap] === 'none' ? undefined : CAPS[L.cap], glasses: L.glasses,
  });
  if (PACKS[L.pack] !== 'none') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.15), new THREE.MeshStandardMaterial({ color: PACKS[L.pack], roughness: 0.85 }));
    pack.position.set(0, 0.26, -0.16); pack.castShadow = true; p.spine.add(pack);
  }
  return p;
}

export function openCreator(onDone) {
  const look = loadLook();
  const root = document.getElementById('creator');
  root.replaceChildren(); root.classList.add('open');
  const head = el('div', 'cr-head'); head.append(el('h2', 'serif', 'Your character'));
  const back = el('button', 'cr-back', 'Done'); head.append(back); root.append(head);
  const body = el('div', 'cr-body'); root.append(body);
  const left = el('div', 'cr-prev'), right = el('div', 'cr-opts'); body.append(left, right);

  // preview: its own small renderer, scene and turntable
  const cv = document.createElement('canvas'); left.append(cv);
  const spin = el('div', 'cr-spin'); const l = el('button', '', '‹'), r = el('button', '', '›'); spin.append(l, el('span', '', 'Drag or tap to spin'), r); left.append(spin);
  const rend = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  rend.outputColorSpace = THREE.SRGBColorSpace; rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = 1.0;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  cam.position.set(0, 1.1, 4.4); cam.lookAt(0, 0.9, 0);
  sc.add(new THREE.HemisphereLight('#ffffff', '#6a5a48', 1.6));
  const key = new THREE.DirectionalLight('#fff3e0', 2.4); key.position.set(2, 4, 3); sc.add(key);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.7, 40), new THREE.MeshBasicMaterial({ color: '#f58025', transparent: true, opacity: 0.25 })); disc.rotation.x = -Math.PI / 2; sc.add(disc);
  let person = null, angle = 0.4, run = true, dragX = null;
  const rebuild = () => { if (person) sc.remove(person.root); person = personFromLook(look); sc.add(person.root); };
  const size = () => { const w = left.clientWidth, h = Math.max(260, left.clientHeight - 50); rend.setPixelRatio(Math.min(devicePixelRatio, 2)); rend.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px'; cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const loop = (t) => { if (!run) return; size(); if (dragX === null) angle += 0.004; person.root.rotation.y = angle; person.pose({ time: t / 1000, blend: 0 }); rend.render(sc, cam); requestAnimationFrame(loop); };
  l.onclick = () => { angle -= 0.6; }; r.onclick = () => { angle += 0.6; };
  cv.addEventListener('pointerdown', (e) => { dragX = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (dragX !== null) { angle += (e.clientX - dragX) * 0.012; dragX = e.clientX; } });
  cv.addEventListener('pointerup', () => { dragX = null; });

  // options
  const tabs = el('div', 'cr-tabs'), panel = el('div', 'cr-panel'); right.append(tabs, panel);
  const swatches = (label, list, keyName, extra) => {
    const row = el('div', 'cr-row'); row.append(el('div', 'cr-label', label));
    const wrap = el('div', 'cr-sw');
    list.forEach((c, i) => {
      const b = el('button', 'sw' + (look[keyName] === i ? ' on' : ''));
      if (c === 'none') { b.textContent = '×'; b.classList.add('none'); } else b.style.background = c;
      b.title = c === 'none' ? 'None' : String(i + 1);
      b.onclick = () => { look[keyName] = i; [...wrap.children].forEach(x => x.classList.toggle('on', x === b)); rebuild(); };
      wrap.append(b);
    });
    row.append(wrap); if (extra) row.append(extra); return row;
  };
  const toggle = (label, keyName, a, b) => {
    const row = el('div', 'cr-row'); row.append(el('div', 'cr-label', label));
    const wrap = el('div', 'cr-tog');
    for (const [v, t] of [[false, a], [true, b]]) { const btn = el('button', 'chip' + (look[keyName] === v ? ' on' : ''), t); btn.onclick = () => { look[keyName] = v; [...wrap.children].forEach(x => x.classList.toggle('on', x === btn)); rebuild(); }; wrap.append(btn); }
    row.append(wrap); return row;
  };
  const pages = {
    Skin: () => [swatches('Skin tone', SKINS, 'skin')],
    Hair: () => {
      const row = el('div', 'cr-row'); row.append(el('div', 'cr-label', 'Style')); const wrap = el('div', 'cr-tog');
      for (const [v, t] of STYLES) { const b = el('button', 'chip' + (look.style === v ? ' on' : ''), t); b.onclick = () => { look.style = v; [...wrap.children].forEach(x => x.classList.toggle('on', x === b)); rebuild(); }; wrap.append(b); }
      row.append(wrap); return [row, swatches('Colour', HAIRS, 'hair')];
    },
    Top: () => [swatches('Colour', TOPS, 'top'), toggle('Stripes', 'stripe', 'Plain', 'Striped'), toggle('Sleeves', 'sleeve', 'Short', 'Long')],
    Bottoms: () => [toggle('Type', 'trousers', 'Shorts', 'Trousers'), swatches('Colour', BOTTOMS, 'bottom')],
    Shoes: () => [swatches('Colour', SHOES, 'shoes')],
    Extras: () => [swatches('Backpack', PACKS, 'pack'), swatches('Cap', CAPS, 'cap'), toggle('Glasses', 'glasses', 'No', 'Yes')],
  };
  let cur = 'Skin';
  const show = (k) => { cur = k; [...tabs.children].forEach(x => x.classList.toggle('on', x.textContent === k)); panel.replaceChildren(...pages[k]()); };
  for (const k of Object.keys(pages)) { const t = el('button', '', k); t.onclick = () => show(k); tabs.append(t); }
  const extras = el('div', 'cr-row'); extras.append(el('div', 'cr-label', 'Outfits'));
  const ow = el('div', 'cr-tog');
  for (const [name, o] of Object.entries(OUTFITS)) { const b = el('button', 'chip', name); b.onclick = () => { Object.assign(look, { stripe: false, sleeve: false, glasses: false }, o); rebuild(); show(cur); }; ow.append(b); }
  const rnd = el('button', 'chip', 'Randomise');
  rnd.onclick = () => {
    const R = (n) => Math.floor(Math.random() * n);
    Object.assign(look, { skin: R(SKINS.length), style: STYLES[R(STYLES.length)][0], hair: R(HAIRS.length), top: R(TOPS.length), stripe: Math.random() < 0.3, sleeve: Math.random() < 0.3, bottom: R(BOTTOMS.length), trousers: Math.random() < 0.6, shoes: R(SHOES.length), pack: R(PACKS.length), cap: Math.random() < 0.6 ? 0 : R(CAPS.length), glasses: Math.random() < 0.3 });
    rebuild(); show(cur);
  };
  ow.append(rnd); extras.append(ow); right.append(extras);
  show('Skin'); rebuild(); requestAnimationFrame(loop);
  back.onclick = () => { run = false; rend.dispose(); saveLook(look); root.classList.remove('open'); onDone(look); };
}

function el(tag, cls = '', text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
