// Editor 2D della casa: stanze, porte, finestre, pavimenti, mobili e sensori.
import { DEFAULT_LAYOUT, FLOORS, FURNITURE_TYPES, FURNITURE_SIZE, ACCENTS } from './house.js';
import { loadLayout, saveLayout, resetLayout } from './layout-store.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#ed-canvas');
const ctx = canvas.getContext('2d');
const panel = $('#ed-panel');

const FLOOR_COLORS = { wood: '#b98252', wood2: '#8f5a33', tile: '#dfe6e8', check: '#9aa3aa', stone: '#b8b0a3' };
const FURN_COLORS = { sofa: '#5e7f8f', armchair: '#c97b5a', bed: '#7f9cc9', rug: '#c9b6e4', plant: '#4f9a4a', tv: '#2a2f3a',
  table: '#c89b6d', chair: '#a5825c', counter: '#e6e2da', fridge: '#cfd6db', tub: '#f4f6f7', toilet: '#f4f6f7', sink: '#9a7b5f' };
const SNAP = 0.25;
const snap = (v, s = SNAP) => Math.round(v / s) * s;
const clone = (o) => JSON.parse(JSON.stringify(o));

let layout, live = false;
let mapping = {}, nodes = [];
let tool = 'select';
let furnType = 'sofa';
let sel = null;                 // { kind: 'room'|'door'|'window'|'furniture', i }
let drag = null;
const undo = [];
let dirty = false;
const view = { scale: 40, ox: 0, oy: 0 }; // pixel per metro e spostamento

// ---------------- coordinate ----------------
function fit() {
  const r = layout.rooms;
  const x0 = Math.min(...r.map((a) => a.x)), z0 = Math.min(...r.map((a) => a.z));
  const x1 = Math.max(...r.map((a) => a.x + a.w)), z1 = Math.max(...r.map((a) => a.z + a.d));
  const phone = innerWidth <= 760;
  const left = phone ? 12 : 100, right = phone ? 12 : 380, top = phone ? 76 : 96, bottom = phone ? innerHeight * 0.45 : 70;
  const W = innerWidth - left - right, H = innerHeight - top - bottom;
  view.scale = Math.max(12, Math.min(90, Math.min(W / (x1 - x0 + (phone ? 0.6 : 2)), H / (z1 - z0 + (phone ? 0.6 : 2)))));
  view.ox = left + (W - (x1 - x0) * view.scale) / 2 - x0 * view.scale;
  view.oy = top + (H - (z1 - z0) * view.scale) / 2 - z0 * view.scale;
}
const sx = (x) => view.ox + x * view.scale;
const sy = (z) => view.oy + z * view.scale;
const wx = (px) => (px - view.ox) / view.scale;
const wz = (py) => (py - view.oy) / view.scale;

// ---------------- disegno ----------------
function render() {
  if (!layout) return;
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, innerWidth, innerHeight);
  grid();
  layout.rooms.forEach((r, i) => drawRoomFloor(r, sel?.kind === 'room' && sel.i === i));
  layout.furniture.forEach((f, i) => drawFurniture(f, sel?.kind === 'furniture' && sel.i === i));
  drawWalls();
  layout.rooms.forEach((r, i) => drawRoomLabel(r, sel?.kind === 'room' && sel.i === i));
  if (drag?.type === 'draw') {
    const a = drag.rect;
    ctx.strokeStyle = '#3cff9e'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
    ctx.strokeRect(sx(a.x), sy(a.z), a.w * view.scale, a.d * view.scale);
    ctx.setLineDash([]);
    label(`${a.w.toFixed(2)} × ${a.d.toFixed(2)} m`, sx(a.x + a.w / 2), sy(a.z + a.d / 2), '#3cff9e');
  }
  if (sel?.kind === 'room') handles(layout.rooms[sel.i]);
}

function grid() {
  const step = view.scale;
  ctx.lineWidth = 1;
  for (let k = 0; k < 2; k++) {
    const s = k === 0 ? step / 2 : step;
    ctx.strokeStyle = k === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    for (let x = view.ox % s; x < innerWidth; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, innerHeight); }
    for (let y = view.oy % s; y < innerHeight; y += s) { ctx.moveTo(0, y); ctx.lineTo(innerWidth, y); }
    ctx.stroke();
  }
}

function drawRoomFloor(r, selected) {
  ctx.fillStyle = FLOOR_COLORS[r.floor] || '#b98252';
  ctx.globalAlpha = 0.55;
  ctx.fillRect(sx(r.x), sy(r.z), r.w * view.scale, r.d * view.scale);
  ctx.globalAlpha = 1;
  if (selected) { ctx.fillStyle = 'rgba(60,255,158,0.10)'; ctx.fillRect(sx(r.x), sy(r.z), r.w * view.scale, r.d * view.scale); }
}

function drawWalls() {
  const t = Math.max(3, 0.15 * view.scale);
  ctx.lineCap = 'square';
  ctx.strokeStyle = '#e9e4da';
  ctx.lineWidth = t;
  for (const r of layout.rooms) ctx.strokeRect(sx(r.x), sy(r.z), r.w * view.scale, r.d * view.scale);
  const opening = (o, kind, i) => {
    const selected = sel?.kind === kind && sel.i === i;
    const [x1, y1, x2, y2] = o.axis === 'x' ? [sx(o.from), sy(o.at), sx(o.to), sy(o.at)] : [sx(o.at), sy(o.from), sx(o.at), sy(o.to)];
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#070a12'; ctx.lineWidth = t + 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (kind === 'window') {
      ctx.strokeStyle = selected ? '#3cff9e' : '#7cc8ec'; ctx.lineWidth = t * 0.6;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    } else {
      ctx.strokeStyle = selected ? '#3cff9e' : 'rgba(233,228,218,0.6)'; ctx.lineWidth = 1.5;
      const len = Math.hypot(x2 - x1, y2 - y1);
      ctx.beginPath();
      if (o.axis === 'x') { ctx.moveTo(x1, y1); ctx.lineTo(x1, y1 - len); ctx.arc(x1, y1, len, -Math.PI / 2, 0); }
      else { ctx.moveTo(x1, y1); ctx.lineTo(x1 + len, y1); ctx.arc(x1, y1, len, 0, Math.PI / 2); }
      ctx.stroke();
      if (selected) { ctx.lineWidth = t; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    }
  };
  layout.doors.forEach((o, i) => opening(o, 'door', i));
  layout.windows.forEach((o, i) => opening(o, 'window', i));
}

function furnBox(f) {
  const [w0, d0] = FURNITURE_SIZE[f.t] || [0.6, 0.6];
  const w = f.w || w0, d = f.d || d0;
  return (f.r || 0) % 2 ? { w: d, d: w } : { w, d };
}

function drawFurniture(f, selected) {
  const { w, d } = furnBox(f);
  const x = sx(f.x - w / 2), y = sy(f.z - d / 2);
  ctx.fillStyle = f.color || FURN_COLORS[f.t] || '#8a6343';
  ctx.globalAlpha = f.t === 'rug' ? 0.5 : 0.95;
  if (f.round || f.t === 'coffee' || f.t === 'plant' || f.t === 'lamp') {
    ctx.beginPath(); ctx.ellipse(sx(f.x), sy(f.z), w * view.scale / 2, d * view.scale / 2, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillRect(x, y, w * view.scale, d * view.scale);
  }
  ctx.globalAlpha = 1;
  // lato "davanti" del mobile (dove ci si siede / si guarda)
  if (['sofa', 'armchair', 'bed', 'chair', 'tv', 'desk', 'wardrobe', 'shelf'].includes(f.t)) {
    const th = -(f.r || 0) * Math.PI / 2;
    const [w0, d0] = FURNITURE_SIZE[f.t];
    const bx = -Math.sin(th) * 0, bz = -d0 / 2; // retro = -z locale
    const px = f.x + Math.cos(th) * bx + Math.sin(th) * bz, pz = f.z - Math.sin(th) * bx + Math.cos(th) * bz;
    const ax = Math.cos(th) * (w0 / 2), az = -Math.sin(th) * (w0 / 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(2, 0.12 * view.scale); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(sx(px - ax), sy(pz - az)); ctx.lineTo(sx(px + ax), sy(pz + az)); ctx.stroke();
  }
  if (selected) {
    ctx.strokeStyle = '#3cff9e'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.strokeRect(x - 3, y - 3, w * view.scale + 6, d * view.scale + 6); ctx.setLineDash([]);
  }
  if (view.scale > 28 && w * view.scale > 40) label(FURNITURE_TYPES[f.t] || f.t, sx(f.x), sy(f.z), 'rgba(255,255,255,0.85)', 10);
}

function drawRoomLabel(r) {
  const cx = sx(r.x + r.w / 2), cy = sy(r.z) + 16;
  const node = Object.entries(mapping).find(([, v]) => v === r.id)?.[0];
  label(r.name.toUpperCase(), cx, cy + 2, '#fff', 11, r.accent);
  if (view.scale >= 30 || node) label(node ? `ESP32 #${node}` : 'nessun sensore', cx, cy + 20, node ? '#3cff9e' : 'rgba(255,255,255,0.45)', 9.5);
}

function label(text, x, y, color, size = 11, dot) {
  ctx.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
  const w = ctx.measureText(text).width + (dot ? 16 : 10);
  ctx.fillStyle = 'rgba(7,10,18,0.78)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - size, w, size + 8, 5); ctx.fill();
  if (dot) { ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(x - w / 2 + 8, y - size / 2 + 4, 3, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + (dot ? 4 : 0), y - size / 2 + 4);
}

function handles(r) {
  ctx.fillStyle = '#3cff9e';
  for (const [x, z] of corners(r)) { ctx.beginPath(); ctx.arc(sx(x), sy(z), 6, 0, Math.PI * 2); ctx.fill(); }
}
const corners = (r) => [[r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d]];

// ---------------- selezione e modifica ----------------
function hit(px, py) {
  const x = wx(px), z = wz(py);
  if (sel?.kind === 'room') {
    const k = corners(layout.rooms[sel.i]).findIndex(([cx, cz]) => Math.hypot(sx(cx) - px, sy(cz) - py) < 12);
    if (k >= 0) return { kind: 'corner', i: sel.i, k };
  }
  for (let i = layout.furniture.length - 1; i >= 0; i--) {
    const f = layout.furniture[i];
    if (f.t === 'rug') continue;
    const { w, d } = furnBox(f);
    if (Math.abs(x - f.x) <= w / 2 && Math.abs(z - f.z) <= d / 2) return { kind: 'furniture', i };
  }
  const tol = 10 / view.scale;
  for (const kind of ['door', 'window']) {
    const list = kind === 'door' ? layout.doors : layout.windows;
    const i = list.findIndex((o) => (o.axis === 'x' ? Math.abs(z - o.at) < tol && x >= o.from && x <= o.to : Math.abs(x - o.at) < tol && z >= o.from && z <= o.to));
    if (i >= 0) return { kind, i };
  }
  for (let i = layout.furniture.length - 1; i >= 0; i--) {
    const f = layout.furniture[i];
    const { w, d } = furnBox(f);
    if (f.t === 'rug' && Math.abs(x - f.x) <= w / 2 && Math.abs(z - f.z) <= d / 2) return { kind: 'furniture', i };
  }
  for (let i = layout.rooms.length - 1; i >= 0; i--) {
    const r = layout.rooms[i];
    if (x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) return { kind: 'room', i };
  }
  return null;
}

function nearestEdge(x, z) {
  let best = null;
  for (const r of layout.rooms) {
    const edges = [
      { axis: 'x', at: r.z, lo: r.x, hi: r.x + r.w }, { axis: 'x', at: r.z + r.d, lo: r.x, hi: r.x + r.w },
      { axis: 'z', at: r.x, lo: r.z, hi: r.z + r.d }, { axis: 'z', at: r.x + r.w, lo: r.z, hi: r.z + r.d },
    ];
    for (const e of edges) {
      const along = e.axis === 'x' ? x : z, across = e.axis === 'x' ? z : x;
      if (along < e.lo || along > e.hi) continue;
      const dist = Math.abs(across - e.at);
      if (!best || dist < best.dist) best = { ...e, dist, along };
    }
  }
  return best && best.dist < 0.5 ? best : null;
}

function push() { undo.push(JSON.stringify({ layout, mapping })); if (undo.length > 80) undo.shift(); dirty = true; }

function newRoomId(name) {
  const base = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 18) || 'stanza';
  let id = base, n = 2;
  while (layout.rooms.some((r) => r.id === id)) id = `${base}_${n++}`;
  return id;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!layout) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { drag = { type: 'pinch', ...pinchState() }; return; }
  const x = wx(e.clientX), z = wz(e.clientY);
  if (tool === 'room') {
    drag = { type: 'draw', x0: snap(x, 0.5), z0: snap(z, 0.5), rect: { x: snap(x, 0.5), z: snap(z, 0.5), w: 0, d: 0 } };
  } else if (tool === 'door' || tool === 'window') {
    const edge = nearestEdge(x, z);
    if (!edge) { toast('Tocca vicino a un muro'); return; }
    const width = tool === 'door' ? 1 : 1.5;
    const c = Math.min(Math.max(snap(edge.along), edge.lo + width / 2), edge.hi - width / 2);
    push();
    const list = tool === 'door' ? layout.doors : layout.windows;
    list.push({ axis: edge.axis, at: edge.at, from: +(c - width / 2).toFixed(2), to: +(c + width / 2).toFixed(2) });
    sel = { kind: tool, i: list.length - 1 };
    setTool('select');
  } else if (tool === 'furniture') {
    push();
    const f = { t: furnType, x: snap(x), z: snap(z), r: 0 };
    if (furnType === 'rug') Object.assign(f, { w: 2, d: 1.4, color: '#c9b6e4' });
    layout.furniture.push(f);
    setTool('select');
    sel = { kind: 'furniture', i: layout.furniture.length - 1 };
  } else {
    const h = hit(e.clientX, e.clientY);
    if (h?.kind === 'corner') {
      push();
      drag = { type: 'resize', i: h.i, k: h.k, orig: { ...layout.rooms[h.i] } };
    } else if (h) {
      sel = h;
      push();
      const item = h.kind === 'room' ? layout.rooms[h.i] : h.kind === 'furniture' ? layout.furniture[h.i] : (h.kind === 'door' ? layout.doors : layout.windows)[h.i];
      drag = { type: 'move', x0: x, z0: z, orig: { ...item }, moved: false };
    } else {
      sel = null;
      drag = { type: 'pan', px: e.clientX, py: e.clientY, ox: view.ox, oy: view.oy };
      canvas.classList.add('grab');
    }
  }
  renderPanel();
  render();
});

const pointers = new Map();
function pinchState() {
  const [a, b] = [...pointers.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, scale: view.scale, ox: view.ox, oy: view.oy };
}

canvas.addEventListener('pointermove', (e) => {
  if (!layout) return;
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!drag) { hover(e); return; }
  const x = wx(e.clientX), z = wz(e.clientY);
  if (drag.type === 'pinch' && pointers.size === 2) {
    const now = pinchState();
    zoomAt(drag.cx, drag.cy, drag.scale * (now.dist / drag.dist), drag);
    view.ox += now.cx - drag.cx; view.oy += now.cy - drag.cy;
  } else if (drag.type === 'pan') {
    view.ox = drag.ox + e.clientX - drag.px; view.oy = drag.oy + e.clientY - drag.py;
  } else if (drag.type === 'draw') {
    const x1 = snap(x, 0.5), z1 = snap(z, 0.5);
    drag.rect = { x: Math.min(drag.x0, x1), z: Math.min(drag.z0, z1), w: Math.abs(x1 - drag.x0), d: Math.abs(z1 - drag.z0) };
  } else if (drag.type === 'resize') {
    const r = layout.rooms[drag.i], o = drag.orig;
    const X = snap(x, 0.25), Z = snap(z, 0.25);
    let x0 = o.x, z0 = o.z, x1 = o.x + o.w, z1 = o.z + o.d;
    if (drag.k === 0 || drag.k === 3) x0 = Math.min(X, x1 - 1); else x1 = Math.max(X, x0 + 1);
    if (drag.k === 0 || drag.k === 1) z0 = Math.min(Z, z1 - 1); else z1 = Math.max(Z, z0 + 1);
    Object.assign(r, { x: x0, z: z0, w: x1 - x0, d: z1 - z0 });
  } else if (drag.type === 'move') {
    const dx = x - drag.x0, dz = z - drag.z0;
    if (Math.hypot(dx, dz) * view.scale > 3) drag.moved = true;
    const o = drag.orig;
    if (sel.kind === 'room') {
      const r = layout.rooms[sel.i];
      const nx = snap(o.x + dx, 0.25), nz = snap(o.z + dz, 0.25);
      // sposta anche mobili, porte e finestre della stanza
      const ddx = nx - r.x, ddz = nz - r.z;
      if (ddx || ddz) moveRoomContents(r, ddx, ddz);
      r.x = nx; r.z = nz;
    } else if (sel.kind === 'furniture') {
      Object.assign(layout.furniture[sel.i], { x: snap(o.x + dx), z: snap(o.z + dz) });
    } else {
      const list = sel.kind === 'door' ? layout.doors : layout.windows;
      const item = list[sel.i];
      const shift = snap(item.axis === 'x' ? dx : dz);
      item.from = +(o.from + shift).toFixed(2); item.to = +(o.to + shift).toFixed(2);
    }
  }
  render();
});

function moveRoomContents(r, dx, dz) {
  const inside = (x, z) => x >= r.x - 1e-6 && x <= r.x + r.w + 1e-6 && z >= r.z - 1e-6 && z <= r.z + r.d + 1e-6;
  for (const f of layout.furniture) if (inside(f.x, f.z)) { f.x += dx; f.z += dz; }
  for (const o of [...layout.doors, ...layout.windows]) {
    const mid = (o.from + o.to) / 2;
    const own = o.axis === 'x' ? (Math.abs(o.at - r.z) < 1e-6 || Math.abs(o.at - r.z - r.d) < 1e-6) && inside(mid, r.z)
      : (Math.abs(o.at - r.x) < 1e-6 || Math.abs(o.at - r.x - r.w) < 1e-6) && inside(r.x, mid);
    // solo porte/finestre sui muri esterni di questa stanza (non condivise con altre)
    const shared = layout.rooms.some((q) => q !== r && (o.axis === 'x' ? (Math.abs(o.at - q.z) < 1e-6 || Math.abs(o.at - q.z - q.d) < 1e-6) && mid > q.x && mid < q.x + q.w
      : (Math.abs(o.at - q.x) < 1e-6 || Math.abs(o.at - q.x - q.w) < 1e-6) && mid > q.z && mid < q.z + q.d));
    if (own && !shared) {
      if (o.axis === 'x') { o.at += dz; o.from += dx; o.to += dx; } else { o.at += dx; o.from += dz; o.to += dz; }
    }
  }
}

canvas.addEventListener('pointerup', (e) => {
  pointers.delete(e.pointerId);
  canvas.classList.remove('grab');
  if (drag?.type === 'draw') {
    const a = drag.rect;
    if (a.w >= 1 && a.d >= 1) {
      push();
      const name = `Stanza ${layout.rooms.length + 1}`;
      layout.rooms.push({ id: newRoomId(name), name, ...a, floor: 'wood', accent: ACCENTS[layout.rooms.length % ACCENTS.length] });
      sel = { kind: 'room', i: layout.rooms.length - 1 };
      setTool('select');
    } else toast('Trascina per disegnare una stanza di almeno 1 × 1 m');
  } else if (drag?.type === 'move' && !drag.moved) {
    undo.pop(); // era solo un clic: niente da annullare
  }
  drag = null;
  renderPanel();
  render();
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomAt(e.clientX, e.clientY, view.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
  render();
}, { passive: false });

function zoomAt(px, py, scale, base = view) {
  const s = Math.max(10, Math.min(160, scale));
  const x = (px - base.ox) / base.scale, z = (py - base.oy) / base.scale;
  view.scale = s; view.ox = px - x * s; view.oy = py - z * s;
}

function hover(e) {
  if (tool !== 'select') return;
  const h = hit(e.clientX, e.clientY);
  canvas.style.cursor = h ? (h.kind === 'corner' ? 'nwse-resize' : 'move') : 'default';
}

addEventListener('keydown', (e) => {
  if (e.target.matches('input, select')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { removeSel(); return; }
  if (e.key.toLowerCase() === 'r' && sel?.kind === 'furniture') { rotateSel(); return; }
  if (e.key === 'Escape') { sel = null; setTool('select'); renderPanel(); render(); return; }
  const map = { v: 'select', s: 'room', p: 'door', f: 'window', m: 'furniture' };
  if (map[e.key.toLowerCase()]) setTool(map[e.key.toLowerCase()]);
});
addEventListener('resize', render);

function doUndo() {
  const prev = undo.pop();
  if (!prev) return;
  ({ layout, mapping } = JSON.parse(prev));
  sel = null;
  renderPanel(); render();
}

function removeSel() {
  if (!sel) return;
  push();
  if (sel.kind === 'room') {
    if (layout.rooms.length === 1) { toast('Serve almeno una stanza'); undo.pop(); return; }
    const r = layout.rooms.splice(sel.i, 1)[0];
    for (const [k, v] of Object.entries(mapping)) if (v === r.id) delete mapping[k];
  } else if (sel.kind === 'furniture') layout.furniture.splice(sel.i, 1);
  else (sel.kind === 'door' ? layout.doors : layout.windows).splice(sel.i, 1);
  sel = null;
  renderPanel(); render();
}

function rotateSel() {
  push();
  const f = layout.furniture[sel.i];
  f.r = ((f.r || 0) + 1) % 4;
  renderPanel(); render();
}

// ---------------- strumenti e pannello ----------------
function setTool(t) {
  tool = t;
  if (t !== 'select') sel = null;
  document.querySelectorAll('#ed-tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  canvas.classList.toggle('select', t === 'select');
  const hints = {
    select: 'Clicca per selezionare · trascina per spostare · pallini verdi per ridimensionare · trascina il vuoto per muovere la vista',
    room: 'Trascina sulla griglia per disegnare una stanza (ogni quadrato = 1 m)',
    door: 'Clicca su un muro per aggiungere una porta',
    window: 'Clicca su un muro esterno per aggiungere una finestra',
    furniture: 'Scegli un mobile nel pannello e clicca dove metterlo',
  };
  $('#ed-hint').textContent = hints[t];
  renderPanel();
}
document.querySelectorAll('#ed-tools button').forEach((b) => b.addEventListener('click', () => { setTool(b.dataset.tool); render(); }));

function renderPanel() {
  if (!layout) return;
  panel.classList.remove('empty');
  if (tool === 'furniture' && !sel) {
    panel.innerHTML = `<h3>Mobili</h3><p class="sub">Scegli e poi clicca nella pianta.</p><div class="palette">${
      Object.entries(FURNITURE_TYPES).map(([k, v]) => `<button data-t="${k}" class="${k === furnType ? 'on' : ''}">${v}</button>`).join('')}</div>
      <p class="muted small">Il divano e la poltrona sono i posti dove gli omini si siedono quando l'allenamento riconosce "Sul divano".</p>`;
    panel.querySelectorAll('.palette button').forEach((b) => b.onclick = () => { furnType = b.dataset.t; renderPanel(); });
    return;
  }
  if (!sel) {
    panel.classList.add('empty');
    panel.innerHTML = `<h3>La tua casa</h3><p class="sub">${layout.rooms.length} stanze · ${layout.furniture.length} mobili</p>
      <ul><li><b>Stanza</b>: trascina per disegnare un rettangolo. Le stanze vicine condividono il muro.</li>
      <li><b>Porta / Finestra</b>: clicca su un muro.</li>
      <li><b>Mobili</b>: scegli e clicca. <span class="kbd">R</span> ruota, <span class="kbd">Canc</span> elimina.</li>
      <li>Clicca una stanza per cambiarle nome, pavimento, colore e sensore ESP32.</li>
      <li>Rotella o pizzico per lo zoom, trascina il vuoto per spostarti.</li></ul>`;
    return;
  }
  if (sel.kind === 'room') {
    const r = layout.rooms[sel.i];
    const node = Object.entries(mapping).find(([, v]) => v === r.id)?.[0] || '';
    panel.innerHTML = `<h3>Stanza</h3>
      <label class="field">Nome<input id="p-name" type="text" maxlength="30" value="${r.name.replace(/"/g, '&quot;')}"></label>
      <div class="grid2"><label class="field">Larghezza (m)<input id="p-w" type="number" step="0.25" min="1" value="${r.w}"></label>
      <label class="field">Profondità (m)<input id="p-d" type="number" step="0.25" min="1" value="${r.d}"></label></div>
      <label class="field">Pavimento<select id="p-floor">${Object.entries(FLOORS).map(([k, v]) => `<option value="${k}" ${k === r.floor ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="field">Colore della luce<div class="swatches">${ACCENTS.map((c) => `<button data-c="${c}" style="background:${c}" class="${c === r.accent ? 'on' : ''}"></button>`).join('')}</div></div>
      <label class="field">Sensore in questa stanza<select id="p-node"><option value="">— nessuno —</option>${
        nodes.map((n) => `<option value="${n}" ${String(n) === node ? 'selected' : ''}>ESP32 #${n}${mapping[n] && mapping[n] !== r.id ? ` (ora in ${layout.rooms.find((q) => q.id === mapping[n])?.name || mapping[n]})` : ''}</option>`).join('')}</select></label>
      ${live ? '' : '<p class="muted small">In demo i sensori non si possono collegare.</p>'}
      <div class="row"><button id="p-del" class="btn danger small">Elimina stanza</button></div>`;
    $('#p-name').oninput = (e) => { r.name = e.target.value || r.name; dirty = true; render(); };
    $('#p-name').onfocus = () => push();
    $('#p-w').onchange = (e) => { push(); r.w = Math.max(1, snap(+e.target.value)); render(); };
    $('#p-d').onchange = (e) => { push(); r.d = Math.max(1, snap(+e.target.value)); render(); };
    $('#p-floor').onchange = (e) => { push(); r.floor = e.target.value; render(); };
    panel.querySelectorAll('.swatches button').forEach((b) => b.onclick = () => { push(); r.accent = b.dataset.c; renderPanel(); render(); });
    $('#p-node').disabled = !live || !nodes.length;
    $('#p-node').onchange = (e) => {
      push();
      for (const [k, v] of Object.entries(mapping)) if (v === r.id) delete mapping[k];
      if (e.target.value) mapping[e.target.value] = r.id;
      renderPanel(); render();
    };
    $('#p-del').onclick = removeSel;
  } else if (sel.kind === 'furniture') {
    const f = layout.furniture[sel.i];
    panel.innerHTML = `<h3>${FURNITURE_TYPES[f.t] || f.t}</h3>
      ${f.t === 'rug' || f.t === 'counter' ? `<div class="grid2"><label class="field">Lunghezza (m)<input id="p-w" type="number" step="0.25" min="0.5" value="${f.w || FURNITURE_SIZE[f.t][0]}"></label>
      ${f.t === 'rug' ? `<label class="field">Profondità (m)<input id="p-d" type="number" step="0.25" min="0.5" value="${f.d || FURNITURE_SIZE[f.t][1]}"></label>` : ''}</div>` : ''}
      <div class="row"><button id="p-rot" class="btn ghost small">↻ Ruota (R)</button><button id="p-del" class="btn danger small">Elimina</button></div>`;
    $('#p-rot').onclick = rotateSel;
    $('#p-del').onclick = removeSel;
    if ($('#p-w')) $('#p-w').onchange = (e) => { push(); f.w = Math.max(0.5, snap(+e.target.value)); render(); };
    if ($('#p-d')) $('#p-d').onchange = (e) => { push(); f.d = Math.max(0.5, snap(+e.target.value)); render(); };
  } else {
    const list = sel.kind === 'door' ? layout.doors : layout.windows;
    const o = list[sel.i];
    panel.innerHTML = `<h3>${sel.kind === 'door' ? 'Porta' : 'Finestra'}</h3>
      <label class="field">Larghezza (m)<input id="p-w" type="number" step="0.25" min="0.5" max="6" value="${(o.to - o.from).toFixed(2)}"></label>
      <p class="muted small">Trascinala per spostarla lungo il muro.</p>
      <div class="row"><button id="p-del" class="btn danger small">Elimina</button></div>`;
    $('#p-w').onchange = (e) => {
      push();
      const mid = (o.from + o.to) / 2, w = Math.max(0.5, Math.min(6, snap(+e.target.value)));
      o.from = +(mid - w / 2).toFixed(2); o.to = +(mid + w / 2).toFixed(2); render();
    };
    $('#p-del').onclick = removeSel;
  }
}

// ---------------- salva / esci ----------------
$('#ed-undo').onclick = doUndo;
$('#ed-save').onclick = async () => {
  const btn = $('#ed-save');
  btn.disabled = true; btn.textContent = 'Salvo…';
  try {
    await saveLayout(layout, live);
    if (live) {
      const r = await fetch('api/mapping', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapping }) });
      if (!r.ok) throw new Error('sensori non salvati');
    }
    dirty = false;
    location.href = './' + (live ? '' : '?demo=1');
  } catch (err) {
    toast(`Errore: ${err.message}`);
    btn.disabled = false; btn.textContent = 'Salva';
  }
};
$('#ed-reset').onclick = async () => {
  if (!confirm('Tornare alla casa di esempio? La tua pianta verrà sostituita.')) return;
  push();
  layout = clone(DEFAULT_LAYOUT);
  sel = null; fit(); renderPanel(); render();
  toast('Casa di esempio caricata: premi Salva per confermare');
};
$('#ed-exit').onclick = (e) => { if (dirty && !confirm('Uscire senza salvare le modifiche?')) e.preventDefault(); };

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  const box = $('#toasts'); box.appendChild(t);
  while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => t.remove(), 4000);
}

// ---------------- avvio ----------------
const loaded = await loadLayout();
layout = clone(loaded.layout);
live = loaded.live;
if (live) {
  try {
    mapping = (await fetch('api/mapping').then((r) => r.json())).mapping || {};
    nodes = ((await fetch('api/state').then((r) => r.json())).nodes || []).map((n) => n.node_id);
  } catch { /* ok */ }
}
nodes = [...new Set([...nodes, ...Object.keys(mapping).map(Number)])].sort((a, b) => a - b);
if (!live) $('#ed-exit').href = './?demo=1';
fit();
setTool('select');
render();
