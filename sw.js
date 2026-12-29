// Cache mínimo dos ficheiros estáticos. Nunca toca em pedidos ao Supabase (outra origem).
const V = 'pv-v5';
const FICHEIROS = ['./', 'index.html', 'manifest.json', 'icon.svg', 'css/styles.css',
  'js/main.js', 'js/supabase.js', 'js/auth.js', 'js/router.js', 'js/ui.js', 'js/data.js', 'js/importar.js', 'js/foto.js',
  'js/pages/login.js', 'js/pages/agentes.js', 'js/pages/agente.js', 'js/pages/visita.js',
  'js/pages/painel.js', 'js/pages/atribuicoes.js', 'js/pages/importar.js'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(V).then(c => c.addAll(FICHEIROS)).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

// Rede primeiro (apanha sempre a versão nova); cache só como reserva.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
