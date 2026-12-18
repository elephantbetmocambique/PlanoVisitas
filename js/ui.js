import { sessao, sair } from './auth.js';

export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- datas (ISO yyyy-mm-dd, sempre locais, sem problemas de fuso) ----
const pad = n => String(n).padStart(2, '0');
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const hoje = () => toISO(new Date());
export const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const mondayOf = iso => addDays(iso, -((fromISO(iso).getDay() + 6) % 7));
export const fmtDate = iso => iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—';
const nf = new Intl.NumberFormat('pt-MZ', { maximumFractionDigits: 2 });
export const fmtNum = n => (n == null || n === '') ? '—' : nf.format(n);

// ---- semana seleccionada ----
export const estado = { semana: mondayOf(hoje()) };
export function semanaDe(q = {}) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.semana || '')) estado.semana = mondayOf(q.semana);
  return estado.semana;
}

// ---- mensagens ----
export function friendlyError(e) {
  const m = (e && e.message) || String(e);
  if (/failed to fetch|networkerror|load failed/i.test(m)) return 'Sem ligação à internet. Tenta de novo.';
  if (/invalid login credentials/i.test(m)) return 'Email ou palavra-passe incorrectos.';
  if (e?.code === 'PGRST116') return 'Não foi possível guardar: o registo não existe ou já não o podes editar.';
  if (e?.code === '42501' || /row-level security|permission denied/i.test(m))
    return /24 horas/.test(m) ? m : 'Não tens permissão para esta acção.';
  return m;
}
let tt;
export function toast(msg, tipo = 'ok') {
  const t = $('#toast'); t.textContent = msg; t.className = 'show ' + tipo;
  clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, 3500);
}

// ---- vistas ----
export function setView(html, nav = true) {
  document.body.classList.toggle('sem-nav', !nav);
  const v = $('#view'); v.innerHTML = html; v.focus(); scrollTo(0, 0);
}
export const skeleton = (n = 3) => Array.from({ length: n }, () =>
  '<div class="cartao"><div class="sk" style="width:60%"></div><div class="sk" style="width:40%"></div><div class="sk" style="width:80%"></div></div>').join('');
export const vazio = (t, d = '') => `<div class="vazio"><strong>${esc(t)}</strong>${esc(d)}</div>`;
export const erroBloco = e => `<div class="erro-bloco" role="alert">${esc(friendlyError(e))}</div><a class="btn sec" href="#/agentes">Voltar</a>`;

export function montarNav() {
  $('#quem').textContent = sessao.profile?.nome || '';
  const act = location.hash.startsWith('#/agente') || location.hash === '' ? 'act' : '';
  $('#nav').innerHTML = `<a href="#/agentes" class="${act}"><span aria-hidden="true">👥</span>Agentes</a>
    <button id="sair"><span aria-hidden="true">⎋</span>Sair</button>`;
  $('#sair').onclick = () => sair();
}

// Submissão segura: desactiva o botão (evita duplicados). fn devolve true para o manter desactivado.
export async function submeter(form, fn) {
  const btn = form.querySelector('button[type=submit]'), err = form.querySelector('.erro');
  if (btn.disabled) return;
  const txt = btn.textContent; btn.disabled = true; btn.textContent = 'A enviar…'; err.textContent = '';
  let manter = false;
  try { manter = await fn(); }
  catch (e) { console.error(e); err.textContent = friendlyError(e); }
  if (!manter) { btn.disabled = false; btn.textContent = txt; }
}
