// Service worker: atualização automática do app e avisos no celular.
// Sempre tenta a versão nova na internet primeiro; se estiver sem conexão, usa a copia guardada.
const CACHE = 'marcio-chagas-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const chaves = await caches.keys();
    await Promise.all(chaves.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Só guarda os arquivos do próprio app; o restante (Supabase, fontes, CDN) passa direto.
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const resposta = await fetch(req, { cache: 'no-store' });
      if (resposta.ok) {
        const copia = resposta.clone();
        caches.open(CACHE).then(c => c.put(req, copia));
      }
      return resposta;
    } catch (_) {
      const guardada = await caches.match(req);
      if (guardada) return guardada;
      throw _;
    }
  })());
});

self.addEventListener('push', (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch (_) { dados = { texto: event.data && event.data.text() }; }
  const titulo = dados.titulo || 'Márcio Chagas';
  const opcoes = {
    body: dados.texto || 'Toque para abrir.',
    icon: dados.icone || 'logo.png',
    badge: dados.icone || 'logo.png',
    data: { url: dados.url || './' },
  };
  event.waitUntil(self.registration.showNotification(titulo, opcoes));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const janela of abertas) {
      if ('focus' in janela) return janela.focus();
    }
    return self.clients.openWindow(destino);
  })());
});
