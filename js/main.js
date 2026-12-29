import { sb } from './supabase.js';
import { carregarSessao, sessao, sair, temRole } from './auth.js';
import { iniciar, definirGuarda, definirInicio, rota, resolver } from './router.js';
import { setView, montarNav, esc, friendlyError } from './ui.js';
import { loginPage } from './pages/login.js';
import { agentesPage } from './pages/agentes.js';
import { agentePage } from './pages/agente.js';
import { visitaNova, visitaEditar } from './pages/visita.js';
import { painelPage } from './pages/painel.js';
import { atribuicoesPage } from './pages/atribuicoes.js';
import { importarPage } from './pages/importar.js';

let recuperacao = false;

// Subscrever logo no início, para não perder o evento de recuperação de palavra-passe.
sb.auth.onAuthStateChange(ev => {
  if (ev === 'PASSWORD_RECOVERY') recuperacao = true;
  if (!['SIGNED_IN', 'SIGNED_OUT', 'PASSWORD_RECOVERY'].includes(ev)) return;
  setTimeout(async () => {                       // fora do callback (evita bloqueios do supabase-js)
    const antes = sessao.user?.id;
    try { await carregarSessao(); } catch (e) { console.error(e); }
    if (sessao.user?.id !== antes) history.replaceState(null, '', location.pathname);   // esquece a rota da sessão anterior
    if (sessao.user?.id !== antes || recuperacao) resolver();
  }, 0);
});

definirGuarda(async () => {
  if (recuperacao) { loginPage('nova', () => { recuperacao = false; location.hash = '#/agentes'; resolver(); }); return false; }
  if (!sessao.user) { loginPage('entrar'); return false; }
  if (!sessao.profile) {
    setView(`<div class="vazio"><strong>Conta desactivada</strong>Contacta o teu chefe ou o administrador.</div>
      <button class="btn sec" id="s">Sair</button>`, false);
    document.getElementById('s').onclick = () => sair();
    return false;
  }
  const gestor = temRole('chefe') || temRole('admin');
  definirInicio(gestor ? '/painel' : '/agentes');
  const caminho = location.hash.slice(1).split('?')[0];
  if (!gestor && ['/painel', '/atribuicoes', '/importar'].includes(caminho)) { location.replace('#/agentes'); return false; }
  montarNav();
  return true;
});

rota('/agentes', agentesPage);
rota('/painel', painelPage);
rota('/atribuicoes', atribuicoesPage);
rota('/importar', importarPage);
rota('/agente/:id', agentePage);
rota('/visita/nova/:id', visitaNova);
rota('/visita/editar/:id', visitaEditar);

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.warn);
  try { await carregarSessao(); }
  catch (e) { setView(`<div class="erro-bloco" role="alert">${esc(friendlyError(e))}</div>`, false); return; }
  if (location.search) history.replaceState(null, '', location.pathname + location.hash); // limpa ?code=
  iniciar();
})();
