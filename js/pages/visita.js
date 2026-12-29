import { sessao } from '../auth.js';
import { obterAgente, obterAgenteSemana, obterVisita, criarVisita, editarVisita, getConfig, anexarFoto, urlsFotos } from '../data.js';
import { prepararFoto } from '../foto.js';
import { setView, submeter, toast, $, esc, hoje, fmtDate, skeleton, vazio, erroBloco, semanaDe, friendlyError } from '../ui.js';
import { ir } from '../router.js';

const AVISO_FOTO = 'Visita guardada, mas a foto não foi enviada. Abre a visita, carrega em Editar e tenta de novo (24 h).';

function formulario({ titulo, agente, visita, opcoes, aoGuardar, voltar, fotoUrl }) {
  const dec = visita?.decisao ?? '';
  const outra = dec && !opcoes.includes(dec);
  let foto = null, urlLocal = null;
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
      <label for="foto">${fotoUrl ? 'Substituir a foto (opcional)' : 'Foto da visita (opcional)'}</label>
      <input id="foto" type="file" accept="image/*">
      <div class="fprev" id="fprev">${fotoUrl ? `<img class="foto" src="${esc(fotoUrl)}" alt="Foto actual da visita">` : ''}</div>
      <p class="suave" id="finfo"></p>
      <p class="erro" role="alert"></p>
      <button class="btn" type="submit">Guardar visita</button>
    </form>`);
  $('#dec').onchange = e => { $('#bo').hidden = e.target.value !== '__outra'; };

  $('#foto').onchange = async e => {
    const f = e.target.files[0]; foto = null;
    if (urlLocal) { URL.revokeObjectURL(urlLocal); urlLocal = null; }
    $('#fprev').innerHTML = fotoUrl ? `<img class="foto" src="${esc(fotoUrl)}" alt="Foto actual da visita">` : '';
    $('#finfo').textContent = '';
    if (!f) return;
    $('#finfo').textContent = 'A preparar a foto…';
    try {
      foto = await prepararFoto(f); urlLocal = URL.createObjectURL(foto);
      $('#fprev').innerHTML = `<img class="foto" src="${urlLocal}" alt="Pré-visualização da nova foto">`;
      $('#finfo').textContent = `Foto pronta (${Math.max(1, Math.round(foto.size / 1024))} KB). Será enviada ao guardar.`;
    } catch (err) { console.error(err); e.target.value = ''; $('#finfo').textContent = friendlyError(err); }
  };

  const f = $('#f');
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    submeter(f, async () => {
      if ($('#finfo').textContent === 'A preparar a foto…') throw new Error('Espera um instante: a foto ainda está a ser preparada.');
      const data = $('#data').value, sit = $('#sit').value.trim();
      const d = $('#dec').value === '__outra' ? $('#outra').value.trim() : $('#dec').value;
      if (!data) throw new Error('Indica a data da visita.');
      if (data > hoje()) throw new Error('A data da visita não pode ser futura.');
      if (!sit) throw new Error('Descreve a situação observada.');
      if (!d) throw new Error('Escolhe ou descreve a decisão.');
      const r = await aoGuardar({ data_visita: data, situacao_observada: sit, decisao: d }, foto);
      if (r?.aviso) toast(r.aviso, 'erro', 7000); else toast('Visita guardada com sucesso.');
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
      aoGuardar: async (v, foto) => {
        const criada = await criarVisita({ ...v, atribuicao_id: ass.atribuicao_id, agente_id: ag.id, supervisor_id: sup });
        let aviso = null;
        if (foto) { try { await anexarFoto(criada, foto); } catch (e) { console.error(e); aviso = AVISO_FOTO; } }
        ir(voltar); return { aviso };
      },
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
    const [ag, cfg, urls] = await Promise.all([obterAgente(v.agente_id), getConfig(), urlsFotos([v.foto_path]).catch(() => ({}))]);
    formulario({
      titulo: 'Editar visita', agente: ag, visita: v, opcoes: cfg.opcoes, voltar, fotoUrl: urls[v.foto_path] || null,
      aoGuardar: async (x, foto) => {
        const editada = await editarVisita(id, x);
        let aviso = null;
        if (foto) { try { await anexarFoto(editada, foto); } catch (e) { console.error(e); aviso = AVISO_FOTO; } }
        ir(voltar); return { aviso };
      },
    });
  } catch (e) { console.error(e); setView(erroBloco(e)); }
}
