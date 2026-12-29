// My classes: add classes by hand or import a calendar (.ics) file, see what's next, and get a
// walking route to it. Classes stay in this browser.
import { CODES } from './details.js';
import { arlingtonNow, fmtClock } from './sun.js';

const KEY = 'uta-sim-classes';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function loadClasses() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
function saveClasses(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* storage unavailable */ } }

// "ERB 129", "Nedderman Hall 105" or "Engineering Research Building, Room 129" -> a place and a room
export function matchLocation(text, places) {
  if (!text) return null;
  const t = text.trim(), up = t.toUpperCase();
  for (const [name, code] of Object.entries(CODES)) {
    const m = up.match(new RegExp('(^|[^A-Z])' + code + '(?![A-Z])\\s*-?\\s*([A-Z]?\\d{2,4}[A-Z]?)?'));
    if (m) { const p = places.find(q => q.name === name); if (p) return { place: p, room: m[2] || '' }; }
  }
  const low = t.toLowerCase();
  const p = [...places].sort((a, b) => b.name.length - a.name.length).find(q => low.includes(q.name.toLowerCase()));
  if (p) { const m = t.slice(low.indexOf(p.name.toLowerCase()) + p.name.length).match(/\d{2,4}[A-Z]?/i); return { place: p, room: m ? m[0] : '' }; }
  return null;
}

// Minimal iCalendar reader: SUMMARY, LOCATION, DTSTART (time and weekday) and RRULE BYDAY.
export function parseICS(text, places) {
  const out = [];
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  for (const block of unfolded.split('BEGIN:VEVENT').slice(1)) {
    const get = (k) => { const m = block.match(new RegExp('^' + k + '[^:\\n]*:(.*)$', 'm')); return m ? m[1].trim().replace(/\\,/g, ',') : ''; };
    const start = get('DTSTART'); const m = start.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
    if (!m) continue;
    const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
    const by = (get('RRULE').match(/BYDAY=([A-Z,]+)/) || [])[1];
    const map = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
    const days = by ? by.split(',').map(d => map[d.slice(-2)]).filter(d => d !== undefined) : [day];
    const loc = matchLocation(get('LOCATION'), places);
    out.push({ course: get('SUMMARY') || 'Class', days, time: `${m[4]}:${m[5]}`, building: loc ? loc.place.name : '', room: loc ? loc.room : get('LOCATION') });
  }
  return out;
}

export function nextClass(classes) {
  if (!classes.length) return null;
  const now = arlingtonNow();
  let best = null;
  for (const c of classes) {
    const [h, mm] = c.time.split(':').map(Number), mins = h * 60 + mm;
    for (const d of c.days) {
      let ahead = (d - now.weekday + 7) % 7;
      if (ahead === 0 && mins < now.minutes - 10) ahead = 7;
      const wait = ahead * 1440 + mins - now.minutes;
      if (!best || wait < best.wait) best = { c, wait, day: d, mins };
    }
  }
  return best;
}
export function describeWhen(n) {
  const day = n.wait < 1440 && n.day === arlingtonNow().weekday ? 'Today' : n.wait < 2880 ? 'Tomorrow' : DAYS[n.day];
  const inTxt = n.wait < 0 ? 'started ' + Math.round(-n.wait) + ' min ago' : n.wait < 90 ? 'in ' + Math.round(n.wait) + ' min' : '';
  return `${day} ${fmtClock(n.mins)}${inTxt ? ' · ' + inTxt : ''}`;
}

export function openTimetable(places, onGuide, onChange) {
  const root = document.getElementById('classes');
  root.classList.add('open');
  let classes = loadClasses();
  const render = () => {
    root.replaceChildren();
    const x = el('button', 'x', '×'); x.onclick = () => root.classList.remove('open');
    root.append(x, el('h3', '', 'My classes'));
    const n = nextClass(classes);
    const banner = el('div', 'tt-banner');
    if (n) banner.append(el('div', 'k', 'NEXT CLASS'), el('b', '', n.c.course), el('div', '', `${describeWhen(n)} · ${n.c.building ? (CODES[n.c.building] || n.c.building) : ''} ${n.c.room || ''}`));
    else banner.append(el('div', 'k', 'NO CLASSES YET'), el('div', '', 'Add your classes below, or import the calendar file from your schedule.'));
    root.append(banner);
    const list = el('div', 'tt-list');
    classes.forEach((c, i) => {
      const row = el('div', 'res'), nm = el('div', 'nm');
      nm.append(el('b', '', c.course), el('span', '', `${c.days.map(d => DAYS[d]).join(' ')} · ${fmtClock(Number(c.time.split(':')[0]) * 60 + Number(c.time.split(':')[1]))} · ${c.building ? (CODES[c.building] || c.building) : 'no building'} ${c.room || ''}`));
      const g = el('button', 'g', 'Guide me'); g.disabled = !c.building; g.onclick = () => { root.classList.remove('open'); onGuide(c); };
      const del = el('button', 't', 'Remove'); del.onclick = () => { classes.splice(i, 1); saveClasses(classes); onChange(); render(); };
      row.append(nm, g, del); list.append(row);
    });
    root.append(list);
    // add form
    const form = el('div', 'tt-form');
    const course = inp('Course, e.g. CSE 5311 Algorithms');
    const daysRow = el('div', 'cr-tog'); const picked = new Set();
    for (const d of [1, 2, 3, 4, 5]) { const b = el('button', 'chip', DAYS[d]); b.onclick = () => { picked.has(d) ? picked.delete(d) : picked.add(d); b.classList.toggle('on', picked.has(d)); }; daysRow.append(b); }
    const time = inp(''); time.type = 'time'; time.value = '10:00';
    const where = inp('Room, e.g. ERB 129 or Nedderman Hall 105'); where.setAttribute('list', 'tt-places');
    const dl = document.createElement('datalist'); dl.id = 'tt-places';
    for (const p of places.filter(q => q.cat === 'academic')) { const o = document.createElement('option'); o.value = (CODES[p.name] ? CODES[p.name] + ' · ' : '') + p.name; dl.append(o); }
    const msg = el('div', 'tt-msg');
    const add = el('button', 'g wide', 'Add class');
    add.onclick = () => {
      const loc = matchLocation(where.value.replace(/^[A-Z]+ · /, ''), places) || matchLocation(where.value, places);
      if (!course.value.trim()) { msg.textContent = 'Give the class a name.'; return; }
      if (!picked.size) { msg.textContent = 'Pick at least one day.'; return; }
      if (!loc) { msg.textContent = "I couldn't find that building. Try its code (like ERB) or its full name."; return; }
      classes.push({ course: course.value.trim(), days: [...picked].sort(), time: time.value || '10:00', building: loc.place.name, room: loc.room });
      saveClasses(classes); onChange(); render();
    };
    const file = document.createElement('input'); file.type = 'file'; file.accept = '.ics,text/calendar'; file.style.display = 'none';
    const imp = el('button', 't wide', 'Import .ics calendar file');
    imp.onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      const found = parseICS(await f.text(), places);
      if (!found.length) { msg.textContent = 'No classes found in that file.'; return; }
      classes = classes.concat(found); saveClasses(classes); onChange(); render();
      root.querySelector('.tt-msg').textContent = `Imported ${found.length} class${found.length > 1 ? 'es' : ''}. Check that each has a building.`;
    };
    form.append(el('div', 'cr-label', 'Add a class'), course, daysRow, time, where, dl, add, imp, file, msg,
      el('p', 'tt-note', 'Your classes stay in this browser only. Building codes match UTA\'s own (ERB, NH, UH, CPC, LS…).'));
    if (classes.length) { const clear = el('button', 'link', 'Remove all'); clear.onclick = () => { classes = []; saveClasses(classes); onChange(); render(); }; form.append(clear); }
    root.append(form);
  };
  render();
}
function el(tag, cls = '', text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function inp(ph) { const i = document.createElement('input'); i.placeholder = ph; i.className = 'tt-in'; return i; }
