/* ---------- Atualização automática e avisos no celular ---------- */
const AVISOS_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const APP_DO_AVISO = SITE === 'personal' ? 'personal' : 'aluna';
const TINHA_SW_ANTES = AVISOS_OK && !!navigator.serviceWorker.controller;
let recarregouNovaVersao = false;

// Registra o service worker e recarrega a página quando a versão nova assume.
function iniciarAtualizacao(){
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.update().catch(() => {});
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!TINHA_SW_ANTES || recarregouNovaVersao) return;
    recarregouNovaVersao = true;
    location.reload();
  });
}

function avisosPrecisamDeTelaInicial(){
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const emTela = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return ios && !emTela;
}

function botaoAvisosHTML(){
  if (!AVISOS_OK) return '';
  const ativados = Notification.permission === 'granted';
  const ativar = ativados ? '' : `<button class="btn sm" onclick="ativarAvisos()">Ativar avisos no celular</button>`;
  const dica = !ativados && avisosPrecisamDeTelaInicial()
    ? '<small class="muted">No iPhone, adicione o app à Tela de Início antes de ativar.</small>' : '';
  if (SITE === 'personal'){
    return `${ativar}${dica}<button class="btn ghost sm" onclick="avisarNovaAtualizacao()">Avisar atualização</button>`;
  }
  return `${ativar}${dica}`;
}

function chaveParaUint8(base64){
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

async function ativarAvisos(){
  if (!AVISOS_OK) { toast('Este aparelho não aceita avisos.'); return; }
  try {
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted'){ toast('Avisos não ativados. Você pode liberar nas configurações do celular.'); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chaveParaUint8(VAPID_PUBLIC_KEY),
    });
    const dados = sub.toJSON();
    const { data: { session } } = await sb.auth.getSession();
    if (!session){ toast('Entre na sua conta para ativar os avisos.'); return; }
    await sb.from('push_subscriptions').delete().eq('endpoint', dados.endpoint);
    const { error } = await sb.from('push_subscriptions').insert({
      user_id: session.user.id,
      endpoint: dados.endpoint,
      p256dh: dados.keys.p256dh,
      auth: dados.keys.auth,
      app: APP_DO_AVISO,
    });
    if (error) throw error;
    toast('Avisos ativados neste aparelho.');
    render();
  } catch (e) {
    console.error(e);
    toast('Não foi possível ativar os avisos agora.');
  }
}

async function avisarNovaAtualizacao(){
  if (!window.confirm('Enviar aviso de nova atualização para todos os aparelhos que ativaram os avisos?')) return;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session){ toast('Entre no painel para enviar o aviso.'); return; }
    const resposta = await fetch(`${SUPABASE_URL}/functions/v1/enviar-aviso`, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + session.access_token,
        'apikey': SUPABASE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        titulo: 'Márcio Chagas',
        texto: 'Nova atualização do app disponível. Toque para abrir.',
      }),
    });
    const corpo = await resposta.json();
    if (!resposta.ok || !corpo.ok) throw new Error(corpo.erro || 'falha');
    toast(`Aviso enviado para ${corpo.enviados} aparelho(s).`);
  } catch (e) {
    console.error(e);
    toast('Não foi possível enviar o aviso.');
  }
}
