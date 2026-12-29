import { sessao } from '../auth.js';
import { listarAgentesSemana, getConfig } from '../data.js';
import { setView, $, esc, fmtDate, fmtNum, skeleton, vazio, erroBloco, estado, semanaDe, mondayOf, addDays } from '../ui.js';

const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function agentesPage({ query } = {}) {
  const sem = semanaDe(query);
  let filtro = 'todos', termo = '', lista = [], meta = 700;

  setView(`<h1>Os meus agentes</h1>
    <div class="semana">
      <button class="icon" id="ant" aria-label="Semana anterior">‹</button>
      <div><label class="sr" for="dsem">Semana</label><input type="date" id="dsem" value="${sem}">
        <small>Semana de ${fmtDate(sem)} a ${fmtDate(addDays(sem, 6))}</small></div>
      <button class="icon" id="seg" aria-label="Semana seguinte">›</button>
    </div>
    <label class="sr" for="q">Pesquisar</label>
    <input id="q" type="search" placeholder="Pesquisar por nome ou ID" autocomplete="off">
    <div class="filtros" role="group" aria-label="Filtrar por estado">
      <button data-f="todos" aria-pressed="true">Todos</button>
      <button data-f="Pendente" aria-pressed="false">Pendentes</button>
      <button data-f="Visitado" aria-pressed="false">Visitados</button>
    </div>
    <div id="lista">${skeleton(4)}</div>`);

  const mudar = iso => { estado.semana = mondayOf(iso); location.hash = '#/agentes?semana=' + estado.semana; };
  $('#ant').onclick = () => mudar(addDays(sem, -7));
  $('#seg').onclick = () => mudar(addDays(sem, 7));
  $('#dsem').onchange = e => e.target.value && mudar(e.target.value);

  const cartao = a => {
    const m = a.media, mt = a.meta_media ?? meta;
    const cl = m == null ? '' : m >= mt ? 'ok' : 'mau';
    return `<a class="cartao" href="#/agente/${a.agente_id}?semana=${sem}">
      <div class="linha"><strong>${esc(a.nome)}</strong>
        <span class="badge ${a.estado === 'Visitado' ? 'ok' : 'aviso'}">${esc(a.estado)}</span></div>
      <div class="suave">ID ${a.agente_id} · ${esc(a.tipo_agente || '—')}</div>
      <div class="linha"><span>Visita: ${fmtDate(a.data_visita_planeada)}</span>
        <span class="media ${cl}">${m == null ? 'Sem média' : (m >= mt ? '✓ ' : '✗ ') + 'Média ' + fmtNum(m) + ' / ' + fmtNum(mt)}</span></div></a>`;
  };
  const desenhar = () => {
    const t = norm(termo.trim());
    const v = lista.filter(a => (filtro === 'todos' || a.estado === filtro) &&
      (!t || norm(a.nome).includes(t) || String(a.agente_id).includes(t)));
    $('#lista').innerHTML = !lista.length
      ? vazio('Ainda não tens agentes atribuídos esta semana', 'Quando o teu chefe te atribuir agentes, aparecem aqui.')
      : !v.length ? vazio('Nenhum agente encontrado', 'Tenta outra pesquisa ou outro filtro.') : v.map(cartao).join('');
  };
  $('#q').oninput = e => { termo = e.target.value; desenhar(); };
  document.querySelectorAll('.filtros button').forEach(b => b.onclick = () => {
    filtro = b.dataset.f;
    document.querySelectorAll('.filtros button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    desenhar();
  });

  try {
    const [l, cfg] = await Promise.all([listarAgentesSemana(sessao.user.id, sem), getConfig()]);
    lista = l; meta = cfg.meta; desenhar();
  } catch (e) { console.error(e); $('#lista').innerHTML = erroBloco(e); }
}
