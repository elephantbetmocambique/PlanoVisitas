import { sessao, temRole } from '../auth.js';
import { listarSupervisores, listarAgentes, atribuicoesSemana, upsertLote } from '../data.js';
import { lerFicheiro, validar, normNome, MODELO_CSV } from '../importar.js';
import { setView, submeter, toast, $, esc, fmtDate, fmtNum, vazio, friendlyError, estado, semanaDe, mondayOf, addDays } from '../ui.js';

async function correr(tabela, itens, conflito, passo, falhas) {
  const ok = new Set();
  for (let i = 0; i < itens.length; i += 200) {
    const parte = itens.slice(i, i + 200);
    try { await upsertLote(tabela, parte.map(x => x.linha), conflito); parte.forEach(x => ok.add(x.id)); }
    catch {
      for (const x of parte) {            // lote falhou: tenta linha a linha para identificar a causa
        try { await upsertLote(tabela, [x.linha], conflito); ok.add(x.id); }
        catch (e) {
          const m = String(e?.message || '');
          falhas.push({ id: x.id, passo, msg: passo === 'Agente' && (e?.code === '42501' || /row-level/i.test(m)) && !/transferir/.test(m)
            ? 'Este ID já existe noutra zona (só o administrador transfere agentes).' : friendlyError(e) });
        }
      }
    }
  }
  return ok;
}

async function executar(validas, sem) {
  const r = { novos: 0, actualizados: 0, indic: 0, atribNovas: 0, atribActualizadas: 0, falhas: [] };
  const [ag0, at0] = await Promise.all([listarAgentes(), atribuicoesSemana(sem)]);
  const ex = new Map(ag0.map(a => [a.id, a])), exAt = new Map(at0.map(a => [a.agente_id, a]));

  const okAg = await correr('agentes', validas.map(v => { const e = ex.get(v.id); return { id: v.id, linha: {
    id: v.id, nome: v.nome, tipo_agente: v.tipo ?? e?.tipo_agente ?? null,
    data_entrada: v.entrada ?? e?.data_entrada ?? null, zona: v.sup.zona ?? e?.zona ?? null } }; }),
    'id', 'Agente', r.falhas);
  okAg.forEach(id => ex.has(id) ? r.actualizados++ : r.novos++);

  const boas = validas.filter(v => okAg.has(v.id));
  const okInd = await correr('indicadores_semanais', boas.map(v => ({ id: v.id, linha: {
    agente_id: v.id, semana: sem, actividade: v.actividade, vendas: v.vendas, media: v.media } })),
    'agente_id,semana', 'Indicadores', r.falhas);
  r.indic = okInd.size;

  const okAt = await correr('atribuicoes', boas.map(v => ({ id: v.id, linha: {
    agente_id: v.id, supervisor_id: v.sup.id, semana: sem,
    data_visita_planeada: v.visita ?? exAt.get(v.id)?.data_visita_planeada ?? null } })),
    'agente_id,semana', 'Atribuição', r.falhas);
  okAt.forEach(id => exAt.has(id) ? r.atribActualizadas++ : r.atribNovas++);
  return r;
}

export async function importarPage({ query } = {}) {
  if (!(temRole('chefe') || temRole('admin'))) { setView(vazio('Sem acesso', 'Só chefes e administradores importam o plano.')); return; }
  const admin = temRole('admin'), zona = sessao.profile?.zona ?? null;
  if (!admin && !zona) { setView(vazio('O teu perfil não tem zona', 'Pede ao administrador para definir a tua zona (Matola ou Maputo).')); return; }

  let sem = semanaDe(query), validacao = [];
  setView(`<h1>Importar plano semanal</h1>
    <p class="suave">${admin ? 'Todas as zonas.' : 'Zona ' + esc(zona) + '.'} Ficheiro CSV ou XLSX com as colunas
      <b>ID, Name, Entrada, Actividade, Vendas, Media, Visita, Supervisor, Tipo Agente</b>.
      Nunca se apagam dados anteriores: cada semana fica guardada.</p>
    <button class="btn sec" id="modelo" type="button">Descarregar modelo CSV vazio</button>
    <label for="isem">Semana a que o ficheiro se refere (segunda-feira)</label>
    <input type="date" id="isem" value="${sem}"><p class="suave" id="isemtxt"></p>
    <label for="fic">Ficheiro</label>
    <input type="file" id="fic" accept=".csv,.xlsx,.xls,.txt">
    <p class="erro" id="errf" role="alert"></p>
    <div id="prev"></div>`);

  const txtSem = () => { $('#isemtxt').textContent = `Semana de ${fmtDate(sem)} a ${fmtDate(addDays(sem, 6))}`; };
  txtSem();
  $('#isem').onchange = e => { if (e.target.value) { sem = mondayOf(e.target.value); estado.semana = sem; e.target.value = sem; txtSem(); if (validacao.length) desenhar(); } };
  $('#modelo').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([MODELO_CSV], { type: 'text/csv;charset=utf-8' }));
    a.download = 'modelo_plano_visitas.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  let ignoradas = [];
  $('#fic').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('#errf').textContent = ''; validacao = [];
    $('#prev').innerHTML = '<div class="cartao"><div class="sk" style="width:70%"></div><div class="sk" style="width:50%"></div></div>';
    try {
      const sups = await listarSupervisores();
      const mapa = new Map();
      sups.filter(s => admin || s.zona === zona).forEach(s => { const k = normNome(s.nome); mapa.set(k, [...(mapa.get(k) || []), s]); });
      const lido = await lerFicheiro(f); ignoradas = lido.ignoradas;
      validacao = validar(lido.linhas, { mapa, zonaChefe: admin ? null : zona });
      desenhar();
    } catch (err) { console.error(err); $('#prev').innerHTML = ''; $('#errf').textContent = friendlyError(err); }
  };

  function desenhar() {
    const validas = validacao.filter(v => !v.erros.length), erros = validacao.filter(v => v.erros.length);
    $('#prev').innerHTML = `
      <h2>Pré-visualização</h2>
      <div class="kpis"><div class="kpi"><b>${validacao.length}</b>linhas</div>
        <div class="kpi ok"><b>${validas.length}</b>válidas</div><div class="kpi ${erros.length ? 'mau' : ''}"><b>${erros.length}</b>com erro</div></div>
      ${ignoradas.length ? `<p class="suave">Colunas ignoradas: ${esc(ignoradas.join(', '))}.</p>` : ''}
      ${erros.length ? `<h2>Linhas com erro (não serão importadas)</h2>` + erros.map(v => `<div class="cartao erro-linha">
        <strong>Linha ${v.linha}${Number.isFinite(v.id) ? ' · ID ' + v.id : ''}${v.nome ? ' · ' + esc(v.nome) : ''}</strong>
        <div>${v.erros.map(esc).join('<br>')}</div></div>`).join('') : ''}
      ${validas.length ? `<details><summary>Ver linhas válidas (${validas.length})</summary>${validas.slice(0, 100).map(v =>
        `<div class="suave">ID ${v.id} · ${esc(v.nome)} · ${esc(v.sup.nome)} · visita ${fmtDate(v.visita)} · média ${fmtNum(v.media)}</div>`).join('')}
        ${validas.length > 100 ? '<div class="suave">… e mais ' + (validas.length - 100) + '</div>' : ''}</details>
      <form id="fi" novalidate><p class="erro" role="alert"></p>
        <button class="btn" type="submit">Importar ${validas.length} linhas válidas para a semana de ${fmtDate(sem)}</button></form>`
        : vazio('Nenhuma linha válida', 'Corrige o ficheiro e carrega-o de novo.')}`;
    const f = $('#fi'); if (!f) return;
    f.addEventListener('submit', ev => { ev.preventDefault(); submeter(f, async () => {
      const r = await executar(validas, sem);
      const nErr = erros.length + r.falhas.length;
      $('#prev').innerHTML = `<h2>Importação concluída</h2>
        <div class="cartao"><dl class="dados">
          <div><dt>Agentes novos</dt><dd>${r.novos}</dd></div><div><dt>Agentes actualizados</dt><dd>${r.actualizados}</dd></div>
          <div><dt>Indicadores gravados</dt><dd>${r.indic}</dd></div><div><dt>Atribuições (novas / actualizadas)</dt><dd>${r.atribNovas} / ${r.atribActualizadas}</dd></div>
          <div><dt>Com erro</dt><dd class="media ${nErr ? 'mau' : 'ok'}">${nErr}</dd></div></dl></div>
        ${r.falhas.length ? '<h2>Falhas ao gravar</h2>' + r.falhas.map(x => `<div class="cartao erro-linha"><strong>ID ${x.id} · ${esc(x.passo)}</strong><div>${esc(x.msg)}</div></div>`).join('') : ''}
        <a class="btn" href="#/atribuicoes?semana=${sem}">Ver atribuições da semana</a>
        <a class="btn sec" href="#/painel?semana=${sem}">Ir para o painel</a>`;
      toast('Importação concluída.'); scrollTo(0, 0); return true;
    }); });
  }
}
