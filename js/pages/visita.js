import { sessao } from '../auth.js';
import { obterAgente, obterAgenteSemana, obterVisita, criarVisita, editarVisita, getConfig } from '../data.js';
import { setView, submeter, toast, $, esc, hoje, fmtDate, skeleton, vazio, erroBloco, semanaDe } from '../ui.js';
import { ir } from '../router.js';

function formulario({ titulo, agente, visita, opcoes, aoGuardar, voltar }) {
  const dec = visita?.decisao ?? '';
  const outra = dec && !opcoes.includes(dec);
  setView(`<a href="${voltar}">‹ Cancelar</a>
    <h1>${esc(titulo)}</h1><p class="suave">${esc(agente.nome)} · ID ${agente.id}</p>
    <form id="f" novalidate>
      <label for="data">Data da visita</label>
      <input id="data" type="date" required max="${hoje()}" value="${visita?.data_visita ?? hoje()}">
      <label for="sit">Situação observada</label>
      <textarea id="sit" required>${esc(visita?.situacao_observada ?? '')}</textarea>
      <label for="dec">Decisão</label>
      <select id="dec" required><option value="">Escolhe…</option>
        ${opcoes.map(o => `<option ${o === dec ? 'selected' : ''}>${esc(o)}</option>`).join('')}
        <option value="__outra" ${outra ? 'selected' : ''}>Outra…</option></select>
      <div id="bo" ${outra ? '' : 'hidden'}><label for="outra">Descreve a decisão</label>
        <input id="outra" type="text" value="${outra ? esc(dec) : ''}"></div>
      <p class="erro" role="alert"></p>
      <button class="btn" type="submit">Guardar visita</button>
    </form>`);
  $('#dec').onchange = e => { $('#bo').hidden = e.target.value !== '__outra'; };
  const f = $('#f');
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    submeter(f, async () => {
      const data = $('#data').value, sit = $('#sit').value.trim();
      const d = $('#dec').value === '__outra' ? $('#outra').value.trim() : $('#dec').value;
      if (!data) throw new Error('Indica a data da visita.');
      if (data > hoje()) throw new Error('A data da visita não pode ser futura.');
      if (!sit) throw new Error('Descreve a situação observada.');
      if (!d) throw new Error('Escolhe ou descreve a decisão.');
      await aoGuardar({ data_visita: data, situacao_observada: sit, decisao: d });
      toast('Visita guardada com sucesso.');
      return true;
    });
  });
}

export async function visitaNova({ id, query }) {
  const sem = semanaDe(query), voltar = `#/agente/${id}?semana=${sem}`;
  setView(skeleton(2));
  try {
    const sup = sessao.user.id;
    const [ag, ass, cfg] = await Promise.all([obterAgente(id), obterAgenteSemana(id, sup, sem), getConfig()]);
    if (!ag || !ass) { setView(`<a href="${voltar}">‹ Voltar</a>` + vazio('Não é possível registar a visita', 'Este agente não está atribuído a ti nesta semana.')); return; }
    formulario({
      titulo: 'Registar visita', agente: ag, opcoes: cfg.opcoes, voltar,
      aoGuardar: async v => { await criarVisita({ ...v, atribuicao_id: ass.atribuicao_id, agente_id: ag.id, supervisor_id: sup }); ir(voltar); },
    });
  } catch (e) { console.error(e); setView(erroBloco(e)); }
}

export async function visitaEditar({ id }) {
  setView(skeleton(2));
  try {
    const v = await obterVisita(id);
    if (!v || v.supervisor_id !== sessao.user.id) { setView(vazio('Visita não encontrada', 'Só podes editar as tuas visitas.') + '<a class="btn sec" href="#/agentes">Voltar</a>'); return; }
    const voltar = `#/agente/${v.agente_id}`;
    if (Date.now() - new Date(v.criado_em).getTime() > 24 * 3600 * 1000) {
      setView(`<a href="${voltar}">‹ Voltar</a>` + vazio('Edição já não disponível', `A visita de ${fmtDate(v.data_visita)} só podia ser editada nas primeiras 24 horas.`)); return;
    }
    const [ag, cfg] = await Promise.all([obterAgente(v.agente_id), getConfig()]);
    formulario({
      titulo: 'Editar visita', agente: ag, visita: v, opcoes: cfg.opcoes, voltar,
      aoGuardar: async x => { await editarVisita(id, x); ir(voltar); },
    });
  } catch (e) { console.error(e); setView(erroBloco(e)); }
}
