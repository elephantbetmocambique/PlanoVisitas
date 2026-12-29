import { sessao, temRole } from '../auth.js';
import { obterAgente, obterAgenteSemana, obterIndicadores, listarVisitas, getConfig, listarSupervisores, urlsFotos } from '../data.js';
import { setView, esc, fmtDate, fmtNum, skeleton, vazio, erroBloco, semanaDe } from '../ui.js';

const dentroDe24h = v => Date.now() - new Date(v.criado_em).getTime() < 24 * 3600 * 1000;

export async function agentePage({ id, query }) {
  const sem = semanaDe(query), gestor = temRole('chefe') || temRole('admin');
  const base = gestor ? `#/painel?semana=${sem}` : `#/agentes?semana=${sem}`;
  setView(`<a href="${base}">‹ Voltar</a>${skeleton(3)}`);
  try {
    const sup = sessao.user.id;
    const [ag, cfg, visitas, ass, ind, sups] = await Promise.all([
      obterAgente(id), getConfig(), listarVisitas(id), obterAgenteSemana(id, gestor ? null : sup, sem), obterIndicadores(id, sem),
      gestor ? listarSupervisores() : Promise.resolve([])]);
    const fotos = await urlsFotos(visitas.map(v => v.foto_path)).catch(e => { console.error(e); return {}; });
    const nomeSup = sups.find(x => x.id === ass?.supervisor_id)?.nome;
    const meu = ass && ass.supervisor_id === sup;
    if (!ag) { setView(`<a href="${base}">‹ Voltar</a>` + vazio('Agente não encontrado', 'Não tens acesso a este agente.')); return; }

    const m = ind?.media, mt = ass?.meta_media ?? cfg.meta;
    const cl = m == null ? '' : m >= mt ? 'ok' : 'mau';
    const historico = visitas.length ? visitas.map(v => `
      <article class="cartao visita">
        <div class="linha"><strong>${fmtDate(v.data_visita)}</strong><span class="suave">${esc(v.supervisor_nome || '')}</span></div>
        <p><b>Situação:</b> ${esc(v.situacao_observada)}</p>
        <p><b>Decisão:</b> ${esc(v.decisao)}</p>
        ${v.foto_path ? (fotos[v.foto_path] ? `<a href="${esc(fotos[v.foto_path])}" target="_blank" rel="noopener"><img class="foto" loading="lazy" src="${esc(fotos[v.foto_path])}" alt="Foto da visita de ${fmtDate(v.data_visita)}"></a>` : '<p class="suave">Foto indisponível de momento.</p>') : ''}
        ${v.supervisor_id === sup && dentroDe24h(v) ? `<a href="#/visita/editar/${v.id}">Editar (disponível 24 h)</a>` : ''}
      </article>`).join('') : vazio('Ainda sem visitas registadas', 'A primeira visita aparece aqui.');

    setView(`<a href="${base}">‹ Voltar</a>
      <h1>${esc(ag.nome)}</h1>
      <div class="cartao"><dl class="dados">
        <div><dt>ID</dt><dd>${ag.id}</dd></div>
        <div><dt>Tipo de agente</dt><dd>${esc(ag.tipo_agente || '—')}</dd></div>
        <div><dt>Entrada</dt><dd>${fmtDate(ag.data_entrada)}</dd></div>
        <div><dt>Zona</dt><dd>${esc(ag.zona || '—')}</dd></div>
        <div style="grid-column:1/-1"><dt>Outras actividades</dt><dd>${esc(ag.outras_actividades || '—')}</dd></div>
      </dl></div>

      <h2>Semana de ${fmtDate(sem)}</h2>
      <div class="cartao"><dl class="dados">
        <div><dt>Actividade</dt><dd>${fmtNum(ind?.actividade)}</dd></div>
        <div><dt>Vendas</dt><dd>${fmtNum(ind?.vendas)}</dd></div>
        <div><dt>Média (meta ${fmtNum(mt)})</dt><dd class="media ${cl}">${m == null ? '—' : (m >= mt ? '✓ ' : '✗ ') + fmtNum(m)}</dd></div>
        ${gestor ? `<div><dt>Supervisor</dt><dd>${esc(nomeSup || '—')}</dd></div>` : ''}
        <div><dt>Visita planeada</dt><dd>${fmtDate(ass?.data_visita_planeada)}</dd></div>
        <div><dt>Estado</dt><dd>${ass ? `<span class="badge ${ass.estado === 'Visitado' ? 'ok' : 'aviso'}">${esc(ass.estado)}</span>` : '—'}</dd></div>
      </dl></div>

      ${meu ? `<a class="btn" href="#/visita/nova/${ag.id}?semana=${sem}">Registar visita</a>`
            : gestor ? '' : `<p class="suave">Este agente não está atribuído a ti nesta semana, por isso não podes registar visita.</p>`}

      <h2>Histórico de visitas</h2>${historico}`);
  } catch (e) { console.error(e); setView(erroBloco(e)); }
}
