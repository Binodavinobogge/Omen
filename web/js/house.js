// Pianta della casa. Unità = metri. x verso destra, z verso il basso (sud).
// La pianta vera si disegna dall'editor (editor.html) e viene salvata sul server;
// qui c'è solo la casa di esempio e le funzioni che ricavano il resto (giardino,
// posti a sedere) dalla pianta.

export const DEFAULT_LAYOUT = {
  version: 1,
  rooms: [
  { id: 'camera',    name: 'Camera',    x: 0, z: 0,   w: 5, d: 4.5, floor: 'wood',  accent: '#8fb8ff' },
  { id: 'soggiorno', name: 'Soggiorno', x: 5, z: 0,   w: 7, d: 4.5, floor: 'wood2', accent: '#ffc46b' },
  { id: 'bagno',     name: 'Bagno',     x: 0, z: 4.5, w: 3, d: 3.5, floor: 'tile',  accent: '#7fe0d4' },
  { id: 'cucina',    name: 'Cucina',    x: 3, z: 4.5, w: 5, d: 5.5, floor: 'check', accent: '#ff9a8b' },
  { id: 'ingresso',  name: 'Ingresso',  x: 8, z: 4.5, w: 4, d: 5.5, floor: 'stone', accent: '#c6a8ff' },
],

// Porte: segmento di muro da lasciare aperto. axis 'x' = muro orizzontale (z fisso).
  doors: [
  { axis: 'x', at: 4.5, from: 3.6, to: 4.6 },  // camera  <-> cucina
  { axis: 'x', at: 4.5, from: 1.0, to: 2.0 },  // camera  <-> bagno
  { axis: 'z', at: 5,   from: 1.4, to: 2.4 },  // camera  <-> soggiorno
  { axis: 'x', at: 4.5, from: 9.0, to: 10.5 }, // soggiorno <-> ingresso (open)
  { axis: 'z', at: 8,   from: 6.5, to: 7.5 },  // cucina  <-> ingresso
  { axis: 'x', at: 10,  from: 9.5, to: 10.5 }, // ingresso -> fuori (porta d'ingresso)
  { axis: 'x', at: 4.5, from: 6.0, to: 7.4 },  // soggiorno <-> cucina (open)
],

// Finestre: come le porte ma con muretto basso + vetro.
  windows: [
  { axis: 'x', at: 0,  from: 1.5, to: 3.5 },
  { axis: 'x', at: 0,  from: 7,   to: 10 },
  { axis: 'z', at: 12, from: 1,   to: 4 },
  { axis: 'z', at: 0,  from: 5.5, to: 7 },
  { axis: 'x', at: 10, from: 4.2, to: 6.8 },
  { axis: 'z', at: 0,  from: 1.5, to: 3 },
],

// Arredi: tipo, posizione del centro, rotazione (in quarti di giro).
  furniture: [
  // camera
  { t: 'bed',        x: 2.5, z: 1.25, r: 0 },
  { t: 'nightstand', x: 1.05, z: 0.45 },
  { t: 'nightstand', x: 3.95, z: 0.45 },
  { t: 'wardrobe',   x: 0.4, z: 2.9, r: 1 },
  { t: 'rug',        x: 2.5, z: 3.1, w: 2.4, d: 1.2, color: '#c9b6e4' },
  { t: 'plant',      x: 4.55, z: 4.0 },
  { t: 'desk',       x: 4.55, z: 2.6, r: 3 },
  // soggiorno
  { t: 'sofa',       x: 8.5, z: 3.55, r: 2 },
  { t: 'coffee',     x: 8.5, z: 2.3 },
  { t: 'tv',         x: 8.5, z: 0.35 },
  { t: 'rug',        x: 8.5, z: 2.2, w: 3.6, d: 2.4, color: '#e8b4a8', round: true },
  { t: 'armchair',   x: 11.2, z: 2.4, r: 1 },
  { t: 'plant',      x: 11.5, z: 0.5 },
  { t: 'plant',      x: 5.5, z: 0.5 },
  { t: 'shelf',      x: 5.35, z: 3.3, r: 1 },
  { t: 'lamp',       x: 11.5, z: 4.0 },
  // bagno
  { t: 'tub',        x: 0.85, z: 6.6, r: 1 },
  { t: 'toilet',     x: 2.6, z: 7.5, r: 2 },
  { t: 'sink',       x: 2.65, z: 5.6, r: 3 },
  // cucina
  { t: 'counter',    x: 5.5, z: 9.65, w: 4.8, r: 2 },
  { t: 'fridge',     x: 7.55, z: 8.4, r: 3 },
  { t: 'table',      x: 5.0, z: 6.8 },
  { t: 'chair',      x: 4.35, z: 6.4, r: 3 },
  { t: 'chair',      x: 4.35, z: 7.2, r: 3 },
  { t: 'chair',      x: 5.65, z: 6.4, r: 1 },
  { t: 'chair',      x: 5.65, z: 7.2, r: 1 },
  { t: 'plant',      x: 3.45, z: 9.5 },
  // ingresso
  { t: 'bench',      x: 11.55, z: 7.8, r: 3 },
  { t: 'coat',       x: 11.55, z: 6.0 },
  { t: 'rug',        x: 10, z: 9.2, w: 1.6, d: 1.0, color: '#7a8a9e' },
  { t: 'plant',      x: 8.45, z: 9.55 },
],

};

// Tipi di pavimento e mobili disponibili nell'editor
export const FLOORS = { wood: 'Parquet chiaro', wood2: 'Parquet scuro', tile: 'Piastrelle', check: 'Scacchi', stone: 'Pietra' };
export const FURNITURE_TYPES = {
  sofa: 'Divano', armchair: 'Poltrona', coffee: 'Tavolino', tv: 'TV', shelf: 'Libreria', lamp: 'Lampada', plant: 'Pianta',
  bed: 'Letto', nightstand: 'Comodino', wardrobe: 'Armadio', desk: 'Scrivania',
  table: 'Tavolo', chair: 'Sedia', counter: 'Cucina', fridge: 'Frigo',
  tub: 'Vasca', toilet: 'WC', sink: 'Lavandino', bench: 'Panca', coat: 'Appendiabiti', rug: 'Tappeto',
};
// ingombro (larghezza, profondità) di ogni mobile, usato dall'editor
export const FURNITURE_SIZE = {
  sofa: [2.4, 0.95], armchair: [0.9, 0.85], coffee: [1.1, 1.1], tv: [1.8, 0.45], shelf: [1.2, 0.35], lamp: [0.5, 0.5], plant: [0.45, 0.45],
  bed: [1.9, 2.3], nightstand: [0.5, 0.45], wardrobe: [1.6, 0.6], desk: [1.2, 0.6], table: [1.0, 1.4], chair: [0.45, 0.45],
  counter: [3, 0.6], fridge: [0.75, 0.7], tub: [1.7, 0.8], toilet: [0.5, 0.65], sink: [0.9, 0.5], bench: [1.2, 0.4], coat: [0.45, 0.45], rug: [2, 1.4],
};
export const ACCENTS = ['#ffc46b', '#8fb8ff', '#7fe0d4', '#ff9a8b', '#c6a8ff', '#a8e07f', '#ff8fd0', '#f2e46b'];

// Dati "vivi": gli altri moduli importano questi oggetti; setLayout() li riempie.
export const ROOMS = [];
export const DOORS = [];
export const WINDOWS = [];
export const FURNITURE = [];
export const OUTDOOR = { ground: { w: 30, d: 26 }, patios: [], trees: [], bushes: [], pots: [] };
export const HOUSE_BOUNDS = { x: 0, z: 0, w: 12, d: 10 };
export const SPOTS = {};

export function setLayout(layout) {
  const L = layout && Array.isArray(layout.rooms) && layout.rooms.length ? layout : DEFAULT_LAYOUT;
  ROOMS.splice(0, ROOMS.length, ...L.rooms.map((r) => ({ ...r })));
  DOORS.splice(0, DOORS.length, ...(L.doors || []));
  WINDOWS.splice(0, WINDOWS.length, ...(L.windows || []));
  FURNITURE.splice(0, FURNITURE.length, ...(L.furniture || []));
  const x0 = Math.min(...ROOMS.map((r) => r.x)), z0 = Math.min(...ROOMS.map((r) => r.z));
  const x1 = Math.max(...ROOMS.map((r) => r.x + r.w)), z1 = Math.max(...ROOMS.map((r) => r.z + r.d));
  Object.assign(HOUSE_BOUNDS, { x: x0, z: z0, w: x1 - x0, d: z1 - z0 });
  buildOutdoor();
  buildSpots();
}

export function roomAt(x, z) {
  return ROOMS.find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) || null;
}

// numeri pseudo-casuali ripetibili (il giardino è sempre uguale per la stessa casa)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function buildOutdoor() {
  const b = HOUSE_BOUNDS;
  const margin = 6;
  OUTDOOR.ground = { w: b.w + margin * 2 + 6, d: b.d + margin * 2 + 4 };
  const r = rng(Math.round(b.w * 31 + b.d * 17));
  const inside = (x, z, pad) => x > b.x - pad && x < b.x + b.w + pad && z > b.z - pad && z < b.z + b.d + pad;
  // vialetto dalla porta d'ingresso più a sud
  const front = DOORS.filter((d) => d.axis === 'x' && Math.abs(d.at - (b.z + b.d)) < 1e-3).sort((a, c) => c.at - a.at)[0];
  OUTDOOR.patios = front ? [{ x: (front.from + front.to) / 2 - 1.1, z: b.z + b.d, w: 2.2, d: margin + 2, color: '#d9cbb5' }] : [];
  const onPath = (x, z) => OUTDOOR.patios.some((p) => x > p.x - 1.2 && x < p.x + p.w + 1.2 && z > p.z - 0.5);
  OUTDOOR.trees = []; OUTDOOR.bushes = []; OUTDOOR.pots = [];
  for (let i = 0; i < 400 && OUTDOOR.trees.length < 8; i++) {
    const x = b.x - margin + r() * (b.w + margin * 2), z = b.z - margin + r() * (b.d + margin * 2);
    if (inside(x, z, 2.2) || onPath(x, z) || OUTDOOR.trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 3.5)) continue;
    OUTDOOR.trees.push([x, z]);
  }
  // cespugli lungo i muri esterni
  const per = 2 * (b.w + b.d);
  for (let t = r() * 2; t < per; t += 2.2 + r() * 2.5) {
    let x, z;
    if (t < b.w) { x = b.x + t; z = b.z - 0.8; } else if (t < b.w + b.d) { x = b.x + b.w + 0.8; z = b.z + t - b.w; }
    else if (t < 2 * b.w + b.d) { x = b.x + b.w - (t - b.w - b.d); z = b.z + b.d + 0.8; } else { x = b.x - 0.8; z = b.z + b.d - (t - 2 * b.w - b.d); }
    if (!onPath(x, z)) OUTDOOR.bushes.push([x, z]);
  }
}

// Posti a sedere / sdraiarsi ricavati dai mobili: divano e poltrona -> "divano", letto -> "letto", sedie -> "tavolo".
const SEATS = {
  sofa: { label: 'divano', pose: 'sit', y: 0.6, at: [[-0.55, -0.05], [0.55, -0.05], [0, -0.05]] },
  armchair: { label: 'divano', pose: 'sit', y: 0.55, at: [[0, -0.05]] },
  bed: { label: 'letto', pose: 'lie', y: 0.62, at: [[-0.45, 0.25], [0.45, 0.25]] },
  chair: { label: 'tavolo', pose: 'sit', y: 0.52, at: [[0, -0.02]] },
  tub: { label: 'vasca', pose: 'lie', y: 0.35, at: [[0, 0.3]], turn: true },
};

function buildSpots() {
  for (const k of Object.keys(SPOTS)) delete SPOTS[k];
  for (const f of FURNITURE) {
    const seat = SEATS[f.t];
    const room = seat && roomAt(f.x, f.z);
    if (!room) continue;
    const th = -(f.r || 0) * Math.PI / 2;
    const list = ((SPOTS[room.id] ||= {})[seat.label] ||= []);
    for (const [lx, lz] of seat.at) {
      list.push({ x: f.x + lx * Math.cos(th) + lz * Math.sin(th), z: f.z - lx * Math.sin(th) + lz * Math.cos(th),
        rot: th + (seat.turn ? -Math.PI / 2 : 0), pose: seat.pose, y: seat.y });
    }
  }
  // i posti dei divani prima di quelli delle poltrone
  for (const room of Object.values(SPOTS)) for (const list of Object.values(room)) list.sort((a, b) => b.y - a.y);
}

// Come raccontare un'etichetta a parole
export const LABEL_TEXT = {
  divano: 'sul divano', poltrona: 'in poltrona', letto: 'a letto', scrivania: 'alla scrivania',
  tavolo: 'al tavolo', vasca: 'nella vasca', gatto: 'il gatto', cane: 'il cane', movimento: 'in movimento',
};

setLayout(DEFAULT_LAYOUT);
