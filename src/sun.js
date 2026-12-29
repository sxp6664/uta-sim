// Where the sun is over Arlington for a given moment, and the clock that drives it.
// Solar position from the standard low-precision formulas (accurate to about a degree).
export const LAT = 32.7305, LON = -97.1145, TZ = 'America/Chicago';
const rad = Math.PI / 180;

export function sunPosition(date, lat = LAT, lon = LON) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const ha = ((gmst * 15 + lon) * rad - ra);
  const la = lat * rad;
  const elev = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;  // from north, clockwise
  return { elev: elev / rad, azim: ((az / rad) % 360 + 360) % 360 };
}

// Minutes after midnight in Arlington right now, and today's date there.
export function arlingtonNow(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }).formatToParts(now).map(x => [x.type, x.value]));
  const h = Number(p.hour) % 24;
  return { minutes: h * 60 + Number(p.minute) + Number(p.second) / 60, y: Number(p.year), m: Number(p.month), d: Number(p.day), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}

// The UTC moment for a given Arlington date and minutes after midnight.
export function arlingtonToDate(y, m, d, minutes) {
  const guess = new Date(Date.UTC(y, m - 1, d, 0, 0) + minutes * 60000 + 6 * 3600000);   // CST guess
  const back = arlingtonNow(guess);
  const diff = (back.minutes - minutes + 1440 * 1.5) % 1440 - 720;
  return new Date(guess.getTime() - diff * 60000);
}

export function fmtClock(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
