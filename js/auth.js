import { sb } from './supabase.js';

export const sessao = { user: null, profile: null, roles: [] };
export const temRole = r => sessao.roles.includes(r);

export async function carregarSessao() {
  const { data: { session } } = await sb.auth.getSession();
  sessao.user = session?.user ?? null; sessao.profile = null; sessao.roles = [];
  if (!sessao.user) return sessao;
  // Conta desactivada: o RLS devolve 0 linhas em profiles (profile fica null)
  const [p, r] = await Promise.all([
    sb.from('profiles').select('*').eq('id', sessao.user.id).maybeSingle(),
    sb.from('user_roles').select('role').eq('user_id', sessao.user.id),
  ]);
  if (p.error) throw p.error;
  if (r.error) throw r.error;
  sessao.profile = p.data; sessao.roles = (r.data || []).map(x => x.role);
  return sessao;
}

export async function entrar(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export const sair = () => sb.auth.signOut();

export async function pedirRecuperacao(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw error;
}
export async function novaPalavraPasse(password) {
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
}
