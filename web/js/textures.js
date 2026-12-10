// Texture procedurali disegnate su canvas: niente file immagine da scaricare.
import * as THREE from 'three';

function canvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function finish(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function wood(base, seed) {
  const [c, g] = canvas();
  const r = rand(seed);
  const plankH = 64;
  for (let y = 0; y < 512; y += plankH) {
    let x = -Math.floor(r() * 300);
    while (x < 512) {
      const len = 200 + r() * 220;
      const l = (r() - 0.5) * 14;
      g.fillStyle = shade(base, l);
      g.fillRect(x, y, len, plankH);
      g.globalAlpha = 0.12;
      for (let i = 0; i < 9; i++) {
        g.strokeStyle = shade(base, -25);
        g.beginPath();
        const yy = y + 6 + r() * (plankH - 12);
        g.moveTo(x, yy);
        g.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 8, x + len * 0.7, yy + (r() - 0.5) * 8, x + len, yy);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = shade(base, -35);
      g.fillRect(x, y, 2, plankH);
      x += len;
    }
    g.fillStyle = shade(base, -40);
    g.fillRect(0, y, 512, 2);
  }
  return c;
}

function tiles(a, b, n, grout, checker) {
  const [c, g] = canvas();
  const s = 512 / n;
  g.fillStyle = grout;
  g.fillRect(0, 0, 512, 512);
  const r = rand(7);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const col = checker ? ((i + j) % 2 ? a : b) : a;
    g.fillStyle = shade(col, (r() - 0.5) * 6);
    g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    const grd = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
    grd.addColorStop(0, 'rgba(255,255,255,0.10)');
    grd.addColorStop(1, 'rgba(0,0,0,0.05)');
    g.fillStyle = grd;
    g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
  }
  return c;
}

function stone() {
  const [c, g] = canvas();
  const r = rand(11);
  g.fillStyle = '#9b958c';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) {
    const off = (y / 128) % 2 ? 128 : 0;
    for (let x = -off; x < 512; x += 256) {
      g.fillStyle = shade('#cfc7ba', (r() - 0.5) * 18);
      g.fillRect(x + 3, y + 3, 250, 122);
    }
  }
  return c;
}

function grass() {
  const [c, g] = canvas(512);
  const r = rand(3);
  g.fillStyle = '#6fa24f';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = shade('#6fa24f', (r() - 0.5) * 30);
    g.globalAlpha = 0.5;
    g.fillRect(r() * 512, r() * 512, 2, 5 + r() * 5);
  }
  g.globalAlpha = 0.08;
  g.strokeStyle = '#2f5a24';
  g.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
  g.globalAlpha = 1;
  return c;
}

export function glowTexture() {
  const [c, g] = canvas(256);
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function ringTexture() {
  const [c, g] = canvas(256);
  g.strokeStyle = 'white';
  g.lineWidth = 18;
  g.beginPath(); g.arc(128, 128, 100, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function shade(hex, pct) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + (pct / 100) * 255)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

const cache = {};
export function floorTexture(kind) {
  if (cache[kind]) return cache[kind];
  let t;
  switch (kind) {
    case 'wood':  t = finish(wood('#b98252', 1), 0.5); break;
    case 'wood2': t = finish(wood('#a46c3f', 2), 0.5); break;
    case 'tile':  t = finish(tiles('#eef2f3', null, 4, '#c9d0d3', false), 0.7); break;
    case 'check': t = finish(tiles('#f1ece4', '#5b6770', 4, '#8a8f93', true), 0.7); break;
    case 'stone': t = finish(stone(), 0.5); break;
    case 'grass': t = finish(grass(), 0.25); break;
    default:      t = finish(wood('#b98252', 1), 0.5);
  }
  return (cache[kind] = t);
}
