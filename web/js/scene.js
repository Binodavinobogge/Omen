// Costruzione della scena 3D: terreno, pavimenti, muri tagliati stile "vista costruzione", arredi, luci.
import * as THREE from 'three';
import { OrbitControls } from './vendor-orbit.js';
import { ROOMS, DOORS, WINDOWS, FURNITURE, OUTDOOR, HOUSE_BOUNDS } from './house.js';
import { floorTexture, glowTexture } from './textures.js';
import { buildFurniture, buildTree, buildBush, buildPot, mat } from './furniture.js';

const WALL_H = 1.1;
const STEP = 0.25;

export class HouseScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.center = new THREE.Vector3(HOUSE_BOUNDS.x + HOUSE_BOUNDS.w / 2, 0, HOUSE_BOUNDS.z + HOUSE_BOUNDS.d / 2);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
    this.camera.position.set(this.center.x + 10, 24, this.center.z + 17);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(this.center);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = 1.15;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 70;
    this.controls.screenSpacePanning = false;
    this.controls.update();
    this.controls.addEventListener('start', () => { this._userZoomed = true; });

    this.rooms = new Map(); // id -> { def, floor, glow, light, level, targetLevel }
    this.blockers = [];
    this.floorMeshes = [];
    this.night = 0; // 0 giorno .. 1 notte (animato)
    this.nightTarget = 0;

    this._lights();
    this._ground();
    this._rooms();
    this._walls();
    this._furniture();
    this._outdoor();
    this.resize();
  }

  _lights() {
    this.hemi = new THREE.HemisphereLight('#dfefff', '#5d7a4a', 1.1);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#fff3df', 2.4);
    sun.position.set(this.center.x - 10, 20, this.center.z - 6);
    sun.target.position.copy(this.center);
    sun.castShadow = true;
    const small = Math.min(innerWidth, innerHeight) < 700;
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    const s = sun.shadow.camera;
    s.left = -16; s.right = 16; s.top = 16; s.bottom = -16; s.near = 1; s.far = 60;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    this.skyDay = new THREE.Color('#bfe3f2');
    this.skyNight = new THREE.Color('#0b1020');
    this.scene.background = this.skyDay.clone();
    this.scene.fog = new THREE.Fog(this.skyDay.clone(), 40, 90);
  }

  _ground() {
    const { w, d } = OUTDOOR.ground;
    const geo = new THREE.PlaneGeometry(w, d);
    scaleUV(geo, w, d);
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: floorTexture('grass'), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(this.center.x, -0.02, this.center.z);
    ground.receiveShadow = true;
    this.scene.add(ground);
    // bordo del "lotto"
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), mat('#5a4636'));
    edge.position.set(this.center.x, -0.33, this.center.z);
    this.scene.add(edge);
    // fondazione della casa
    const b = HOUSE_BOUNDS;
    const base = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, 0.08, b.d + 0.3), mat('#e9e4da'));
    base.position.set(b.x + b.w / 2, -0.03, b.z + b.d / 2);
    base.receiveShadow = true;
    this.scene.add(base);
  }

  _rooms() {
    const glowTex = glowTexture();
    for (const def of ROOMS) {
      const geo = new THREE.PlaneGeometry(def.w, def.d);
      scaleUV(geo, def.w, def.d);
      const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(def.floor), roughness: 0.8, emissive: new THREE.Color(def.accent), emissiveIntensity: 0 });
      const floor = new THREE.Mesh(geo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(def.x + def.w / 2, 0.005, def.z + def.d / 2);
      floor.receiveShadow = true;
      floor.userData.roomId = def.id;
      this.scene.add(floor);
      this.floorMeshes.push(floor);

      const glow = new THREE.Mesh(new THREE.PlaneGeometry(def.w * 1.05, def.d * 1.05),
        new THREE.MeshBasicMaterial({ map: glowTex, color: def.accent, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(def.x + def.w / 2, 0.03, def.z + def.d / 2);
      this.scene.add(glow);

      const light = new THREE.PointLight('#ffd9a0', 0, Math.max(def.w, def.d) * 1.6, 1.6);
      light.position.set(def.x + def.w / 2, 2.6, def.z + def.d / 2);
      this.scene.add(light);

      // contorno della stanza (si accende quando è selezionata)
      const pts = [[def.x, def.z], [def.x + def.w, def.z], [def.x + def.w, def.z + def.d], [def.x, def.z + def.d], [def.x, def.z]]
        .map(([x, z]) => new THREE.Vector3(x, 0.04, z));
      const outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: def.accent, transparent: true, opacity: 0 }));
      this.scene.add(outline);

      this.rooms.set(def.id, { def, floor, glow, light, outline, level: 0, targetLevel: 0, alert: 0, selected: false });
    }
  }

  _walls() {
    // Ogni lato di stanza viene diviso in pezzetti da STEP metri; i lati condivisi
    // diventano un muro interno, quelli usati una volta sola sono muri esterni.
    const segs = new Map();
    const add = (axis, at, a) => {
      const key = `${axis}|${at.toFixed(2)}|${a.toFixed(2)}`;
      const s = segs.get(key) || { axis, at, a, count: 0 };
      s.count++;
      segs.set(key, s);
    };
    for (const r of ROOMS) {
      for (let x = r.x; x < r.x + r.w - 1e-6; x += STEP) { add('x', r.z, x); add('x', r.z + r.d, x); }
      for (let z = r.z; z < r.z + r.d - 1e-6; z += STEP) { add('z', r.x, z); add('z', r.x + r.w, z); }
    }
    const inSpan = (list, s) => list.some((o) => o.axis === s.axis && Math.abs(o.at - s.at) < 1e-3 && s.a + STEP / 2 > o.from && s.a + STEP / 2 < o.to);
    const kinds = { wall: [], window: [] };
    for (const s of segs.values()) {
      if (inSpan(DOORS, s)) continue;
      s.exterior = s.count === 1;
      (inSpan(WINDOWS, s) ? kinds.window : kinds.wall).push(s);
    }
    const runs = (list) => {
      const groups = new Map();
      for (const s of list) {
        const k = `${s.axis}|${s.at.toFixed(2)}|${s.exterior}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(s);
      }
      const out = [];
      for (const g of groups.values()) {
        g.sort((p, q) => p.a - q.a);
        let cur = null;
        for (const s of g) {
          if (cur && Math.abs(cur.to - s.a) < 1e-3) cur.to = s.a + STEP;
          else { cur = { axis: s.axis, at: s.at, from: s.a, to: s.a + STEP, exterior: s.exterior }; out.push(cur); }
        }
      }
      return out;
    };
    const wallMat = mat('#f5f1ea');
    const extMat = mat('#efe6d8');
    const capMat = mat('#4a4f57');
    const glassMat = new THREE.MeshStandardMaterial({ color: '#a9d8ee', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 });
    // Ogni tratto di muro è un gruppo con la base a y=0: così possiamo "abbassarlo"
    // (scale.y) quando sta tra la camera e la casa, come nella vista costruzione.
    this.walls = [];
    const cx = HOUSE_BOUNDS.x + HOUSE_BOUNDS.w / 2, cz = HOUSE_BOUNDS.z + HOUSE_BOUNDS.d / 2;
    const makeRun = (run) => {
      const grp = new THREE.Group();
      const mid = (run.from + run.to) / 2;
      if (run.axis === 'x') grp.position.set(mid, 0, run.at); else grp.position.set(run.at, 0, mid);
      this.scene.add(grp);
      const normal = run.axis === 'x' ? new THREE.Vector2(0, Math.sign(run.at - cz)) : new THREE.Vector2(Math.sign(run.at - cx), 0);
      this.walls.push({ grp, exterior: run.exterior, normal, h: 1 });
      return grp;
    };
    const part = (grp, run, h, y, material, thickExtra = 0) => {
      const t = (run.exterior ? 0.2 : 0.12) + thickExtra;
      const len = run.to - run.from + (thickExtra ? 0 : t);
      const geo = run.axis === 'x' ? new THREE.BoxGeometry(len, h, t) : new THREE.BoxGeometry(t, h, len);
      const m = new THREE.Mesh(geo, material);
      m.position.y = y + h / 2;
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
    };
    for (const run of runs(kinds.wall)) {
      const g = makeRun(run);
      part(g, run, WALL_H, 0, run.exterior ? extMat : wallMat);
      part(g, run, 0.04, WALL_H, capMat, 0.02);
    }
    for (const run of runs(kinds.window)) {
      const g = makeRun(run);
      part(g, run, 0.5, 0, extMat);
      part(g, run, WALL_H - 0.5, 0.5, glassMat, -0.12);
      part(g, run, 0.04, WALL_H, capMat, 0.02);
    }
  }

  _furniture() {
    for (const f of FURNITURE) {
      const { object, blocker } = buildFurniture(f);
      this.scene.add(object);
      if (blocker) this.blockers.push(blocker);
    }
  }

  _outdoor() {
    for (const p of OUTDOOR.patios) {
      const geo = new THREE.PlaneGeometry(p.w, p.d);
      const m = new THREE.Mesh(geo, mat(p.color, { roughness: 0.95 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x + p.w / 2, 0.004, p.z + p.d / 2);
      m.receiveShadow = true;
      this.scene.add(m);
    }
    OUTDOOR.trees.forEach(([x, z], i) => this.scene.add(buildTree(x, z, 0.9 + (i % 3) * 0.2)));
    OUTDOOR.bushes.forEach(([x, z]) => this.scene.add(buildBush(x, z)));
    OUTDOOR.pots.forEach(([x, z]) => this.scene.add(buildPot(x, z)));
  }

  // ---------- API usata dall'app ----------
  setRoomState(id, { people = 0, motion = 'absent', online = true } = {}) {
    const r = this.rooms.get(id);
    if (!r) return;
    r.targetLevel = people > 0 ? (motion === 'moving' ? 1 : 0.75) : 0;
    r.offline = !online;
  }

  flashRoom(id) {
    const r = this.rooms.get(id);
    if (r) r.alert = 1;
  }

  selectRoom(id) {
    for (const [rid, r] of this.rooms) r.selected = rid === id;
    const r = this.rooms.get(id);
    if (r) {
      this._focus = new THREE.Vector3(r.def.x + r.def.w / 2, 0, r.def.z + r.def.d / 2);
    } else {
      this._focus = this.center.clone();
    }
  }

  setNight(on) { this.nightTarget = on ? 1 : 0; }

  pickRoom(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObjects(this.floorMeshes, false)[0];
    return hit ? hit.object.userData.roomId : null;
  }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: (v.x + 1) / 2 * rect.width, y: (1 - v.y) / 2 * rect.height, visible: v.z < 1 };
  }

  // insets = spazio occupato dai pannelli { right, bottom } in pixel:
  // la casa viene centrata nella parte di schermo rimasta libera.
  resize(insets = this.insets || { right: 0, bottom: 0, top: 0 }) {
    this.insets = insets;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // su schermi verticali la casa deve stare in larghezza: allontaniamo la camera
    const fitDist = Math.max(30, 30 * 1.25 / Math.min(1.25, w / h) * 0.6);
    if (!this._userZoomed) {
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, fitDist);
    }
    this.camera.fov = 32;
    this.camera.setViewOffset(w, h, insets.right / 2, (insets.bottom - insets.top) / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  update(dt, t) {
    this._frames = (this._frames || 0) + 1;
    this.night += (this.nightTarget - this.night) * Math.min(1, dt * 2);
    const n = this.night;
    this.scene.background.copy(this.skyDay).lerp(this.skyNight, n);
    this.scene.fog.color.copy(this.scene.background);
    this.hemi.intensity = 1.1 - n * 0.95;
    this.sun.intensity = 2.4 * (1 - n) + 0.12 * n;
    this.sun.color.set(n > 0.5 ? '#8fa6ff' : '#fff3df');
    this.renderer.toneMappingExposure = 1.05 - n * 0.1;

    for (const r of this.rooms.values()) {
      r.level += (r.targetLevel - r.level) * Math.min(1, dt * 3);
      r.alert = Math.max(0, r.alert - dt * 0.8);
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.2 + r.def.x);
      const lv = r.level * pulse;
      r.glow.material.opacity = Math.min(1, lv * (0.28 + n * 0.3) + r.alert * 0.5);
      r.floor.material.emissiveIntensity = lv * (0.06 + n * 0.12) + r.alert * 0.15;
      r.light.intensity = lv * (1.5 + n * 28);
      r.outline.material.opacity = r.selected ? 0.9 : (r.offline ? 0 : lv * 0.5);
    }

    // muri esterni rivolti verso la camera: si abbassano (vista "a muri giù")
    const cam = new THREE.Vector2(this.camera.position.x - this.controls.target.x, this.camera.position.z - this.controls.target.z).normalize();
    for (const w of this.walls) {
      const target = w.exterior && w.normal.dot(cam) > 0.25 ? 0.22 : 1;
      w.h = this._frames < 3 ? target : w.h + (target - w.h) * Math.min(1, dt * 6);
      w.grp.scale.y = w.h;
    }

    if (this._focus) {
      const before = this.controls.target.clone();
      this.controls.target.lerp(this._focus, Math.min(1, dt * 3));
      this.camera.position.add(this.controls.target.clone().sub(before));
      if (this.controls.target.distanceTo(this._focus) < 0.01) this._focus = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

function scaleUV(geo, w, d) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  uv.needsUpdate = true;
}
