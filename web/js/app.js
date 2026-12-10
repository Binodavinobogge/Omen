import { HouseScene } from './scene.js';
import { People } from './people.js';
import { Pets } from './pets.js';
import { TrainingUI } from './training-ui.js';
import { LiveSource, DemoSource } from './data.js';
import { ROOMS, LABEL_TEXT, setLayout } from './house.js';
import { loadLayout } from './layout-store.js';

const $ = (s) => document.querySelector(s);
const roomById = new Proxy({}, { get: (_, id) => ROOMS.find((r) => r.id === id) });
const ICON_PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4" fill="currentColor"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" fill="currentColor"/></svg>';

// prima di costruire la scena carichiamo la pianta (dal server o dal browser)
setLayout((await loadLayout()).layout);
const view = new HouseScene($('#scene'));
const people = new People(view.scene, view.blockers);
const pets = new Pets(view.scene, view.blockers);
const training = new TrainingUI({ isDemo: () => source?.kind === 'demo', toast: (m) => toast(m) });
const say = (label) => LABEL_TEXT[label] || label;

let source = null;
let state = { rooms: {}, nodes: [], mapping: {}, connected: false };
let events = [];
let selected = null;
let firstState = true;

// ---------------- avvio ----------------
async function boot() {
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) return useDemo('Modalità demo: dati simulati.');
  try {
    source = new LiveSource();
    wire(source);
    await source.start();
    $('#mode-link').href = '?demo=1';
    $('#mode-link').textContent = 'Apri modalità demo';
  } catch {
    useDemo('Backend non raggiungibile: sto mostrando una simulazione.');
  }
}

function useDemo(msg) {
  source = new DemoSource();
  wire(source);
  source.start();
  banner(msg);
  $('#mode-link').href = location.pathname;
  $('#btn-edit').href = 'editor.html?demo=1';
  $('#mode-link').textContent = 'Torna ai dati reali';
}

function wire(src) {
  src.on('state', onState);
  src.on('history', (list) => { events = list.slice(-200); renderTimeline(); renderStatus(); });
  src.on('event', onEvent);
  src.on('link', (ok) => { state.link = ok; renderStatus(); });
  src.on('layout', () => location.reload()); // la pianta è stata modificata dall'editor
}

// ---------------- stato ----------------
function onState(s) {
  state = { ...state, ...s, link: true };
  for (const def of ROOMS) {
    const r = state.rooms[def.id];
    const n = r && r.online ? r.people : 0;
    people.setRoom(def.id, n, r ? r.motion : 'absent', firstState, r && r.online ? r.activity : null);
    pets.setPet(def.id, r && r.online ? r.pet : null);
    view.setRoomState(def.id, r ? { ...r, people: r.people + (r.pet ? 1 : 0) } : { people: 0, online: false });
  }
  firstState = false;
  renderStatus();
  renderRooms();
  training.onState(state);
}

function onEvent(e) {
  events.push(e);
  events = events.slice(-200);
  renderTimeline();
  renderStatus();
  view.flashRoom(e.room);
  toast(describe(e).text);
}

// ---------------- rendering UI ----------------
function totalPeople() {
  return Object.values(state.rooms).reduce((a, r) => a + (r.online ? r.people : 0), 0);
}

function renderStatus() {
  const link = $('#link');
  link.className = 'pill';
  if (source?.kind === 'demo') { link.classList.add('demo'); link.querySelector('b').textContent = 'DEMO'; }
  else if (!state.connected || state.link === false) { link.classList.add('off'); link.querySelector('b').textContent = 'OFFLINE'; }
  else {
    const n = state.nodes.filter((x) => x.status === 'active').length;
    link.querySelector('b').textContent = `LIVE · ${n} ${n === 1 ? 'sensore' : 'sensori'}`;
  }
  const t = totalPeople();
  $('#total').textContent = t === 0 ? 'casa vuota' : `${t} in casa`;
  const rooms = Object.values(state.rooms);
  $('#k-people').textContent = t;
  $('#k-rooms').textContent = `${rooms.filter((r) => r.online && (r.people > 0 || r.pet)).length}/${ROOMS.length}`;
  $('#k-nodes').textContent = `${state.nodes.filter((x) => x.status === 'active').length}/${Math.max(state.nodes.length, Object.keys(state.mapping || {}).length)}`;
  const last = events[events.length - 1];
  $('#k-last').textContent = last ? new Date(last.ts * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '–';
}

function roomStatusText(def, r) {
  if (!r) return 'nessun sensore';
  if (!r.online) return 'sensore offline';
  if (r.pet && r.people === 0) return `c'è ${say(r.pet)} ${since(r.since)}`;
  if (r.people === 0) return `vuota ${since(r.since)}`;
  const who = r.people === 1 ? '1 persona' : `${r.people} persone`;
  const what = r.activity ? say(r.activity) : (r.motion === 'moving' ? 'in movimento' : 'ferma');
  return `${who} · ${what}${r.pet ? ` · con ${say(r.pet)}` : ''} ${since(r.since)}`;
}

function renderRooms() {
  const el = $('#rooms');
  el.innerHTML = '';
  const order = [...ROOMS].sort((a, b) => (state.rooms[b.id]?.people || 0) - (state.rooms[a.id]?.people || 0));
  for (const def of order) {
    const r = state.rooms[def.id];
    const on = r && r.online && (r.people > 0 || r.pet);
    const card = document.createElement('div');
    card.className = `room${on ? ' on' : ''}${selected === def.id ? ' selected' : ''}`;
    card.style.setProperty('--c', def.accent);
    const badge = !r ? '<span class="badge">no sensore</span>' : !r.online ? '<span class="badge bad">offline</span>' : `<span class="badge">ESP32 #${r.node_id}</span>`;
    card.innerHTML = `<span class="bar"></span>
      <div><h3>${def.name}${badge}</h3><p>${roomStatusText(def, r)}</p></div>
      <span class="n">${ICON_PERSON}${r && r.online ? r.people : '–'}</span>`;
    card.onclick = () => select(def.id);
    el.appendChild(card);
  }
}

function describe(e) {
  const name = roomById[e.room]?.name || e.room;
  switch (e.kind) {
    case 'enter': return { icon: '→', cls: 'enter', text: `Presenza in ${name}` };
    case 'leave': return { icon: '←', cls: 'leave', text: `${name} ora è vuota` };
    case 'count': return { icon: '#', cls: 'enter', text: `${name}: ${e.people} ${e.people === 1 ? 'persona' : 'persone'}` };
    case 'moving': return { icon: '≈', cls: 'enter', text: `Movimento in ${name}` };
    case 'activity': return { icon: '◆', cls: 'enter', text: `${name}: qualcuno ${say(e.label)}` };
    case 'pet': return { icon: '', cls: 'pet', text: `${say(e.label).replace(/^./, (c) => c.toUpperCase())} è in ${name}` };
    case 'sensor_offline': return { icon: '!', cls: 'alert', text: `Sensore di ${name} offline` };
    case 'sensor_online': return { icon: '✓', cls: 'enter', text: `Sensore di ${name} di nuovo attivo` };
    default: return { icon: '·', cls: '', text: `${name}: ${e.kind}` };
  }
}

function renderTimeline() {
  const el = $('#timeline');
  el.innerHTML = '';
  let lastDay = '';
  const list = selected ? events.filter((e) => e.room === selected) : events;
  for (const e of [...list].reverse()) {
    const d = new Date(e.ts * 1000);
    const day = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
    if (day !== lastDay) {
      const h = document.createElement('li');
      h.className = 'day';
      h.textContent = isToday(d) ? 'Oggi' : day;
      el.appendChild(h);
      lastDay = day;
    }
    const { icon, cls, text } = describe(e);
    const li = document.createElement('li');
    li.innerHTML = `<time>${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</time>
      <span class="ic ${cls}"></span><span class="txt">${text}<small>${ago(e.ts)}</small></span>`;
    el.appendChild(li);
  }
  if (!list.length) el.innerHTML = '<li class="day">Nessuna attività registrata</li>';
}

// ---------------- etichette 3D ----------------
const labelEls = new Map();
function renderLabels() {
  const box = $('#labels');
  for (const def of ROOMS) {
    let el = labelEls.get(def.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'label';
      el.onclick = () => select(def.id);
      box.appendChild(el);
      labelEls.set(def.id, el);
    }
    const r = state.rooms[def.id];
    const n = r && r.online ? r.people : 0;
    const pet = r && r.online && r.pet ? ` · ${r.pet}` : '';
    const html = `<span class="dot"></span>${def.name}${n ? ` <span class="count">${n}</span>` : ''}${pet}`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
    el.classList.toggle('on', n > 0 || !!pet);
    el.classList.toggle('moving', n > 0 && r.motion === 'moving');
    el.classList.toggle('offline', !!r && !r.online);
    el.classList.toggle('nosensor', !r);
    el.classList.toggle('selected', selected === def.id);
    const p = view.project(def.x + def.w / 2, 1.7, def.z + def.d / 2);
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.display = p.visible ? '' : 'none';
  }
}

// ---------------- interazione ----------------
function select(id) {
  selected = selected === id ? null : id;
  view.selectRoom(selected);
  renderRooms();
  renderTimeline();
}

let down = null;
$('#scene').addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
$('#scene').addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  const id = view.pickRoom(e.clientX, e.clientY);
  if (id) select(id); else if (selected) select(selected);
});

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
  $('#tab-rooms').hidden = t.dataset.tab !== 'rooms';
  $('#tab-activity').hidden = t.dataset.tab !== 'activity';
  $('#tab-train').hidden = t.dataset.tab !== 'train';
  if (t.dataset.tab === 'train') training.refresh();
  $('#panel').classList.remove('collapsed');
}));
$('#grip').addEventListener('click', () => $('#panel').classList.toggle('collapsed'));

// giorno/notte: automatico in base all'ora, il pulsante lo forza
let nightOverride = null;
const isNightHour = () => { const h = new Date().getHours(); return h >= 19 || h < 7; };
function applyNight() {
  const night = nightOverride ?? isNightHour();
  view.setNight(night);
  $('#btn-night').classList.toggle('on', night);
}
$('#btn-night').addEventListener('click', () => { nightOverride = !(nightOverride ?? isNightHour()); applyNight(); });
applyNight();
setInterval(applyNight, 60_000);

// impostazioni: sensore -> stanza
$('#btn-settings').addEventListener('click', () => {
  const list = $('#map-list');
  list.innerHTML = '';
  const nodes = state.nodes.length ? state.nodes : Object.keys(state.mapping).map((id) => ({ node_id: +id, status: 'unknown' }));
  if (!nodes.length) list.innerHTML = '<p class="muted">Nessun sensore trovato. Controlla che l\'ESP32 sia acceso.</p>';
  for (const n of nodes) {
    const row = document.createElement('div');
    row.className = 'map-row';
    const current = state.mapping[String(n.node_id)] || '';
    row.innerHTML = `<b>ESP32 #${n.node_id}</b><span>${n.status === 'active' ? `attivo · ${n.rssi_dbm ?? '?'} dBm` : n.status}</span>
      <select data-node="${n.node_id}"><option value="">— nessuna —</option>${ROOMS.map((r) => `<option value="${r.id}" ${r.id === current ? 'selected' : ''}>${r.name}</option>`).join('')}</select>`;
    list.appendChild(row);
  }
  $('#map-msg').textContent = source?.kind === 'demo' ? 'In demo le modifiche non vengono salvate.' : '';
  $('#settings').showModal();
});
$('#map-save').addEventListener('click', async (e) => {
  e.preventDefault();
  const mapping = {};
  document.querySelectorAll('#map-list select').forEach((s) => { if (s.value) mapping[s.dataset.node] = s.value; });
  try {
    await source.saveMapping(mapping);
    $('#settings').close();
    toast('Impostazioni salvate');
  } catch (err) {
    $('#map-msg').textContent = `Errore: ${err.message}`;
  }
});

// ---------------- utilità ----------------
function since(ts) { return ts ? `da ${dur(Date.now() / 1000 - ts)}` : ''; }
function ago(ts) { const s = Date.now() / 1000 - ts; return s < 60 ? 'adesso' : `${dur(s)} fa`; }
function dur(s) {
  if (s < 60) return 'pochi secondi';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 86400)} giorni`;
}
function isToday(d) { return d.toDateString() === new Date().toDateString(); }
function banner(msg) { const b = $('#banner'); b.textContent = msg; b.hidden = false; setTimeout(() => (b.hidden = true), 6000); }
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  const box = $('#toasts');
  box.appendChild(t);
  while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => t.remove(), 4000);
}

// ---------------- loop ----------------
function layout() {
  const panel = $('#panel').getBoundingClientRect();
  const top = $('.topbar').getBoundingClientRect().bottom;
  const phone = innerWidth <= 760;
  view.resize(phone
    ? { right: 0, bottom: innerHeight - panel.top, top }
    : { right: innerWidth - panel.left, bottom: 0, top: 0 });
}
window.addEventListener('resize', layout);
$('#panel').addEventListener('transitionend', layout);
layout();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  people.update(dt, t);
  pets.update(dt, t);
  view.update(dt, t);
  renderLabels();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => { renderRooms(); }, 30_000);

if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

window.omen = { view, people }; // utile per il debug dalla console
boot();
