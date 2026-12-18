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

export const obterAgenteSemana = async (id, sup, semana) =>
  ok(await sb.from('vw_agentes_semana').select('*').eq('agente_id', id).eq('supervisor_id', sup).eq('semana', semana).maybeSingle());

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
