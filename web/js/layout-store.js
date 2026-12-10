// Dove sta la pianta: sul server (dati veri) o nel browser (demo / sito statico).
import { DEFAULT_LAYOUT } from './house.js';

const KEY = 'omen-layout';
export const isDemo = () => new URLSearchParams(location.search).has('demo');

function local() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

export async function loadLayout() {
  if (!isDemo()) {
    try {
      const r = await fetch('api/layout', { cache: 'no-store' });
      if (r.ok) return { layout: (await r.json()).layout || DEFAULT_LAYOUT, live: true };
    } catch { /* nessun backend: sito statico */ }
  }
  return { layout: local() || DEFAULT_LAYOUT, live: false };
}

export async function saveLayout(layout, live) {
  if (!live) { localStorage.setItem(KEY, JSON.stringify(layout)); return; }
  const r = await fetch('api/layout', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(layout) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || `errore ${r.status}`);
}

export async function resetLayout(live) {
  if (!live) { localStorage.removeItem(KEY); return; }
  await fetch('api/layout', { method: 'DELETE' });
}
