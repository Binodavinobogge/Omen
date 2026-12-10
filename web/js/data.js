import { ROOMS, SPOTS } from './house.js';

// Sorgenti dati: "live" (dal backend Omen, che legge RuView) e "demo" (simulazione).
// Entrambe emettono gli stessi messaggi, così il resto dell'app non sa la differenza.

class Emitter {
  constructor() { this.handlers = {}; }
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return this; }
  emit(type, data) { (this.handlers[type] || []).forEach((fn) => fn(data)); }
}

export class LiveSource extends Emitter {
  constructor(base = '') { super(); this.base = base; this.kind = 'live'; }

  async start() {
    const r = await fetch(`${this.base}/api/state`, { cache: 'no-store' });
    if (!r.ok) throw new Error('backend non disponibile');
    const state = await r.json();
    this.emit('state', state);
    const ev = await fetch(`${this.base}/api/events?limit=100`).then((x) => x.json()).catch(() => ({ events: [] }));
    this.emit('history', ev.events);
    this._connect();
  }

  _connect() {
    this.es = new EventSource(`${this.base}/api/stream`);
    this.es.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.type === 'state') this.emit('state', msg);
      else if (msg.type === 'event') this.emit('event', msg.event);
      else if (msg.type === 'layout') this.emit('layout');
    };
    this.es.onerror = () => this.emit('link', false);
    this.es.onopen = () => this.emit('link', true);
  }

  async saveMapping(mapping) {
    const r = await fetch(`${this.base}/api/mapping`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapping }),
    });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  }
}

// ---------------- DEMO ----------------
// Una famiglia simulata di 3 persone che si sposta per casa: perfetta per il portfolio
// o per provare l'app senza sensori.
let ROOM_IDS = [];

export class DemoSource extends Emitter {
  constructor() {
    super();
    this.kind = 'demo';
    ROOM_IDS = ROOMS.map((r) => r.id);
    const pick = (i) => ROOM_IDS[i % ROOM_IDS.length];
    this.residents = [
      { name: 'A', room: pick(0), moving: false },
      { name: 'B', room: pick(1), moving: true },
      { name: 'C', room: pick(2), moving: false },
    ];
    this.cat = { room: pick(0) };
    this.rooms = {};
  }

  async start() {
    // un po' di cronologia finta, per riempire la timeline
    const now = Date.now() / 1000;
    const hist = [];
    const R = (i) => ROOM_IDS[i % ROOM_IDS.length];
    const sample = [[R(4), 'enter'], [R(4), 'leave'], [R(1), 'enter'], [R(0), 'enter'], [R(3), 'enter'], [R(3), 'leave'], [R(2), 'enter'], [R(1), 'moving']];
    sample.forEach(([room, kind], i) => hist.push({ ts: now - (sample.length - i) * 410, room, kind, people: kind === 'leave' ? 0 : 1 }));
    this.emit('history', hist);
    this._recompute(true);
    this.timer = setInterval(() => this._tick(), 2500);
  }

  _tick() {
    for (const r of this.residents) {
      if (Math.random() < 0.18) {
        const opts = [...ROOM_IDS, 'out'];
        r.room = r.room === 'out' || Math.random() < 0.9 ? opts[Math.floor(Math.random() * (opts.length - 1))] : 'out';
      }
      if (Math.random() < 0.3) r.moving = !r.moving;
    }
    if (Math.random() < 0.15) {
      const opts = [...ROOM_IDS, null];
      this.cat.room = opts[Math.floor(Math.random() * opts.length)];
    }
    this._recompute(false);
  }

  _recompute(initial) {
    const now = Date.now() / 1000;
    const next = {};
    for (const id of ROOM_IDS) {
      const here = this.residents.filter((r) => r.room === id);
      const motion = here.length === 0 ? 'absent' : (here.some((r) => r.moving) ? 'moving' : 'still');
      const seats = SPOTS[id] ? Object.keys(SPOTS[id]) : [];
      next[id] = {
        room: id, node_id: ROOM_IDS.indexOf(id) + 1, online: true,
        people: here.length, motion,
        activity: motion === 'still' && seats.length ? seats[0] : null,
        pet: this.cat.room === id ? 'gatto' : null,
        since: this.rooms[id]?.since ?? now,
      };
      const prev = this.rooms[id];
      if (prev && !initial) {
        if (prev.people === 0 && next[id].people > 0) this.emit('event', { ts: now, room: id, kind: 'enter', people: next[id].people });
        else if (prev.people > 0 && next[id].people === 0) this.emit('event', { ts: now, room: id, kind: 'leave', people: 0 });
        else if (prev.people !== next[id].people) this.emit('event', { ts: now, room: id, kind: 'count', people: next[id].people });
        if (next[id].pet && !prev.pet) this.emit('event', { ts: now, room: id, kind: 'pet', label: 'gatto', people: next[id].people });
        if (next[id].activity && next[id].activity !== prev.activity) this.emit('event', { ts: now, room: id, kind: 'activity', label: next[id].activity, people: next[id].people });
        if (prev.people !== next[id].people || prev.motion !== next[id].motion) next[id].since = now;
      }
    }
    this.rooms = next;
    this.emit('state', {
      type: 'state', connected: true, demo: true, ts: now, rooms: next,
      nodes: ROOM_IDS.map((id, i) => ({ node_id: i + 1, status: 'active', person_count: next[id].people, motion_level: next[id].motion, rssi_dbm: -40 - i * 4 })),
      mapping: Object.fromEntries(ROOM_IDS.map((id, i) => [String(i + 1), id])),
      training: { recording: null, prediction: {}, models: [] },
    });
  }

  async saveMapping(mapping) { return { mapping }; }
}
