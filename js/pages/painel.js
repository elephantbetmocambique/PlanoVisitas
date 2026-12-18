import { sessao, temRole } from '../auth.js';
import { listarSemanaGeral, listarSupervisores, listarAgentes, getConfig } from '../data.js';
import { setView, $, esc, hoje, fmtDate, fmtNum, skeleton, vazio, erroBloco, semanaDe, semanaHtml, ligarSemana, norm } from '../ui.js';

export async function painelPage({ query } = {}) {
  if (!(temRole('chefe') || temRole('admin'))) { setView(vazio('Sem acesso', 'Esta página é para chefes e administradores.')); return; }
  const sem = semanaDe(query);
  setView(`<h1>Painel${sessao.profile?.zona && !temRole('admin') ? ' · ' + esc(sessao.profile.zona) : ''}</h1>${semanaHtml(sem)}<div id="c">${skeleton(4)}</div>`);
  ligarSemana(sem, 'painel');
  try {
    const [linhas, sups, cfg, agentes] = await Promise.all([listarSemanaGeral(sem), listarSupervisores(), getConfig(), listarAgentes()]);
    const nome = Object.fromEntries(sups.map(s => [s.id, s.nome]));
    const meta = l => l.meta_media ?? cfg.meta;
    const feitas = linhas.filter(l => l.estado === 'Visitado');
    const abaixo = linhas.filter(l => l.media != null && l.media < meta(l)).sort((a, b) => a.media - b.media);
    const atraso = linhas.filter(l => l.estado === 'Pendente' && l.data_visita_planeada && l.data_visita_planeada < hoje())
      .sort((a, b) => a.data_visita_planeada.localeCompare(b.data_visita_planeada));

    const por = {};
    linhas.forEach(l => { const p = por[l.supervisor_id] ??= { n: nome[l.supervisor_id] || '—', plan: 0, feitas: 0, atraso: 0 };
      p.plan++; if (l.estado === 'Visitado') p.feitas++; });
    atraso.forEach(l => por[l.supervisor_id].atraso++);
    const cartaoAg = (l, extra) => `<a class="cartao" href="#/agente/${l.agente_id}?semana=${sem}">
      <div class="linha"><strong>${esc(l.nome)}</strong><span class="suave">ID ${l.agente_id}</span></div>
      <div class="linha"><span class="suave">${esc(nome[l.supervisor_id] || '—')}</span><span>${extra}</span></div></a>`;

    const corpo = !linhas.length
      ? vazio('Sem atribuições nesta semana', 'Importa o plano ou atribui agentes aos supervisores.') +
        '<a class="btn" href="#/importar?semana=' + sem + '">Importar plano</a>'
      : `<div class="kpis">
          <div class="kpi"><b>${linhas.length}</b>planeadas</div><div class="kpi ok"><b>${feitas.length}</b>feitas</div>
          <div class="kpi ${atraso.length ? 'mau' : ''}"><b>${atraso.length}</b>em atraso</div>
          <div class="kpi ${abaixo.length ? 'aviso' : ''}"><b>${abaixo.length}</b>abaixo da meta</div></div>
        <h2>Visitas por supervisor</h2>
        ${Object.values(por).sort((a, b) => a.n.localeCompare(b.n, 'pt', { numeric: true })).map(p => `<div class="cartao">
          <div class="linha"><strong>${esc(p.n)}</strong><span>${p.feitas} / ${p.plan} visitas${p.atraso ? ` · <span class="media mau">${p.atraso} em atraso</span>` : ''}</span></div>
          <div class="barra" role="img" aria-label="${p.feitas} de ${p.plan}"><i style="width:${Math.round(100 * p.feitas / p.plan)}%"></i></div></div>`).join('')}
        <h2>Visitas em atraso (${atraso.length})</h2>
        ${atraso.length ? atraso.map(l => cartaoAg(l, 'Planeada ' + fmtDate(l.data_visita_planeada))).join('') : vazio('Sem visitas em atraso')}
        <h2>Agentes abaixo da meta (${abaixo.length})</h2>
        ${abaixo.length ? abaixo.map(l => cartaoAg(l, `<span class="media mau">✗ ${fmtNum(l.media)} / ${fmtNum(meta(l))}</span>`)).join('') : vazio('Nenhum agente abaixo da meta')}`;
    $('#c').innerHTML = corpo + `
      <h2>Histórico de um agente</h2>
      <label class="sr" for="q">Pesquisar agente</label>
      <input id="q" type="search" placeholder="Nome ou ID de qualquer agente" autocomplete="off"><div id="res"></div>`;

    $('#q').oninput = e => {
      const t = norm(e.target.value.trim());
      $('#res').innerHTML = !t ? '' : agentes.filter(a => norm(a.nome).includes(t) || String(a.id).includes(t)).slice(0, 15)
        .map(a => `<a class="cartao" href="#/agente/${a.id}?semana=${sem}"><div class="linha"><strong>${esc(a.nome)}</strong><span class="suave">ID ${a.id}</span></div></a>`).join('')
        || vazio('Nenhum agente encontrado');
    };
  } catch (e) { console.error(e); $('#c').innerHTML = erroBloco(e); }
}
