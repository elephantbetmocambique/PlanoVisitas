import { temRole } from '../auth.js';
import { listarSupervisores, listarAgentes, atribuicoesSemana, upsertLote } from '../data.js';
import { setView, submeter, toast, $, esc, fmtDate, skeleton, vazio, erroBloco, semanaDe, semanaHtml, ligarSemana, norm } from '../ui.js';

export async function atribuicoesPage({ query } = {}) {
  if (!(temRole('chefe') || temRole('admin'))) { setView(vazio('Sem acesso', 'Esta página é para chefes e administradores.')); return; }
  const sem = semanaDe(query);
  setView(`<h1>Atribuições</h1>${semanaHtml(sem)}<div id="c">${skeleton(4)}</div>`);
  ligarSemana(sem, 'atribuicoes');

  let sups = [], agentes = [], at = new Map(), nomeSup = {};
  const sel = new Set(); let filtro = 'todos', fsup = '', termo = '';

  async function carregar() {
    const [s, a, t] = await Promise.all([listarSupervisores(), listarAgentes(), atribuicoesSemana(sem)]);
    sups = s.filter(x => x.activo); nomeSup = Object.fromEntries(s.map(x => [x.id, x.nome]));
    agentes = a.filter(x => x.activo); at = new Map(t.map(x => [x.agente_id, x]));
  }
  const visiveis = () => { const q = norm(termo.trim());
    return agentes.filter(a => { const x = at.get(a.id);
      return (filtro === 'todos' || (filtro === 'sem' ? !x : !!x)) && (!fsup || x?.supervisor_id === fsup) &&
        (!q || norm(a.nome).includes(q) || String(a.id).includes(q)); }); };

  function lista() {
    const v = visiveis();
    $('#lst').innerHTML = !agentes.length ? vazio('Ainda não há agentes', 'Importa o plano para criar os agentes.')
      : !v.length ? vazio('Nenhum agente com estes filtros') : v.slice(0, 300).map(a => { const x = at.get(a.id);
        return `<label class="item"><input type="checkbox" data-id="${a.id}" ${sel.has(a.id) ? 'checked' : ''}>
          <span><strong>${esc(a.nome)}</strong><small>ID ${a.id} · ${x ? esc(nomeSup[x.supervisor_id] || '—') + ' · visita ' + fmtDate(x.data_visita_planeada) : '<b class="media mau">Sem atribuição</b>'}</small></span></label>`; }).join('')
        + (v.length > 300 ? `<p class="suave">A mostrar 300 de ${v.length}. Usa a pesquisa ou os filtros.</p>` : '');
    $('#nsel').textContent = `${sel.size} seleccionado${sel.size === 1 ? '' : 's'}`;
    document.querySelectorAll('#lst input[type=checkbox]').forEach(c => c.onchange = () => {
      const id = Number(c.dataset.id); c.checked ? sel.add(id) : sel.delete(id); $('#nsel').textContent = `${sel.size} seleccionado${sel.size === 1 ? '' : 's'}`; });
  }

  try {
    await carregar();
    $('#c').innerHTML = `
      <form class="cartao" id="fa" novalidate>
        <strong id="nsel">0 seleccionados</strong>
        <label for="asup">Atribuir ao supervisor</label>
        <select id="asup"><option value="">(manter o actual)</option>${sups.map(s => `<option value="${s.id}">${esc(s.nome)}${s.zona ? ' · ' + esc(s.zona) : ''}</option>`).join('')}</select>
        <label for="adata">Data de visita planeada</label><input id="adata" type="date">
        <p class="erro" role="alert"></p>
        <button class="btn" type="submit">Aplicar aos seleccionados</button></form>
      <label class="sr" for="q">Pesquisar</label><input id="q" type="search" placeholder="Pesquisar por nome ou ID" autocomplete="off">
      <label class="sr" for="fs">Filtrar por supervisor</label>
      <select id="fs"><option value="">Todos os supervisores</option>${sups.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}</select>
      <div class="filtros" role="group" aria-label="Filtrar">
        <button data-f="todos" aria-pressed="true">Todos</button><button data-f="sem" aria-pressed="false">Sem atribuição</button>
        <button data-f="com" aria-pressed="false">Atribuídos</button></div>
      <button class="link" id="todos" type="button">Seleccionar / limpar todos os visíveis</button>
      <div id="lst"></div>`;
    lista();
    $('#q').oninput = e => { termo = e.target.value; lista(); };
    $('#fs').onchange = e => { fsup = e.target.value; lista(); };
    document.querySelectorAll('.filtros button').forEach(b => b.onclick = () => { filtro = b.dataset.f;
      document.querySelectorAll('.filtros button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); lista(); });
    $('#todos').onclick = () => { const v = visiveis(); const todos = v.every(a => sel.has(a.id));
      v.forEach(a => todos ? sel.delete(a.id) : sel.add(a.id)); lista(); };

    const f = $('#fa');
    f.addEventListener('submit', ev => { ev.preventDefault(); submeter(f, async () => {
      const sup = $('#asup').value, data = $('#adata').value;
      if (!sel.size) throw new Error('Selecciona pelo menos um agente.');
      if (!sup && !data) throw new Error('Escolhe um supervisor e/ou uma data de visita.');
      const linhas = []; let ignorados = 0;
      sel.forEach(id => { const x = at.get(id);
        if (!x && !sup) { ignorados++; return; }                     // sem atribuição e sem supervisor escolhido
        linhas.push({ agente_id: id, supervisor_id: sup || x.supervisor_id, semana: sem, data_visita_planeada: data || x?.data_visita_planeada || null }); });
      if (!linhas.length) throw new Error('Para agentes sem atribuição, escolhe o supervisor.');
      for (let i = 0; i < linhas.length; i += 200) await upsertLote('atribuicoes', linhas.slice(i, i + 200), 'agente_id,semana');
      toast(`${linhas.length} atribuição(ões) guardada(s)` + (ignorados ? `; ${ignorados} ignorado(s) por falta de supervisor.` : '.'));
      sel.clear(); $('#asup').value = ''; $('#adata').value = ''; await carregar(); lista(); return false;
    }); });
  } catch (e) { console.error(e); $('#c').innerHTML = erroBloco(e); }
}
