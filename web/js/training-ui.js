// Scheda "Allena": registra esempi etichettati, addestra il modello, mostra cosa vede.
import { ROOMS } from './house.js';

const $ = (s) => document.querySelector(s);
// Situazioni allenabili. "people" = si sceglie quante persone ci sono.
const SITUATIONS = [
  { id: 'vuoto', name: 'Vuoto', people: false, hint: 'Esci dalla stanza (e porta fuori il gatto) prima che parta.' },
  { id: 'divano', name: 'Sul divano', people: true, hint: 'Sedetevi sul divano in quante persone hai scelto e state normali.' },
  { id: 'movimento', name: 'In movimento', people: true, hint: 'Camminate per la stanza in quante persone hai scelto.' },
  { id: 'gatto', name: 'Solo il gatto', people: false, hint: 'In stanza deve esserci solo il gatto, senza persone.' },
];
const labelOf = (sit, n) => (sit.people ? `${sit.id}_${n}p` : sit.id);
export function describeLabel(label) {
  const m = /^(.+)_(\d)p$/.exec(label);
  const sit = SITUATIONS.find((x) => x.id === (m ? m[1] : label));
  const name = sit ? sit.name : label;
  return m ? `${name} · ${m[2]} ${m[2] === '1' ? 'persona' : 'persone'}` : name;
}
const roomName = (id) => ROOMS.find((r) => r.id === id)?.name || id;

export class TrainingUI {
  constructor({ isDemo, toast }) {
    this.isDemo = isDemo;
    this.toast = toast;
    this.info = null;
    this.state = null;
    this.countdown = null;
    this.sit = SITUATIONS[0];
    this.people = 1;
    this._chips();
    $('#tr-rec').addEventListener('click', () => this._record());
    $('#tr-stop').addEventListener('click', () => this._stop());
    $('#tr-fit').addEventListener('click', () => this._fit());
    $('#tr-node').addEventListener('change', () => this.render());
  }

  get node() { return Number($('#tr-node').value); }

  async api(method, path, body) {
    const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.detail || `errore ${r.status}`);
    return data;
  }

  async refresh() {
    if (this.isDemo()) { this.render(); return; }
    try { this.info = await this.api('GET', '/api/train'); } catch { /* backend giù */ }
    this.render();
  }

  // chiamato a ogni aggiornamento dello stato (anche ogni secondo durante la registrazione)
  onState(state) {
    const wasRec = this.state?.training?.recording;
    this.state = state;
    const isRec = state.training?.recording;
    if (wasRec && !isRec) { this.toast('Registrazione completata'); this.refresh(); }
    this.renderProgress();
    this.renderLive();
  }

  get label() { return labelOf(this.sit, this.people); }

  _chips() {
    const box = $('#tr-chips');
    box.innerHTML = '';
    for (const sit of SITUATIONS) {
      const b = document.createElement('button');
      b.className = `chip${this.sit === sit ? ' on' : ''}`;
      b.textContent = sit.name;
      b.onclick = () => { this.sit = sit; this._chips(); };
      box.appendChild(b);
    }
    const pb = $('#tr-people');
    pb.innerHTML = '';
    for (let n = 1; n <= 4; n++) {
      const b = document.createElement('button');
      b.className = `chip${this.people === n ? ' on' : ''}`;
      b.textContent = n === 4 ? '4+' : String(n);
      b.onclick = () => { this.people = n; this._chips(); };
      pb.appendChild(b);
    }
    $('#tr-people-field').hidden = !this.sit.people;
    $('#tr-hint').textContent = this.sit.hint;
  }

  render() {
    const sel = $('#tr-node');
    const nodes = this.info?.nodes?.length ? this.info.nodes : Object.keys(this.state?.mapping || {}).map(Number);
    const mapping = this.info?.mapping || this.state?.mapping || {};
    const cur = sel.value;
    sel.innerHTML = nodes.map((n) => `<option value="${n}">ESP32 #${n}${mapping[n] ? ` · ${roomName(mapping[n])}` : ''}</option>`).join('');
    if (cur && nodes.map(String).includes(cur)) sel.value = cur;

    const demo = this.isDemo();
    $('#tr-rec').disabled = demo || !nodes.length;
    $('#tr-fit').disabled = demo;
    const list = $('#tr-data');
    const data = (this.info?.dataset || []).filter((d) => d.node_id === this.node);
    list.innerHTML = demo ? '<li>In modalità demo l\'allenamento è disattivato.</li>'
      : data.length ? '' : '<li>Ancora nessun esempio: inizia da "Vuoto" e poi "Sul divano" con 1 persona.</li>';
    for (const d of data) {
      const li = document.createElement('li');
      li.className = d.seconds < 30 ? 'short' : '';
      li.innerHTML = `<b>${describeLabel(d.label)}</b><span>${d.seconds}s · ${d.sessions} ${d.sessions === 1 ? 'registrazione' : 'registrazioni'}</span><button title="Elimina">×</button>`;
      li.querySelector('button').onclick = async () => {
        if (!confirm(`Eliminare tutti gli esempi "${d.label}"?`)) return;
        this.info = await this.api('DELETE', `/api/train/label?node_id=${d.node_id}&label=${encodeURIComponent(d.label)}`);
        this.render();
      };
      list.appendChild(li);
    }
    this.renderReport();
    this.renderProgress();
    this.renderLive();
  }

  renderReport(rep = this.info?.reports?.[String(this.node)]) {
    const box = $('#tr-report');
    if (!rep) { box.innerHTML = ''; return; }
    const pct = Math.round(rep.accuracy * 100);
    const when = new Date(rep.trained_at * 1000).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    box.innerHTML = `<div class="big${pct < 75 ? ' meh' : ''}">${pct}%</div>
      <p class="muted small">precisione su dati che il modello non aveva visto · addestrato ${when}</p>
      ${Object.entries(rep.per_label).map(([l, v]) => this._bar(l, v)).join('')}
      ${pct < 75 ? '<p class="muted small">Consiglio: registra più esempi (2-3 minuti per etichetta, in momenti diversi) e riaddestra.</p>' : ''}`;
  }

  renderLive() {
    const box = $('#tr-live');
    const pred = this.state?.training?.prediction?.[String(this.node)];
    if (!pred) {
      const has = this.state?.training?.models?.includes(this.node);
      box.innerHTML = `<p class="muted">${has ? 'In attesa di dati dal sensore…' : 'Nessun modello addestrato per questo sensore.'}</p>`;
      return;
    }
    const entries = Object.entries(pred.probs).sort((a, b) => b[1] - a[1]);
    box.innerHTML = entries.map(([l, v], i) => this._bar(l, v, i === 0)).join('');
  }

  _bar(label, v, top = false) {
    const pct = Math.round(v * 100);
    return `<div class="prob${top ? ' top' : ''}"><b>${describeLabel(label)}</b><div class="track"><i style="width:${pct}%"></i></div><span>${pct}%</span></div>`;
  }

  renderProgress() {
    const box = $('#tr-progress');
    const rec = this.state?.training?.recording;
    if (this.countdown) {
      box.hidden = false;
      box.querySelector('i').style.width = '0%';
      box.querySelector('p').innerHTML = `Mettiti in posizione: <b>${describeLabel(this.countdown.label)}</b>. Si parte tra <b>${this.countdown.left}</b> s…`;
    } else if (rec) {
      box.hidden = false;
      const left = Math.max(0, Math.round(rec.seconds - rec.elapsed));
      box.querySelector('i').style.width = `${Math.min(100, (rec.elapsed / rec.seconds) * 100)}%`;
      box.querySelector('p').innerHTML = `● Registro <b>${describeLabel(rec.label)}</b> · mancano ${left} s · ${rec.samples} campioni`;
    } else {
      box.hidden = true;
    }
    $('#tr-rec').disabled = this.isDemo() || !!rec || !!this.countdown;
  }

  async _record() {
    const label = this.label;

    const node = this.node, seconds = Number($('#tr-secs').value);
    let left = Number($('#tr-delay').value);
    this.countdown = { label, left };
    this.renderProgress();
    this.timer = setInterval(async () => {
      left -= 1;
      this.countdown.left = left;
      this.renderProgress();
      if (left > 0) return;
      clearInterval(this.timer);
      this.countdown = null;
      try {
        this.info = await this.api('POST', '/api/train/record', { node_id: node, label, seconds });
        if (navigator.vibrate) navigator.vibrate(200);
        this.render();
      } catch (e) { this.toast(`Errore: ${e.message}`); this.renderProgress(); }
    }, 1000);
  }

  async _stop() {
    if (this.countdown) { clearInterval(this.timer); this.countdown = null; this.renderProgress(); return; }
    this.info = await this.api('POST', '/api/train/stop');
    this.render();
  }

  async _fit() {
    const btn = $('#tr-fit');
    btn.disabled = true;
    btn.textContent = 'Addestro…';
    try {
      const res = await this.api('POST', '/api/train/fit', { node_id: this.node });
      this.info = res;
      this.toast(`Modello pronto: ${Math.round(res.report.accuracy * 100)}% di precisione`);
      this.render();
    } catch (e) {
      this.toast(`Errore: ${e.message}`);
    } finally {
      btn.disabled = this.isDemo();
      btn.textContent = 'Addestra il modello';
    }
  }
}
