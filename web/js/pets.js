// Il gatto: compare nella stanza in cui il modello allenato riconosce "gatto".
import * as THREE from 'three';
import { ROOMS } from './house.js';

function makeCat(color = '#e8913a') {
  const m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const fur = m(color), light = m('#f6e3c8'), dark = m('#3a2a1e');
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), fur);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.22;
  g.add(body);
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 6, 10), light);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, 0.18, 0.02);
  g.add(belly);
  const head = new THREE.Group();
  head.position.set(0, 0.33, 0.25);
  g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), fur));
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), light);
  snout.position.set(0, -0.03, 0.08);
  head.add(snout);
  for (const x of [-0.06, 0.06]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), fur);
    ear.position.set(x, 0.1, -0.01);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), dark);
    eye.position.set(x * 0.7, 0.02, 0.095);
    head.add(eye);
  }
  const legs = [];
  for (const [x, z] of [[-0.06, 0.15], [0.06, 0.15], [-0.06, -0.15], [0.06, -0.15]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.17, 6), fur);
    leg.geometry.translate(0, -0.085, 0);
    leg.position.set(x, 0.17, z);
    g.add(leg);
    legs.push(leg);
  }
  // coda fatta di segmenti che ondeggiano
  const tail = [];
  let parent = g;
  let pos = new THREE.Vector3(0, 0.26, -0.24);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    seg.position.copy(pos);
    const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.08, 6), i === 5 ? dark : fur);
    piece.position.y = 0.04;
    seg.add(piece);
    parent.add(seg);
    tail.push(seg);
    parent = seg;
    pos = new THREE.Vector3(0, 0.075, 0);
  }
  tail[0].rotation.x = -0.9;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // alone per farlo notare
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 32),
    new THREE.MeshBasicMaterial({ color: '#ffb547', transparent: true, opacity: 0.7, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);
  g.scale.setScalar(1.5); // un po' più grande del vero, per vederlo bene dall'alto
  return { group: g, head, legs, tail, ring, materials: [fur, light, dark] };
}

export class Pets {
  constructor(scene, blockers) {
    this.scene = scene;
    this.blockers = blockers;
    this.rooms = new Map(ROOMS.map((r) => [r.id, r]));
    this.cats = new Map(); // roomId -> cat
    this.leaving = [];
  }

  setPet(roomId, label) {
    const has = this.cats.get(roomId);
    if (label && !has) {
      const c = makeCat();
      const p = this._point(roomId);
      c.group.position.set(p.x, 0, p.z);
      c.roomId = roomId;
      c.target = this._point(roomId);
      c.wait = 0;
      c.fade = 0;
      c.phase = 0;
      c.sitting = 0;
      this._opacity(c, 0);
      this.scene.add(c.group);
      this.cats.set(roomId, c);
    } else if (!label && has) {
      this.cats.delete(roomId);
      this.leaving.push(has);
    }
  }

  _opacity(c, a) {
    c.group.traverse((o) => { if (o.isMesh) { o.material.transparent = a < 1; o.material.opacity = o === c.ring ? 0.7 * a : a; } });
  }

  _free(x, z, pad) {
    return !this.blockers.some((b) => x > b.x - pad && x < b.x + b.w + pad && z > b.z - pad && z < b.z + b.d + pad);
  }

  _point(roomId, from) {
    const r = this.rooms.get(roomId);
    let fallback = null;
    for (let i = 0; i < 40; i++) {
      const p = { x: r.x + 0.4 + Math.random() * (r.w - 0.8), z: r.z + 0.4 + Math.random() * (r.d - 0.8) };
      if (!this._free(p.x, p.z, 0.45)) continue;
      fallback ||= p;
      if (!from) return p;
      const n = Math.ceil(Math.hypot(p.x - from.x, p.z - from.z) / 0.15);
      let ok = true;
      for (let k = 1; k <= n && ok; k++) ok = this._free(from.x + (p.x - from.x) * k / n, from.z + (p.z - from.z) * k / n, 0.2);
      if (ok) return p;
    }
    return fallback || { x: r.x + r.w / 2, z: r.z + r.d / 2 };
  }

  update(dt, t) {
    for (const c of this.cats.values()) this._step(c, dt, t, false);
    this.leaving = this.leaving.filter((c) => {
      this._step(c, dt, t, true);
      if (c.fade > 0) return true;
      this.scene.remove(c.group);
      return false;
    });
  }

  _step(c, dt, t, leaving) {
    c.fade = leaving ? Math.max(0, c.fade - dt * 1.5) : Math.min(1, c.fade + dt * 1.5);
    this._opacity(c, c.fade);
    const pos = c.group.position;
    const dx = c.target.x - pos.x, dz = c.target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    let walking = false;
    if (c.wait > 0) {
      c.wait -= dt;
    } else if (dist > 0.04) {
      const step = Math.min(dist, 0.7 * dt);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      let d = Math.atan2(dx, dz) - c.group.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      c.group.rotation.y += d * Math.min(1, dt * 8);
      walking = true;
    } else {
      c.wait = 1.5 + Math.random() * 5;
      c.target = this._point(c.roomId, pos);
    }
    c.sitting += ((walking ? 0 : 1) - c.sitting) * Math.min(1, dt * 3);
    c.phase += dt * (walking ? 14 : 1);
    c.legs.forEach((l, i) => { l.rotation.x = walking ? Math.sin(c.phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 : 0; });
    // da seduto abbassa il posteriore
    c.group.children[0].rotation.x = Math.PI / 2 - c.sitting * 0.5;
    c.tail.forEach((s, i) => { if (i > 0) s.rotation.z = Math.sin(t * 2 + i * 0.6) * 0.25; });
    c.head.rotation.y = Math.sin(t * 0.7) * 0.4 * c.sitting;
    c.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.1);
  }
}
