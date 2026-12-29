import { entrar, pedirRecuperacao, novaPalavraPasse } from '../auth.js';
import { setView, submeter, toast, $ } from '../ui.js';

export function loginPage(modo = 'entrar', concluir = () => {}) {
  const titulo = { entrar: 'Entrar', recuperar: 'Recuperar palavra-passe', nova: 'Nova palavra-passe' }[modo];
  const corpo = modo === 'entrar'
    ? `<label for="email">Email</label><input id="email" type="email" autocomplete="username" required>
       <label for="pw">Palavra-passe</label><input id="pw" type="password" autocomplete="current-password" required>`
    : modo === 'recuperar'
    ? `<p class="suave">Indica o teu email. Enviamos uma ligação para definires nova palavra-passe.</p>
       <label for="email">Email</label><input id="email" type="email" autocomplete="username" required>`
    : `<label for="pw">Nova palavra-passe (mínimo 8 caracteres)</label>
       <input id="pw" type="password" autocomplete="new-password" minlength="8" required>`;
  setView(`<section class="login"><img src="icon.svg" alt="" width="64" height="64">
    <h1>Plano de Visitas</h1><p class="suave">${titulo}</p>
    <form id="f" novalidate>${corpo}<p class="erro" role="alert"></p><p class="ok-msg" role="status"></p>
      <button class="btn" type="submit">${modo === 'recuperar' ? 'Enviar ligação' : 'Continuar'}</button></form>
    ${modo === 'entrar' ? '<button class="link" id="rec">Esqueci a palavra-passe</button>'
      : modo === 'recuperar' ? '<button class="link" id="vol">Voltar</button>' : ''}</section>`, false);

  $('#rec')?.addEventListener('click', () => loginPage('recuperar', concluir));
  $('#vol')?.addEventListener('click', () => loginPage('entrar', concluir));

  const f = $('#f');
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    submeter(f, async () => {
      const email = $('#email')?.value.trim(), pw = $('#pw')?.value;
      if (modo === 'entrar') {
        if (!email || !pw) throw new Error('Preenche o email e a palavra-passe.');
        await entrar(email, pw); return true;                  // o evento SIGNED_IN trata do resto
      }
      if (modo === 'recuperar') {
        if (!email) throw new Error('Indica o teu email.');
        await pedirRecuperacao(email);
        $('.ok-msg').textContent = 'Se o email existir, vais receber uma ligação em instantes.';
        return false;
      }
      if (!pw || pw.length < 8) throw new Error('A palavra-passe deve ter pelo menos 8 caracteres.');
      await novaPalavraPasse(pw); toast('Palavra-passe actualizada.'); concluir(); return true;
    });
  });
}
