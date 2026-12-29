// What each building looks like. Named UTA buildings follow photos of the real ones (Wikimedia
// Commons, March 2021); unnamed campus buildings get one of the same families, so neighbours differ
// the way they do on the real campus. kind = facade texture; wall = tint; trim = parapet/cornice
// colour; fascia = overhanging concrete roof slab (m); cornice = projecting stone ledge (m);
// h = height override (m) where the map's height is clearly off.
export const KINDS = ['facade', 'strip', 'grid', 'classical', 'band', 'glass', 'tower', 'blank', 'block', 'modern'];

const NAMED = [
  [/^Pickard Hall/, { kind: 'block', wall: '#cfa877', trim: '#d9bb90' }],
  [/^Ransom Hall/, { kind: 'classical', wall: '#e8dcc0', trim: '#f4eee0', cornice: 0.5 }],
  [/^Preston Hall/, { kind: 'classical', wall: '#dcc68f', trim: '#efe5c6', cornice: 0.45, h: 14 }],
  [/^College Hall/, { kind: 'facade', wall: '#a0583c', trim: '#d8cbb4' }],
  [/^Woolf Hall/, { kind: 'band', wall: '#ece9e1', trim: '#f6f4ee', fascia: 0.6 }],
  [/^Science Hall/, { kind: 'blank', wall: '#b8673f', trim: '#ece6da', fascia: 1.6 }],
  [/^University Hall/, { kind: 'strip', wall: '#9c5e3e', trim: '#d6cdbd', fascia: 1.8 }],
  [/^Nedderman Hall/, { kind: 'strip', wall: '#c9a06c', trim: '#e2cfae' }],
  [/^Engineering Research Building/, { kind: 'modern', wall: '#cfae82', trim: '#ebe1cc' }],
  [/^Engineering Lab Building/, { kind: 'strip', wall: '#c49a68', trim: '#e2cfae' }],
  [/^UTA University Library/, { kind: 'strip', wall: '#b88a5e', trim: '#d9c6a8' }],
  [/^Business Building/, { kind: 'grid', wall: '#d4b07a', trim: '#e6d3b0' }],
  [/^Life Science Building/, { kind: 'grid', wall: '#d2a86c', trim: '#e6d3b0' }],
  [/^Chemistry & Physics Building/, { kind: 'modern', wall: '#c99a66', trim: '#ece6dc' }],
  [/^Chemistry Research Building/, { kind: 'grid', wall: '#cda374', trim: '#e6d3b0' }],
  [/^(Carlisle Hall|Hammond Hall)/, { kind: 'tower', wall: '#c39662', trim: '#d9c3a0', h: 30 }],
  [/^Trimble Hall/, { kind: 'tower', wall: '#b98d5e', trim: '#d9c3a0' }],
  [/^CAPPA/, { kind: 'grid', wall: '#d1ad78', trim: '#e6d3b0' }],
  [/^University Administration Building/, { kind: 'strip', wall: '#c9a574', trim: '#efece6' }],
  [/^Fine Arts Building/, { kind: 'blank', wall: '#c09464', trim: '#dcc7a6' }],
  [/^Texas Hall/, { kind: 'blank', wall: '#c4a070', trim: '#e0cfb2', fascia: 1.0 }],
  [/^(SEIR Building|Maverick Activities Center|Smart Hospital|School of Social Work|Student and Administration Building|Earth & Environmental)/, { kind: 'glass', wall: '#cfdbe4', trim: '#dfe4e8' }],
  [/^Trinity Hall/, { kind: 'glass', wall: '#b9c1c8', trim: '#7d858c' }],
  [/^Wade Building/, { kind: 'glass', wall: '#a8b6c4', trim: '#e9e6df' }],
  [/^EH Hereford University Center/, { kind: 'strip', wall: '#a9603f', trim: '#e4ddd0' }],
  [/^College Park Center/, { kind: 'strip', wall: '#b98a5c', trim: '#e2d6c2' }],
  [/^(Kalpana Chawla Hall|Arlington Hall|Vandergriff Hall|West Hall|Maverick Hall|Timber Brook|Meadow Run|Arbor Oaks|University Village)/, { kind: 'facade', wall: '#a95c3f', trim: '#e2d8c8' }],
  [/^(The Commons|Liv\+|The Heights on Pecan|848 Mitchell|Center Point|The Lofts)/, { kind: 'modern', wall: '#c9ab84', trim: '#e9e3d8' }],
  [/^(Physical Education|Swift Center)/, { kind: 'blank', wall: '#c29a6a', trim: '#e0cfb2' }],
  [/^(Maverick Parking Garage|West Campus Parking Garage)/, { kind: 'band', wall: '#d7d3ca', trim: '#d7d3ca' }],
];

// Families for unnamed campus buildings, weighted the way the real campus mixes them.
const CAMPUS_MIX = [
  [0.30, { kind: 'facade', walls: ['#9e4b33', '#a8563b', '#8e4330', '#b0603f'] }],
  [0.25, { kind: 'strip', walls: ['#c9a06c', '#bf9462', '#d1ab78', '#b88a5e'] }],
  [0.15, { kind: 'grid', walls: ['#d2a86c', '#cba070', '#d6b483'] }],
  [0.12, { kind: 'blank', walls: ['#b8673f', '#c09464', '#a9603f'] }],
  [0.10, { kind: 'band', walls: ['#ece9e1', '#dcd8cf'] }],
  [0.08, { kind: 'glass', walls: ['#cfdbe4', '#b9c6cf'] }],
];
const TOWN_MIX = [
  [0.35, { kind: 'blank', walls: ['#cfc6b8', '#b8b2a7', '#d9d2c4', '#c2b29b', '#a99f92'] }],
  [0.30, { kind: 'facade', walls: ['#cfc6b8', '#c9ab86', '#b98d6a', '#d0c7b8'] }],
  [0.20, { kind: 'strip', walls: ['#d8d2c6', '#c5a17a', '#b9b3a8'] }],
  [0.15, { kind: 'glass', walls: ['#c9d3da', '#b4c0c9'] }],
];
const APT_MIX = [
  [0.6, { kind: 'facade', walls: ['#dccbb0', '#c9ab86', '#e4d8c4', '#b98d6a', '#d0c7b8', '#a95c3f'] }],
  [0.4, { kind: 'modern', walls: ['#c9ab84', '#d8cdb9', '#b9a58c'] }],
];

function fromMix(mix, r1, r2) {
  let acc = 0;
  for (const [w, s] of mix) { acc += w; if (r1 <= acc) return { kind: s.kind, wall: s.walls[Math.floor(r2 * s.walls.length)] }; }
  const s = mix[mix.length - 1][1]; return { kind: s.kind, wall: s.walls[0] };
}

// b: building record; campus: on UTA land; r1, r2: stable random numbers for this building.
export function styleFor(b, campus, r1, r2) {
  if (b.n) for (const [re, s] of NAMED) if (re.test(b.n)) return { ...s };
  if (b.t === 'apartments' || b.t === 'dormitory') return fromMix(APT_MIX, r1, r2);
  if (b.t === 'parking') return { kind: 'band', wall: '#d7d3ca' };
  return fromMix(campus ? CAMPUS_MIX : TOWN_MIX, r1, r2);
}
