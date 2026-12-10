// Pianta della casa. Unità = metri. x verso destra, z verso il basso (sud).
// Per adattarla alla tua casa basta cambiare rettangoli, porte e arredi.

export const ROOMS = [
  { id: 'camera',    name: 'Camera',    x: 0, z: 0,   w: 5, d: 4.5, floor: 'wood',  accent: '#8fb8ff' },
  { id: 'soggiorno', name: 'Soggiorno', x: 5, z: 0,   w: 7, d: 4.5, floor: 'wood2', accent: '#ffc46b' },
  { id: 'bagno',     name: 'Bagno',     x: 0, z: 4.5, w: 3, d: 3.5, floor: 'tile',  accent: '#7fe0d4' },
  { id: 'cucina',    name: 'Cucina',    x: 3, z: 4.5, w: 5, d: 5.5, floor: 'check', accent: '#ff9a8b' },
  { id: 'ingresso',  name: 'Ingresso',  x: 8, z: 4.5, w: 4, d: 5.5, floor: 'stone', accent: '#c6a8ff' },
];

// Porte: segmento di muro da lasciare aperto. axis 'x' = muro orizzontale (z fisso).
export const DOORS = [
  { axis: 'x', at: 4.5, from: 3.6, to: 4.6 },  // camera  <-> cucina
  { axis: 'x', at: 4.5, from: 1.0, to: 2.0 },  // camera  <-> bagno
  { axis: 'z', at: 5,   from: 1.4, to: 2.4 },  // camera  <-> soggiorno
  { axis: 'x', at: 4.5, from: 9.0, to: 10.5 }, // soggiorno <-> ingresso (open)
  { axis: 'z', at: 8,   from: 6.5, to: 7.5 },  // cucina  <-> ingresso
  { axis: 'x', at: 10,  from: 9.5, to: 10.5 }, // ingresso -> fuori (porta d'ingresso)
  { axis: 'x', at: 4.5, from: 6.0, to: 7.4 },  // soggiorno <-> cucina (open)
];

// Finestre: come le porte ma con muretto basso + vetro.
export const WINDOWS = [
  { axis: 'x', at: 0,  from: 1.5, to: 3.5 },
  { axis: 'x', at: 0,  from: 7,   to: 10 },
  { axis: 'z', at: 12, from: 1,   to: 4 },
  { axis: 'z', at: 0,  from: 5.5, to: 7 },
  { axis: 'x', at: 10, from: 4.2, to: 6.8 },
  { axis: 'z', at: 0,  from: 1.5, to: 3 },
];

// Arredi: tipo, posizione del centro, rotazione (in quarti di giro).
export const FURNITURE = [
  // camera
  { t: 'bed',        room: 'camera', x: 2.5, z: 1.25, r: 0 },
  { t: 'nightstand', room: 'camera', x: 1.05, z: 0.45 },
  { t: 'nightstand', room: 'camera', x: 3.95, z: 0.45 },
  { t: 'wardrobe',   room: 'camera', x: 0.4, z: 2.9, r: 1 },
  { t: 'rug',        room: 'camera', x: 2.5, z: 3.1, w: 2.4, d: 1.2, color: '#c9b6e4' },
  { t: 'plant',      room: 'camera', x: 4.55, z: 4.0 },
  { t: 'desk',       room: 'camera', x: 4.55, z: 2.6, r: 3 },
  // soggiorno
  { t: 'sofa',       room: 'soggiorno', x: 8.5, z: 3.55, r: 2 },
  { t: 'coffee',     room: 'soggiorno', x: 8.5, z: 2.3 },
  { t: 'tv',         room: 'soggiorno', x: 8.5, z: 0.35 },
  { t: 'rug',        room: 'soggiorno', x: 8.5, z: 2.2, w: 3.6, d: 2.4, color: '#e8b4a8', round: true },
  { t: 'armchair',   room: 'soggiorno', x: 11.2, z: 2.4, r: 3 },
  { t: 'plant',      room: 'soggiorno', x: 11.5, z: 0.5 },
  { t: 'plant',      room: 'soggiorno', x: 5.5, z: 0.5 },
  { t: 'shelf',      room: 'soggiorno', x: 5.35, z: 3.3, r: 1 },
  { t: 'lamp',       room: 'soggiorno', x: 11.5, z: 4.0 },
  // bagno
  { t: 'tub',        room: 'bagno', x: 0.85, z: 6.6, r: 1 },
  { t: 'toilet',     room: 'bagno', x: 2.6, z: 7.5, r: 2 },
  { t: 'sink',       room: 'bagno', x: 2.65, z: 5.6, r: 3 },
  // cucina
  { t: 'counter',    room: 'cucina', x: 5.5, z: 9.65, w: 4.8, r: 2 },
  { t: 'fridge',     room: 'cucina', x: 7.55, z: 8.4, r: 3 },
  { t: 'table',      room: 'cucina', x: 5.0, z: 6.8 },
  { t: 'chair',      room: 'cucina', x: 4.35, z: 6.4, r: 1 },
  { t: 'chair',      room: 'cucina', x: 4.35, z: 7.2, r: 1 },
  { t: 'chair',      room: 'cucina', x: 5.65, z: 6.4, r: 3 },
  { t: 'chair',      room: 'cucina', x: 5.65, z: 7.2, r: 3 },
  { t: 'plant',      room: 'cucina', x: 3.45, z: 9.5 },
  // ingresso
  { t: 'bench',      room: 'ingresso', x: 11.55, z: 7.8, r: 3 },
  { t: 'coat',       room: 'ingresso', x: 11.55, z: 6.0 },
  { t: 'rug',        room: 'ingresso', x: 10, z: 9.2, w: 1.6, d: 1.0, color: '#7a8a9e' },
  { t: 'plant',      room: 'ingresso', x: 8.45, z: 9.55 },
];

// Esterno: patio, vialetto, alberi, vasi.
export const OUTDOOR = {
  ground: { w: 30, d: 26 },
  patios: [
    { x: 0, z: 8, w: 3, d: 3.2, color: '#c98f7a' },
    { x: 8.6, z: 10, w: 2.8, d: 5, color: '#d9cbb5' },
  ],
  trees: [[-3, 1], [-2.5, 9], [15, -1.5], [15.5, 8.5], [4, -3], [13, 13.5], [-3.5, 13]],
  bushes: [[-0.8, 3], [-0.8, 5.5], [12.8, 1.5], [12.8, 4], [6, 10.8], [3.5, 10.8], [1, 11.6], [12.2, 11.5]],
  pots: [[0.6, 8.8], [1.7, 8.8], [2.4, 10.4], [0.5, 10.6]],
};

// Bounding box della casa (per centrare la camera)
export const HOUSE_BOUNDS = { x: 0, z: 0, w: 12, d: 10 };

// Posti speciali: quando il modello allenato riconosce un'etichetta (es. "divano"),
// gli omini di quella stanza vanno in questi punti e assumono la posa indicata.
// rot = direzione in cui guarda la persona (radianti, 0 = verso sud / +z).
export const SPOTS = {
  soggiorno: {
    divano:   [{ x: 8.0, z: 3.62, rot: Math.PI, pose: 'sit', y: 0.6 }, { x: 9.0, z: 3.62, rot: Math.PI, pose: 'sit', y: 0.6 }, { x: 8.5, z: 3.62, rot: Math.PI, pose: 'sit', y: 0.6 }],
    poltrona: [{ x: 11.3, z: 2.4, rot: -Math.PI / 2, pose: 'sit', y: 0.55 }],
  },
  camera: {
    letto:     [{ x: 2.05, z: 1.5, rot: 0, pose: 'lie', y: 0.62 }, { x: 2.95, z: 1.5, rot: 0, pose: 'lie', y: 0.62 }],
    scrivania: [{ x: 4.0, z: 2.6, rot: Math.PI / 2, pose: 'sit', y: 0.5 }],
  },
  cucina: {
    tavolo: [{ x: 4.3, z: 6.4, rot: Math.PI / 2, pose: 'sit', y: 0.52 }, { x: 5.7, z: 7.2, rot: -Math.PI / 2, pose: 'sit', y: 0.52 },
             { x: 4.3, z: 7.2, rot: Math.PI / 2, pose: 'sit', y: 0.52 }, { x: 5.7, z: 6.4, rot: -Math.PI / 2, pose: 'sit', y: 0.52 }],
  },
  bagno: {
    vasca: [{ x: 0.85, z: 6.9, rot: 0, pose: 'lie', y: 0.35 }],
  },
};

// Come raccontare un'etichetta a parole
export const LABEL_TEXT = {
  divano: 'sul divano', poltrona: 'in poltrona', letto: 'a letto', scrivania: 'alla scrivania',
  tavolo: 'al tavolo', vasca: 'nella vasca', gatto: 'il gatto', cane: 'il cane',
};
