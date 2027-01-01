// Live players on campus, with no server of our own.
//
// PeerJS's free public broker only introduces browsers; after that they talk directly over WebRTC.
// The first player to arrive claims a fixed lobby id and becomes the host: every other player
// connects to the host, sends its position five times a second, and the host sends everyone the
// whole campus back. If the host leaves, the others race to claim the lobby id again.
//
// What is shared: an automatic name ("Blue Maverick 27"), your character's look, where you are,
// how you travel and which preset message you sent. No typed text, nothing stored.
const LOBBY = 'utasim-campus-lobby-v1';
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const MAX_PLAYERS = 40, SEND_MS = 200, STALE_MS = 6000;

export const QUICK = ['👋 Hi!', 'Follow me!', 'Race you! 🏁', 'Where\'s my class?', 'Nice ride!', 'Meet at the Library', 'See you in class', 'GG! 🎉'];

const ADJ = ['Blue', 'Orange', 'Swift', 'Lucky', 'Brave', 'Sunny', 'Quiet', 'Rapid', 'Clever', 'Bold', 'Calm', 'Happy'];
export function autoName() {
  try {
    let n = localStorage.getItem('uta-sim-mpname');
    if (!n) { n = `${ADJ[Math.floor(Math.random() * ADJ.length)]} Maverick ${10 + Math.floor(Math.random() * 90)}`; localStorage.setItem('uta-sim-mpname', n); }
    return n;
  } catch (e) { return 'Maverick'; }
}

let peerLib = null;
function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLib) return peerLib;
  peerLib = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = PEERJS_URL; s.async = true;
    s.onload = () => (window.Peer ? res(window.Peer) : rej(new Error('PeerJS missing')));
    s.onerror = () => { peerLib = null; rej(new Error('PeerJS blocked')); };
    document.head.appendChild(s);
  });
  return peerLib;
}

const token = () => Math.random().toString(36).slice(2, 10);
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);
const MODES_OK = new Set(['walk', 'bike', 'scooter', 'cart', 'horse', 'drone', 'skate']);
// Everything from the network is untrusted: keep only known fields, clamp numbers, drop long strings.
function clean(s) {
  if (!s || typeof s !== 'object' || typeof s.id !== 'string' || s.id.length > 64) return null;
  const look = s.look && typeof s.look === 'object' ? s.look : {};
  const L = {};
  for (const k of ['skin', 'hair', 'top', 'bottom', 'shoes', 'pack', 'cap']) L[k] = Math.round(num(look[k], 0, 12));
  L.style = ['short', 'buzz', 'curly', 'long', 'bun'].includes(look.style) ? look.style : 'short';
  for (const k of ['stripe', 'sleeve', 'trousers', 'glasses']) L[k] = !!look[k];
  return {
    id: s.id, n: typeof s.n === 'string' && /^[A-Za-z]+ Maverick \d{1,3}$/.test(s.n) ? s.n : 'Maverick',
    look: L, x: num(s.x, -3000, 3000), z: num(s.z, -3000, 3000), y: num(s.y, 0, 400), yaw: num(s.yaw, -100, 100),
    m: MODES_OK.has(s.m) ? s.m : 'walk', v: num(s.v, -30, 30), t: Date.now(),
  };
}

export function createMultiplayer(on) {
  const me = { id: null, n: autoName() };
  const M = { status: 'off', role: null, players: new Map(), me };
  let peer = null, conns = new Map(), hostConn = null, sendTimer = null, getState = null, retryT = null, wanted = false;

  const setStatus = (s) => { M.status = s; on.status?.(M); };
  const emitPlayers = () => on.players?.(M.players);

  let gen = 0;   // bumps on every attempt, so events from a closed peer or connection are ignored
  function teardown() {
    gen++;
    clearInterval(sendTimer); sendTimer = null; clearTimeout(retryT);
    for (const c of conns.values()) try { c.close(); } catch (e) { /* closing */ }
    conns.clear(); hostConn = null;
    if (peer) try { peer.destroy(); } catch (e) { /* closing */ }
    peer = null; M.role = null; M.players.clear(); emitPlayers();
  }
  function retry(delay = 800 + Math.random() * 1700) {
    teardown();
    if (!wanted) return;
    setStatus('connecting');
    retryT = setTimeout(() => attempt(true), delay);
  }

  function mine() {
    const s = getState?.(); if (!s) return null;
    return { id: me.id, n: me.n, look: s.look, x: +s.x.toFixed(2), z: +s.z.toFixed(2), y: +(s.y || 0).toFixed(2), yaw: +s.yaw.toFixed(3), m: s.m, v: +s.v.toFixed(2) };
  }
  function prune() { const now = Date.now(); for (const [id, p] of M.players) if (now - p.t > STALE_MS) M.players.delete(id); }

  function attempt(asHost) {
    if (!wanted) return;
    const P = window.Peer;
    const id = asHost ? LOBBY : 'utasim-' + token();
    const g = ++gen, live = () => g === gen;
    try { peer = new P(id, { debug: 0 }); } catch (e) { retry(4000); return; }
    peer.on('error', (e) => {
      if (!live()) return;
      if (e.type === 'unavailable-id' && asHost) { gen++; try { peer.destroy(); } catch (x) { /* closing */ } peer = null; attempt(false); return; }
      if (e.type === 'peer-unavailable' && !asHost) { retry(300 + Math.random() * 700); return; }   // host vanished: try to become it
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(e.type)) retry(3000 + Math.random() * 3000);
    });
    peer.on('open', (myId) => {
      if (!live()) return;
      me.id = myId;
      if (asHost) {
        M.role = 'host'; setStatus('online');
        peer.on('connection', (c) => {
          if (conns.size >= MAX_PLAYERS - 1) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
          c.on('open', () => { if (live()) conns.set(c.peer, c); });
          c.on('data', (d) => {
            if (!live() || !d || typeof d !== 'object') return;
            if (d.t === 's') { const s = clean({ ...d.s, id: c.peer }); if (s) M.players.set(c.peer, s); }
            else if (d.t === 'm' && Number.isInteger(d.k) && d.k >= 0 && d.k < QUICK.length) {
              const out = { t: 'm', id: c.peer, k: d.k };
              for (const o of conns.values()) if (o.peer !== c.peer && o.open) o.send(out);
              on.message?.(c.peer, d.k);
            }
          });
          const gone = () => { if (!live()) return; conns.delete(c.peer); M.players.delete(c.peer); emitPlayers(); };
          c.on('close', gone); c.on('error', gone);
        });
        sendTimer = setInterval(() => {
          prune();
          const self = mine();
          const list = [...M.players.values()].map(({ t, ...p }) => p);
          if (self) list.push(self);
          for (const c of conns.values()) if (c.open) c.send({ t: 'w', p: list });
          emitPlayers();
        }, SEND_MS);
      } else {
        M.role = 'guest';
        hostConn = peer.connect(LOBBY, { reliable: true });
        const hc = hostConn;
        const failT = setTimeout(() => { if (live() && !hc.open) retry(); }, 10000);
        hostConn.on('open', () => {
          if (!live()) return;
          clearTimeout(failT); setStatus('online');
          sendTimer = setInterval(() => { const s = mine(); if (s && hostConn?.open) hostConn.send({ t: 's', s }); prune(); emitPlayers(); }, SEND_MS);
        });
        hostConn.on('data', (d) => {
          if (!live() || !d || typeof d !== 'object') return;
          if (d.t === 'w' && Array.isArray(d.p)) {
            const seen = new Set();
            for (const raw of d.p.slice(0, MAX_PLAYERS)) { const s = clean(raw); if (!s || s.id === me.id) continue; seen.add(s.id); M.players.set(s.id, s); }
            for (const id of [...M.players.keys()]) if (!seen.has(id)) M.players.delete(id);
          } else if (d.t === 'm' && typeof d.id === 'string' && Number.isInteger(d.k) && d.k >= 0 && d.k < QUICK.length) on.message?.(d.id, d.k);
          else if (d.t === 'full') { wanted = false; teardown(); setStatus('full'); }
        });
        hostConn.on('close', () => { if (live()) retry(); });
        hostConn.on('error', () => { if (live()) retry(); });
      }
    });
    // losing the broker doesn't drop live WebRTC links: reconnect quietly, and start over only if that fails
    peer.on('disconnected', () => { if (!live()) return; const p = peer; setTimeout(() => { if (live() && p && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { retry(); } }, 1500); });
  }

  M.start = (stateFn) => {
    getState = stateFn; if (wanted) return; wanted = true; setStatus('connecting');
    loadPeerJS().then(() => attempt(true)).catch(() => { wanted = false; setStatus('unavailable'); });
  };
  M.stop = () => { wanted = false; teardown(); setStatus('off'); };
  M.say = (k) => {
    if (!Number.isInteger(k) || k < 0 || k >= QUICK.length || M.status !== 'online') return false;
    if (M.role === 'host') { for (const c of conns.values()) if (c.open) c.send({ t: 'm', id: me.id, k }); }
    else if (hostConn?.open) hostConn.send({ t: 'm', k });
    return true;
  };
  M.count = () => (M.status === 'online' ? M.players.size + 1 : 0);
  addEventListener('pagehide', () => { if (wanted) teardown(); });
  return M;
}
