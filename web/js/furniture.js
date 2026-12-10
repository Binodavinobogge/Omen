// Arredi low-poly fatti con forme semplici (box, cilindri, sfere).
import * as THREE from 'three';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.02, ...opts }));
  }
  return matCache.get(key);
}

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 20, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function rounded(w, h, d, r, color, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape();
  const hw = w / 2 - r, hd = d / 2 - r;
  shape.moveTo(-hw, -d / 2);
  shape.lineTo(hw, -d / 2);
  shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -hd);
  shape.lineTo(w / 2, hd);
  shape.quadraticCurveTo(w / 2, d / 2, hw, d / 2);
  shape.lineTo(-hw, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, hd);
  shape.lineTo(-w / 2, -hd);
  shape.quadraticCurveTo(-w / 2, -d / 2, -hw, -d / 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
  g.rotateX(Math.PI / 2);
  g.translate(0, h, 0);
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const B = {
  bed() {
    const g = new THREE.Group();
    g.add(box(1.8, 0.3, 2.2, '#6b4a33', 0, 0, 0));
    g.add(rounded(1.7, 0.18, 2.05, 0.08, '#f4f1ea', 0, 0.3, 0.05));
    g.add(rounded(1.72, 0.1, 1.35, 0.06, '#7f9cc9', 0, 0.44, 0.4));
    g.add(rounded(0.62, 0.12, 0.38, 0.1, '#ffffff', -0.42, 0.48, -0.72));
    g.add(rounded(0.62, 0.12, 0.38, 0.1, '#ffffff', 0.42, 0.48, -0.72));
    g.add(box(1.9, 0.9, 0.1, '#5a3d2a', 0, 0, -1.1));
    return [g, 1.9, 2.3];
  },
  nightstand() {
    const g = new THREE.Group();
    g.add(box(0.5, 0.5, 0.45, '#8a6343'));
    g.add(cyl(0.08, 0.1, 0.06, '#e9e2d0', 0, 0.5, 0));
    g.add(cyl(0.015, 0.015, 0.2, '#555', 0, 0.56, 0, 8));
    g.add(cyl(0.06, 0.13, 0.16, '#f6e7c1', 0, 0.74, 0, 16, { emissive: '#ffcf7a', emissiveIntensity: 0.25 }));
    return [g, 0.5, 0.45];
  },
  wardrobe() {
    const g = new THREE.Group();
    g.add(box(1.6, 1.9, 0.6, '#e8e1d5'));
    g.add(box(0.02, 1.7, 0.02, '#bfb6a6', 0, 0.1, 0.31));
    g.add(box(0.04, 0.3, 0.04, '#7a6b55', -0.08, 0.95, 0.32));
    g.add(box(0.04, 0.3, 0.04, '#7a6b55', 0.08, 0.95, 0.32));
    return [g, 1.6, 0.6];
  },
  desk() {
    const g = new THREE.Group();
    g.add(box(1.2, 0.05, 0.6, '#d9c4a3', 0, 0.72, 0));
    for (const [x, z] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) g.add(box(0.05, 0.72, 0.05, '#333', x, 0, z));
    g.add(box(0.5, 0.32, 0.03, '#222', 0, 0.8, -0.15));
    g.add(box(0.46, 0.27, 0.01, '#3e6fd8', 0, 0.825, -0.133, { emissive: '#3e6fd8', emissiveIntensity: 0.6 }));
    return [g, 1.2, 0.6];
  },
  sofa() {
    const g = new THREE.Group();
    const c = '#5e7f8f';
    g.add(rounded(2.4, 0.4, 0.95, 0.08, c, 0, 0.05, 0));
    g.add(rounded(2.4, 0.5, 0.25, 0.08, c, 0, 0.35, -0.36));
    g.add(rounded(0.25, 0.3, 0.95, 0.08, c, -1.08, 0.4, 0));
    g.add(rounded(0.25, 0.3, 0.95, 0.08, c, 1.08, 0.4, 0));
    g.add(rounded(0.95, 0.12, 0.7, 0.08, '#6f93a3', -0.48, 0.45, 0.08));
    g.add(rounded(0.95, 0.12, 0.7, 0.08, '#6f93a3', 0.48, 0.45, 0.08));
    g.add(rounded(0.4, 0.35, 0.12, 0.06, '#f2c14e', -0.65, 0.55, -0.18));
    return [g, 2.4, 0.95];
  },
  armchair() {
    const g = new THREE.Group();
    g.add(rounded(0.9, 0.4, 0.85, 0.1, '#c97b5a', 0, 0.05, 0));
    g.add(rounded(0.9, 0.45, 0.2, 0.08, '#c97b5a', 0, 0.4, -0.33));
    return [g, 0.9, 0.85];
  },
  coffee() {
    const g = new THREE.Group();
    g.add(cyl(0.55, 0.55, 0.05, '#e9dcc6', 0, 0.38, 0, 32));
    g.add(cyl(0.06, 0.12, 0.38, '#3a3a3a', 0, 0, 0, 12));
    g.add(cyl(0.08, 0.06, 0.12, '#ffffff', 0.18, 0.43, 0.05, 12));
    g.add(box(0.3, 0.03, 0.22, '#d35d47', -0.15, 0.43, -0.1));
    return [g, 1.1, 1.1];
  },
  tv() {
    const g = new THREE.Group();
    g.add(box(1.8, 0.45, 0.45, '#3d2f27'));
    g.add(box(1.4, 0.8, 0.05, '#111', 0, 0.55, -0.05));
    g.add(box(1.34, 0.74, 0.01, '#1d2b45', 0, 0.58, -0.02, { emissive: '#2a4d8f', emissiveIntensity: 0.35 }));
    return [g, 1.8, 0.45];
  },
  shelf() {
    const g = new THREE.Group();
    g.add(box(1.2, 1.6, 0.35, '#efe8dc'));
    const cols = ['#d35d47', '#3e6fd8', '#f2c14e', '#5aa56b', '#8c5fbf'];
    for (let i = 0; i < 3; i++) {
      g.add(box(1.12, 0.03, 0.3, '#c9bfae', 0, 0.4 + i * 0.4, 0.03));
      for (let k = 0; k < 6; k++) g.add(box(0.07, 0.26, 0.22, cols[(i * 6 + k) % 5], -0.45 + k * 0.1 + i * 0.05, 0.43 + i * 0.4, 0.04));
    }
    return [g, 1.2, 0.35];
  },
  lamp() {
    const g = new THREE.Group();
    g.add(cyl(0.18, 0.18, 0.03, '#333'));
    g.add(cyl(0.02, 0.02, 1.4, '#333', 0, 0.03, 0, 8));
    g.add(cyl(0.18, 0.28, 0.3, '#f6e7c1', 0, 1.35, 0, 20, { emissive: '#ffcf7a', emissiveIntensity: 0.3 }));
    return [g, 0.5, 0.5];
  },
  plant() {
    const g = new THREE.Group();
    g.add(cyl(0.2, 0.15, 0.35, '#c4744e', 0, 0, 0, 14));
    const leaf = mat('#4f9a4a');
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 - i * 0.015, 0), leaf);
      const a = (i / 6) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.12, 0.55 + (i % 3) * 0.14, Math.sin(a) * 0.12);
      s.castShadow = true;
      g.add(s);
    }
    return [g, 0.45, 0.45];
  },
  tub() {
    const g = new THREE.Group();
    g.add(rounded(1.7, 0.55, 0.8, 0.25, '#ffffff', 0, 0, 0));
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.5), mat('#9ed8e6', { roughness: 0.1 }));
    w.position.y = 0.5;
    g.add(w);
    g.add(cyl(0.03, 0.03, 0.25, '#c0c0c0', -0.72, 0.5, 0, 8));
    return [g, 1.7, 0.8];
  },
  toilet() {
    const g = new THREE.Group();
    g.add(cyl(0.2, 0.17, 0.4, '#ffffff', 0, 0, 0.05));
    g.add(box(0.45, 0.4, 0.2, '#ffffff', 0, 0.3, -0.22));
    return [g, 0.5, 0.65];
  },
  sink() {
    const g = new THREE.Group();
    g.add(box(0.9, 0.8, 0.5, '#9a7b5f'));
    g.add(rounded(0.5, 0.06, 0.36, 0.12, '#ffffff', 0, 0.8, 0.02));
    g.add(box(0.7, 0.7, 0.03, '#cfe6ee', 0, 1.1, -0.24, { roughness: 0.05, metalness: 0.4 }));
    return [g, 0.9, 0.5];
  },
  counter(f) {
    const w = f.w || 3;
    const g = new THREE.Group();
    g.add(box(w, 0.86, 0.6, '#f2efe9'));
    g.add(box(w + 0.02, 0.05, 0.62, '#3c4348', 0, 0.86, 0));
    g.add(box(0.6, 0.02, 0.5, '#1f1f1f', -w / 2 + 0.8, 0.91, 0));
    g.add(box(0.5, 0.06, 0.4, '#d9dee1', w / 2 - 1.0, 0.88, 0, { metalness: 0.6, roughness: 0.2 }));
    for (let i = 0; i < Math.floor(w / 0.6); i++) g.add(box(0.02, 0.6, 0.01, '#cfcac0', -w / 2 + 0.6 * (i + 1), 0.1, 0.305));
    g.add(cyl(0.1, 0.1, 0.18, '#d35d47', w / 2 - 0.3, 0.91, 0, 14));
    return [g, w, 0.6];
  },
  fridge() {
    const g = new THREE.Group();
    g.add(box(0.75, 1.9, 0.7, '#dfe4e8', 0, 0, 0, { metalness: 0.4, roughness: 0.35 }));
    g.add(box(0.03, 0.5, 0.03, '#8a9197', -0.28, 1.1, 0.36));
    return [g, 0.75, 0.7];
  },
  table() {
    const g = new THREE.Group();
    g.add(box(1.0, 0.05, 1.4, '#c89b6d', 0, 0.74, 0));
    for (const [x, z] of [[-0.42, -0.62], [0.42, -0.62], [-0.42, 0.62], [0.42, 0.62]]) g.add(box(0.06, 0.74, 0.06, '#7a5636', x, 0, z));
    g.add(cyl(0.12, 0.12, 0.03, '#fff', 0, 0.79, -0.35));
    g.add(cyl(0.12, 0.12, 0.03, '#fff', 0, 0.79, 0.35));
    g.add(cyl(0.05, 0.07, 0.18, '#5aa56b', 0, 0.79, 0, 10));
    return [g, 1.0, 1.4];
  },
  chair() {
    const g = new THREE.Group();
    g.add(box(0.42, 0.05, 0.42, '#e7d6bd', 0, 0.44, 0));
    for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) g.add(box(0.04, 0.44, 0.04, '#7a5636', x, 0, z));
    g.add(box(0.42, 0.45, 0.04, '#7a5636', 0, 0.49, -0.19));
    return [g, 0.45, 0.45];
  },
  bench() {
    const g = new THREE.Group();
    g.add(box(1.2, 0.45, 0.4, '#8a6343'));
    g.add(rounded(1.1, 0.08, 0.36, 0.05, '#d9a441', 0, 0.45, 0));
    return [g, 1.2, 0.4];
  },
  coat() {
    const g = new THREE.Group();
    g.add(cyl(0.2, 0.22, 0.03, '#333'));
    g.add(cyl(0.025, 0.025, 1.7, '#5a3d2a', 0, 0.03, 0, 8));
    g.add(cyl(0.16, 0.2, 0.7, '#a6433a', 0.08, 0.85, 0.05, 10));
    return [g, 0.45, 0.45];
  },
};

export function buildFurniture(f) {
  if (f.t === 'rug') {
    const geo = f.round ? new THREE.CircleGeometry(Math.min(f.w, f.d) / 2, 48) : new THREE.PlaneGeometry(f.w, f.d);
    const m = new THREE.Mesh(geo, mat(f.color, { roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    if (f.round) m.scale.set(f.w / Math.min(f.w, f.d), f.d / Math.min(f.w, f.d), 1);
    m.position.set(f.x, 0.012, f.z);
    m.receiveShadow = true;
    return { object: m, blocker: null };
  }
  const maker = B[f.t];
  if (!maker) return { object: new THREE.Group(), blocker: null };
  const [g, w, d] = maker(f);
  const r = f.r || 0;
  g.rotation.y = -r * Math.PI / 2;
  g.position.set(f.x, 0, f.z);
  const swap = r % 2 === 1;
  const bw = swap ? d : w, bd = swap ? w : d;
  return { object: g, blocker: { x: f.x - bw / 2, z: f.z - bd / 2, w: bw, d: bd } };
}

export function buildTree(x, z, s = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.12 * s, 0.18 * s, 1.2 * s, '#6b4a33', 0, 0, 0, 8));
  const leaf = mat('#3f8a3c', { flatShading: true });
  const leaf2 = mat('#56a34a', { flatShading: true });
  [[0, 1.6, 0, 0.9], [0.45, 1.35, 0.2, 0.6], [-0.4, 1.4, -0.15, 0.65], [0.1, 2.15, -0.1, 0.6]].forEach(([x1, y, z1, r], i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), i % 2 ? leaf2 : leaf);
    m.position.set(x1 * s, y * s, z1 * s);
    m.castShadow = true;
    g.add(m);
  });
  g.position.set(x, 0, z);
  return g;
}

export function buildBush(x, z) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), mat('#4c9a46', { flatShading: true }));
  m.position.set(x, 0.3, z);
  m.scale.set(1.2, 0.8, 1);
  m.castShadow = true;
  return m;
}

export function buildPot(x, z) {
  const g = new THREE.Group();
  g.add(cyl(0.22, 0.16, 0.35, '#b8613f', 0, 0, 0, 14));
  const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), mat('#5aa56b', { flatShading: true }));
  f.position.y = 0.5;
  f.castShadow = true;
  g.add(f);
  g.position.set(x, 0, z);
  return g;
}
