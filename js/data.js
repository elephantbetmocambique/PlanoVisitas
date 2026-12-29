import { sb } from './supabase.js';

const ok = ({ data, error }) => { if (error) throw error; return data; };

export async function getConfig() {
  const rows = ok(await sb.from('config').select('chave,valor'));
  const c = Object.fromEntries(rows.map(r => [r.chave, r.valor]));
  return { meta: Number(c.meta_media ?? 700), opcoes: Array.isArray(c.opcoes_decisao) ? c.opcoes_decisao : [] };
}

export const listarAgentesSemana = async (sup, semana) =>
  ok(await sb.from('vw_agentes_semana').select('*').eq('supervisor_id', sup).eq('semana', semana)
    .order('data_visita_planeada', { ascending: true, nullsFirst: false }).order('nome'));

export const obterAgenteSemana = async (id, sup, semana) => {
  let q = sb.from('vw_agentes_semana').select('*').eq('agente_id', id).eq('semana', semana);
  if (sup) q = q.eq('supervisor_id', sup);           // sup = null: qualquer supervisor (chefe/admin)
  return ok(await q.maybeSingle());
};

export const obterAgente = async id =>
  ok(await sb.from('agentes').select('*').eq('id', id).maybeSingle());

export const obterIndicadores = async (id, semana) =>
  ok(await sb.from('indicadores_semanais').select('*').eq('agente_id', id).eq('semana', semana).maybeSingle());

export const listarVisitas = async agenteId =>
  ok(await sb.from('visitas').select('*').eq('agente_id', agenteId)
    .order('data_visita', { ascending: false }).order('criado_em', { ascending: false }));

export const obterVisita = async id =>
  ok(await sb.from('visitas').select('*').eq('id', id).maybeSingle());

export const criarVisita = async v => ok(await sb.from('visitas').insert(v).select().single());
export const editarVisita = async (id, v) => ok(await sb.from('visitas').update(v).eq('id', id).select().single());

// ---------- Chefe / Admin ----------
// Lê todas as páginas (o servidor limita a 1000 linhas por pedido)
async function todos(fn) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const d = ok(await fn().range(i, i + 999));
    out.push(...d); if (d.length < 1000) break;
  }
  return out;
}
export async function listarSupervisores() {
  const [p, r] = await Promise.all([
    sb.from('profiles').select('id,nome,zona,activo'),
    sb.from('user_roles').select('user_id').eq('role', 'supervisor')]);
  const ids = new Set(ok(r).map(x => x.user_id));
  return ok(p).filter(x => ids.has(x.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true }));
}
export const listarAgentes = () =>
  todos(() => sb.from('agentes').select('id,nome,tipo_agente,data_entrada,zona,activo').order('id'));
export const listarSemanaGeral = sem =>
  todos(() => sb.from('vw_agentes_semana').select('*').eq('semana', sem).order('atribuicao_id'));
export const atribuicoesSemana = sem =>
  todos(() => sb.from('atribuicoes').select('id,agente_id,supervisor_id,data_visita_planeada').eq('semana', sem).order('id'));
export async function upsertLote(tabela, linhas, conflito) {
  const { error } = await sb.from(tabela).upsert(linhas, { onConflict: conflito });
  if (error) throw error;
}

// ---------- Fotos das visitas ----------
const BUCKET = 'visitas-fotos';
export async function anexarFoto(visita, blob) {
  const path = `${visita.supervisor_id}/${visita.id}-${Date.now()}.jpg`;
  const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '3600' });
  if (up.error) throw up.error;
  return ok(await sb.from('visitas').update({ foto_path: path }).eq('id', visita.id).select().single());
}
// Endereços temporários (1 hora) das fotos privadas: { caminho: url }
export async function urlsFotos(paths) {
  const lista = [...new Set(paths.filter(Boolean))];
  if (!lista.length) return {};
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(lista, 3600);
  if (error) throw error;
  return Object.fromEntries(data.filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
}
