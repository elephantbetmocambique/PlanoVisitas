import { sessao, sair, temRole } from './auth.js';

export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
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
export const erroBloco = e => `<div class="erro-bloco" role="alert">${esc(friendlyError(e))}</div><a class="btn sec" href="#/">Voltar</a>`;

export const ehGestor = () => temRole('chefe') || temRole('admin');

export function montarNav() {
  $('#quem').textContent = sessao.profile?.nome || '';
  const gestor = ehGestor(), caminho = location.hash.slice(1).split('?')[0];
  const itens = [];
  if (gestor) itens.push(['/painel', '📊', 'Painel'], ['/atribuicoes', '🗂️', 'Atribuir'], ['/importar', '⬆️', 'Importar']);
  if (temRole('supervisor') || !gestor) itens.push(['/agentes', '👥', 'Agentes']);
  const activo = i => caminho.startsWith(i[0]) || (i[0] === '/painel' && caminho.startsWith('/agente/')) ||
    (i[0] === '/agentes' && !gestor && caminho.startsWith('/visita'));
  $('#nav').innerHTML = itens.map(i =>
    `<a href="#${i[0]}" class="${activo(i) ? 'act' : ''}"><span aria-hidden="true">${i[1]}</span>${i[2]}</a>`).join('') +
    '<button id="sair"><span aria-hidden="true">⎋</span>Sair</button>';
  $('#sair').onclick = () => sair();
}

// Selector de semana (reutilizável): ligarSemana() liga os botões a #/<base>?semana=
export const semanaHtml = sem => `<div class="semana">
  <button class="icon" id="ant" aria-label="Semana anterior">‹</button>
  <div><label class="sr" for="dsem">Semana</label><input type="date" id="dsem" value="${sem}">
    <small>Semana de ${fmtDate(sem)} a ${fmtDate(addDays(sem, 6))}</small></div>
  <button class="icon" id="seg" aria-label="Semana seguinte">›</button></div>`;
export function ligarSemana(sem, base) {
  const mudar = iso => { estado.semana = mondayOf(iso); location.hash = `#/${base}?semana=${estado.semana}`; };
  $('#ant').onclick = () => mudar(addDays(sem, -7));
  $('#seg').onclick = () => mudar(addDays(sem, 7));
  $('#dsem').onchange = e => e.target.value && mudar(e.target.value);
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
