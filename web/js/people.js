// Gli "omini": personaggi low-poly che camminano dentro la stanza in cui
// il sensore rileva presenza. Non rappresentano la posizione esatta: il
// sensore dice "c'è qualcuno qui", noi lo animiamo in modo credibile.
import * as THREE from 'three';
import { ROOMS, DOORS, SPOTS } from './house.js';
import { ringTexture } from './textures.js';

const SHIRTS = ['#e4572e', '#29335c', '#f3a712', '#669bbc', '#a8c686', '#c77dff', '#ef476f', '#06d6a0'];
const PANTS = ['#2b2d42', '#3d405b', '#5c4d3c', '#1d3557'];
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const HAIR = ['#2c1b10', '#5a3825', '#d6b370', '#111111', '#8d4a2b'];

const ringTex = ringTexture();
let uid = 0;

function pick(arr, n) { return arr[n % arr.length]; }

function makeCharacter(seed) {
  const m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  const g = new THREE.Group();
  const skin = m(pick(SKIN, seed * 3 + 1));
  const shirt = m(pick(SHIRTS, seed));
  const pants = m(pick(PANTS, seed * 5 + 2));

  const hips = new THREE.Group();
  hips.position.y = 0.78;
  g.add(hips);

  const legGeo = new THREE.CapsuleGeometry(0.075, 0.55, 4, 8);
  legGeo.translate(0, -0.35, 0);
  const legL = new THREE.Mesh(legGeo, pants); legL.position.x = -0.1;
  const legR = new THREE.Mesh(legGeo, pants); legR.position.x = 0.1;
  hips.add(legL, legR);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.38, 6, 12), shirt);
  torso.position.y = 0.3;
  torso.scale.z = 0.75;
  hips.add(torso);

  const armGeo = new THREE.CapsuleGeometry(0.06, 0.45, 4, 8);
  armGeo.translate(0, -0.25, 0);
  const armL = new THREE.Mesh(armGeo, shirt); armL.position.set(-0.26, 0.55, 0);
  const armR = new THREE.Mesh(armGeo, shirt); armR.position.set(0.26, 0.55, 0);
  hips.add(armL, armR);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), skin);
  head.position.y = 0.88;
  hips.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m(pick(HAIR, seed * 7 + 3)));
  hair.position.y = 0.9;
  hair.rotation.x = -0.25;
  hips.add(hair);
  const eyeMat = m('#1a1a1a');
  for (const x of [-0.06, 0.06]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    e.position.set(x, 0.9, 0.15);
    hips.add(e);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  // anello luminoso a terra
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshBasicMaterial({ map: ringTex, color: '#3cff9e', transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  g.add(ring);

  g.scale.setScalar(0.95);
  return { group: g, hips, legL, legR, armL, armR, ring, materials: [skin, shirt, pants] };
}

export class People {
  constructor(scene, blockers) {
    this.scene = scene;
    this.blockers = blockers;
    this.byRoom = new Map(); // roomId -> [person]
    this.leaving = [];
    this.rooms = new Map(ROOMS.map((r) => [r.id, r]));
  }

  setRoom(roomId, count, motion, instant = false, activity = null) {
    const list = this.byRoom.get(roomId) || [];
    this.byRoom.set(roomId, list);
    while (list.length < count) list.push(this._spawn(roomId, instant));
    while (list.length > count) {
      const p = list.pop();
      this._standUp(p);
      p.state = 'leaving';
      p.target = this._doorPoint(roomId);
      this.leaving.push(p);
    }
    // posti speciali (divano, letto, tavolo...) riconosciuti dal modello allenato
    const spots = (activity && SPOTS[roomId] && SPOTS[roomId][activity]) || null;
    list.forEach((p, i) => {
      p.motion = motion;
      const spot = spots ? spots[i % spots.length] : null;
      if (spot !== p.spot) {
        this._standUp(p);
        p.spot = spot;
        if (spot) {
          p.state = 'toSpot';
          p.wait = 0;
          p.target = this._approach(spot);
          if (instant) this._sitNow(p);
        }
      }
    });
  }

  _approach(spot) {
    // punto davanti al posto, da cui "sedersi"
    const d = spot.pose === 'lie' ? 0.9 : 0.55;
    return { x: spot.x + Math.sin(spot.rot) * d, z: spot.z + Math.cos(spot.rot) * d };
  }

  _sitNow(p) {
    p.group.position.set(p.spot.x, 0, p.spot.z);
    p.group.rotation.y = p.spot.rot;
    p.state = 'posed';
    p.pose = 1;
  }

  _standUp(p) {
    if (p.state === 'posed' || p.state === 'toSpot') {
      if (p.state === 'posed') {
        const a = this._approach(p.spot);
        p.group.position.set(a.x, 0, a.z);
      }
      p.state = 'idle';
      p.wait = 0.3;
      p.target = this._randomPoint(p.roomId, p.group.position);
    }
    p.spot = null;
  }

  _spawn(roomId, instant) {
    const seed = uid++;
    const c = makeCharacter(seed);
    const p = { ...c, id: seed, roomId, motion: 'still', state: 'enter', fade: 0, phase: Math.random() * 10, wait: 0, speed: 0.9 + Math.random() * 0.3, spot: null, pose: 0 };
    const start = instant ? this._randomPoint(roomId) : this._doorPoint(roomId);
    p.group.position.set(start.x, 0, start.z);
    p.target = this._randomPoint(roomId);
    this._setOpacity(p, 0);
    this.scene.add(p.group);
    return p;
  }

  _setOpacity(p, a) {
    p.group.traverse((o) => {
      if (o.isMesh && o !== p.ring) { o.material.transparent = a < 1; o.material.opacity = a; }
    });
    p.ring.material.opacity = 0.8 * a;
  }

  _doorPoint(roomId) {
    const r = this.rooms.get(roomId);
    const doors = DOORS.filter((d) => d.axis === 'x'
      ? (Math.abs(d.at - r.z) < 1e-3 || Math.abs(d.at - (r.z + r.d)) < 1e-3) && d.from >= r.x - 1e-3 && d.to <= r.x + r.w + 1e-3
      : (Math.abs(d.at - r.x) < 1e-3 || Math.abs(d.at - (r.x + r.w)) < 1e-3) && d.from >= r.z - 1e-3 && d.to <= r.z + r.d + 1e-3);
    const d = doors[Math.floor(Math.random() * doors.length)];
    if (!d) return this._randomPoint(roomId);
    const mid = (d.from + d.to) / 2;
    const inward = (at, lo, hi) => (Math.abs(at - lo) < 1e-3 ? 0.35 : -0.35);
    return d.axis === 'x'
      ? { x: mid, z: d.at + inward(d.at, r.z, r.z + r.d) }
      : { x: d.at + inward(d.at, r.x, r.x + r.w), z: mid };
  }

  _blocked(x, z, pad = 0.25) {
    return this.blockers.some((b) => x > b.x - pad && x < b.x + b.w + pad && z > b.z - pad && z < b.z + b.d + pad);
  }

  _clearPath(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this._blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.15)) return false;
    }
    return true;
  }

  _randomPoint(roomId, from) {
    const r = this.rooms.get(roomId);
    const m = 0.45;
    let best = { x: r.x + r.w / 2, z: r.z + r.d / 2 };
    for (let i = 0; i < 40; i++) {
      const p = { x: r.x + m + Math.random() * (r.w - 2 * m), z: r.z + m + Math.random() * (r.d - 2 * m) };
      if (this._blocked(p.x, p.z)) continue;
      best = p;
      if (!from || this._clearPath(from, p)) return p;
    }
    return best;
  }

  update(dt, t) {
    const all = [...[...this.byRoom.values()].flat(), ...this.leaving];
    for (const p of all) {
      const pos = p.group.position;
      if (p.state === 'leaving') p.fade = Math.max(0, p.fade - dt * 1.2);
      else p.fade = Math.min(1, p.fade + dt * 1.5);
      this._setOpacity(p, p.fade);

      const dx = p.target.x - pos.x, dz = p.target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      let walking = false;
      const posing = p.state === 'posed';
      p.pose += ((posing ? 1 : 0) - p.pose) * Math.min(1, dt * 4);
      if (posing) {
        // si siede / si sdraia scivolando nel posto
        pos.x += (p.spot.x - pos.x) * Math.min(1, dt * 4);
        pos.z += (p.spot.z - pos.z) * Math.min(1, dt * 4);
        let d = p.spot.rot - p.group.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        p.group.rotation.y += d * Math.min(1, dt * 6);
      } else if (p.state === 'toSpot' && dist <= 0.05) {
        p.state = 'posed';
      } else if (p.wait > 0) {
        p.wait -= dt;
      } else if (dist > 0.05) {
        const sp = (p.motion === 'moving' || p.state !== 'idle' ? 1 : 0.6) * p.speed;
        const step = Math.min(dist, sp * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        const ang = Math.atan2(dx, dz);
        let diff = ang - p.group.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        p.group.rotation.y += diff * Math.min(1, dt * 8);
        walking = true;
      } else if (p.state !== 'leaving' && p.state !== 'toSpot') {
        p.state = 'idle';
        // fermo: resta in posizione più a lungo; in movimento: cambia meta spesso
        p.wait = p.motion === 'moving' ? 0.5 + Math.random() * 1.5 : 4 + Math.random() * 8;
        p.target = this._randomPoint(p.roomId, pos);
      }

      p.phase += dt * (walking ? 9 : 2);
      const swing = walking ? Math.sin(p.phase) * 0.6 : 0;
      const k = p.pose;
      const lie = p.spot && p.spot.pose === 'lie';
      const sitK = lie ? 0 : k, lieK = lie ? k : 0;
      p.legL.rotation.x = swing * (1 - k) - 1.45 * sitK;
      p.legR.rotation.x = -swing * (1 - k) - 1.45 * sitK;
      p.armL.rotation.x = -swing * 0.8 * (1 - k) - 0.5 * sitK;
      p.armR.rotation.x = swing * 0.8 * (1 - k) - 0.5 * sitK;
      p.hips.rotation.x = -Math.PI / 2 * lieK;
      const seatY = p.spot ? p.spot.y : 0.78;
      const breathe = Math.sin(p.phase) * 0.008;
      p.hips.position.y = (0.78 + (walking ? Math.abs(Math.cos(p.phase)) * 0.04 : breathe)) * (1 - k) + (seatY + breathe * 0.5) * k;
      p.ring.visible = k < 0.5;
      p.ring.scale.setScalar(1 + Math.sin(t * 3 + p.id) * 0.08);
      p.ring.rotation.z = t * 0.5;
    }
    // rimuove chi è uscito
    this.leaving = this.leaving.filter((p) => {
      if (p.fade > 0) return true;
      this.scene.remove(p.group);
      p.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o !== p.ring) o.material.dispose(); } });
      return false;
    });
  }

  positions() {
    // per le etichette: posizione di ogni persona visibile
    return [...this.byRoom.values()].flat().map((p) => ({ id: p.id, roomId: p.roomId, x: p.group.position.x, z: p.group.position.z }));
  }
}
