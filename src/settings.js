// Settings: controls (key bindings, look sensitivity, sprint mode, walk speed), graphics, audio,
// gameplay and accessibility. Saved in the browser; the panel is built from the definitions below.
export const ACTIONS = {
  forward: ['Move forward', ['KeyW', 'ArrowUp']], back: ['Move back', ['KeyS', 'ArrowDown']],
  left: ['Move / steer left', ['KeyA', 'ArrowLeft']], right: ['Move / steer right', ['KeyD', 'ArrowRight']],
  sprint: ['Run / faster / drone down', ['ShiftLeft', 'ShiftRight']], jump: ['Jump / drone up', ['Space']],
  interact: ['Interact', ['KeyE']], cycle: ['Next nearby action', ['KeyQ']], camera: ['Change camera', ['KeyC']],
  find: ['Find a place', ['KeyF']], map: ['Map', ['KeyM']], timetable: ['My classes', ['KeyK']], activities: ['Activities', ['KeyJ']],
  time: ['Change time of day', ['KeyT']], say: ['Quick message to players', ['KeyG']], weather: ['Change weather', ['KeyO']], photo: ['Photo mode', ['KeyP']], mute: ['Mute sound', ['KeyN']], settings: ['Settings', ['KeyH']],
};
export const DEFAULTS = {
  sens: 1, invertY: false, sprintMode: 'hold', walkSpeed: 1, autoCam: true,
  quality: 'high', viewDist: 1300, crowd: 1, traffic: true, labels: true, minimap: true,
  master: 0.8, effects: 0.8, ambience: 0.6,
  clock: 'game', timeSpeed: 1, hints: true,
  reduceMotion: false, bigText: false, contrast: false, online: true, weather: 'live',
  binds: {},
};
const KEY = 'uta-sim-settings';
export function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { ...DEFAULTS }; }
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ } }
export function keysFor(s, action) { return s.binds[action] ? [s.binds[action]] : ACTIONS[action][1]; }
const NICE = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', Space: 'Space', Enter: 'Enter' };
export function keyLabel(code) { return NICE[code] || code.replace(/^Key/, '').replace(/^Digit/, ''); }

const TABS = {
  Controls: [
    ['slider', 'sens', 'Look sensitivity', 0.3, 2.5, 0.1, v => Math.round(v * 100) + '%'],
    ['toggle', 'invertY', 'Invert vertical look'],
    ['choice', 'sprintMode', 'Run with Shift', [['hold', 'Hold'], ['toggle', 'Toggle']]],
    ['slider', 'walkSpeed', 'Walking speed', 0.5, 2, 0.1, v => v.toFixed(1) + '×'],
    ['binds'],
  ],
  Graphics: [
    ['choice', 'quality', 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]],
    ['slider', 'viewDist', 'View distance', 500, 2400, 100, v => v + ' m'],
    ['slider', 'crowd', 'People walking around', 0.2, 1, 0.1, v => Math.round(v * 100) + '%'],
    ['toggle', 'traffic', 'Traffic on the roads'],
  ],
  Audio: [
    ['slider', 'master', 'Master volume', 0, 1, 0.05, v => Math.round(v * 100) + '%'],
    ['slider', 'effects', 'Effects', 0, 1, 0.05, v => Math.round(v * 100) + '%'],
    ['slider', 'ambience', 'Ambience (birds, traffic, crickets)', 0, 1, 0.05, v => Math.round(v * 100) + '%'],
  ],
  Gameplay: [
    ['choice', 'clock', 'Clock', [['game', 'Game time'], ['real', 'Real Arlington time']]],
    ['choice', 'timeSpeed', 'Game time speed', [[0, 'Paused'], [1, '1 min per second'], [10, 'Fast']]],
    ['toggle', 'autoCam', 'Camera swings behind vehicles'],
    ['toggle', 'labels', 'Building labels'],
    ['toggle', 'minimap', 'Mini-map'],
    ['toggle', 'hints', 'Control hints'],
    ['toggle', 'online', 'Play online: see other students (shares an automatic name, your look and where you are; nothing is saved)'],
    ['choice', 'weather', 'Weather', [['live', 'Live Arlington weather'], ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['rain', 'Rain'], ['storm', 'Thunderstorm'], ['fog', 'Fog'], ['snow', 'Snow']]],
  ],
  Accessibility: [
    ['toggle', 'reduceMotion', 'Reduce motion (no camera sway or leaning)'],
    ['toggle', 'bigText', 'Larger text'],
    ['toggle', 'contrast', 'High-contrast labels'],
  ],
  About: [['about']],
};

export function openSettings(s, onChange, extras) {
  const root = document.getElementById('settings');
  root.replaceChildren(); root.classList.add('open');
  const head = el('div', 'st-head'); head.append(el('h2', 'serif', 'Controls & Settings'));
  const close = el('button', 'cr-back', 'Back'); head.append(close); root.append(head);
  const tabs = el('div', 'cr-tabs'), panel = el('div', 'st-panel'); root.append(tabs, panel);
  const change = (k, v) => { s[k] = v; saveSettings(s); onChange(k, v); };
  const build = (name) => {
    [...tabs.children].forEach(t => t.classList.toggle('on', t.textContent === name));
    panel.replaceChildren();
    for (const item of TABS[name]) {
      const [type, k, label] = item;
      const row = el('div', 'st-row');
      if (type === 'slider') {
        const [, , , min, max, step, fmt] = item, val = el('span', 'st-val', fmt(s[k]));
        const r = document.createElement('input'); Object.assign(r, { type: 'range', min, max, step, value: s[k] });
        r.oninput = () => { val.textContent = fmt(Number(r.value)); change(k, Number(r.value)); };
        row.append(el('label', '', label), r, val);
      } else if (type === 'toggle') {
        const b = el('button', 'chip' + (s[k] ? ' on' : ''), s[k] ? 'On' : 'Off');
        b.onclick = () => { change(k, !s[k]); b.classList.toggle('on', s[k]); b.textContent = s[k] ? 'On' : 'Off'; };
        row.append(el('label', '', label), b);
      } else if (type === 'choice') {
        const wrap = el('div', 'cr-tog');
        for (const [v, t] of item[3]) { const b = el('button', 'chip' + (s[k] === v ? ' on' : ''), t); b.onclick = () => { change(k, v); [...wrap.children].forEach(x => x.classList.toggle('on', x === b)); }; wrap.append(b); }
        row.append(el('label', '', label), wrap);
      } else if (type === 'binds') {
        row.className = 'st-binds';
        row.append(el('div', 'st-sub', 'Key bindings: click a key, then press the new one'));
        for (const [a, [lab]] of Object.entries(ACTIONS)) {
          const r2 = el('div', 'st-bind'); const b = el('button', 'chip', keysFor(s, a).map(keyLabel).join(' / '));
          b.onclick = () => {
            b.textContent = 'Press a key…'; b.classList.add('on');
            const h = (e) => {
              e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', h, true);
              if (e.code !== 'Escape') { s.binds[a] = e.code; saveSettings(s); onChange('binds', s.binds); }
              b.classList.remove('on'); b.textContent = keysFor(s, a).map(keyLabel).join(' / ');
            };
            window.addEventListener('keydown', h, true);
          };
          r2.append(el('span', '', lab), b); row.append(r2);
        }
        const reset = el('button', 'chip', 'Reset key bindings'); reset.onclick = () => { s.binds = {}; saveSettings(s); onChange('binds', s.binds); build('Controls'); };
        row.append(reset);
      } else if (type === 'about') {
        row.className = 'st-about';
        row.innerHTML = '<p><b>UTA Simulator</b> is an unofficial fan project, not affiliated with or endorsed by The University of Texas at Arlington. Building heights and colours are estimates.</p><p>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL). Rendering by three.js. Built by <a href="https://github.com/sxp6664" target="_blank" rel="noopener">Shrey Patel</a>.</p>';
        const help = el('button', 'chip', 'Show the controls guide again'); help.onclick = () => extras.howTo();
        const bug = el('a', 'chip', 'Report a bug'); bug.href = 'https://github.com/sxp6664/uta-sim/issues/new'; bug.target = '_blank'; bug.rel = 'noopener';
        row.append(help, bug);
      }
      panel.append(row);
    }
    const reset = el('button', 'chip st-reset', 'Reset everything to defaults');
    reset.onclick = () => { const keep = { ...DEFAULTS, binds: {} }; for (const k of Object.keys(keep)) { s[k] = keep[k]; onChange(k, s[k]); } saveSettings(s); build(name); };
    panel.append(reset);
  };
  for (const t of Object.keys(TABS)) { const b = el('button', '', t); b.onclick = () => build(t); tabs.append(b); }
  build('Controls');
  close.onclick = () => { root.classList.remove('open'); extras.closed?.(); };
}
function el(tag, cls = '', text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
