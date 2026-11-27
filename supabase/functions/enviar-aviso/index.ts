// Edge Function: o personal envia um aviso de nova atualização para os aparelhos que ativaram notificações.
// Só entra quem é personal (profiles.papel = 'personal'). As chaves ficam nos segredos do Supabase.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'metodo_nao_permitido' }, 405);

  try {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /i, '');
    if (!token) return json({ erro: 'nao_autorizado' }, 401);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: quem, error: erroQuem } = await admin.auth.getUser(token);
    if (erroQuem || !quem?.user) return json({ erro: 'nao_autorizado' }, 401);

    const { data: perfil } = await admin.from('profiles').select('papel').eq('id', quem.user.id).single();
    if (perfil?.papel !== 'personal') return json({ erro: 'somente_personal' }, 403);

    const corpo = await req.json();
    const titulo = String(corpo.titulo || 'Márcio Chagas').slice(0, 80);
    const texto = String(corpo.texto || 'Nova atualização disponível. Toque para abrir.').slice(0, 200);
    const app = corpo.app === 'aluna' || corpo.app === 'personal' ? corpo.app : null;

    webpush.setVapidDetails(
      'mailto:mlchagas22@gmail.com',
      Deno.env.get('VAPID_PUBLIC_KEY')!,
      Deno.env.get('VAPID_PRIVATE_KEY')!,
    );

    let consulta = admin.from('push_subscriptions').select('id, endpoint, p256dh, auth');
    if (app) consulta = consulta.eq('app', app);
    const { data: aparelhos, error: erroLista } = await consulta;
    if (erroLista) return json({ erro: 'falha_lista' }, 500);

    let enviados = 0;
    const expirados: number[] = [];
    const payload = JSON.stringify({ titulo, texto, url: './' });
    for (const a of aparelhos || []) {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, payload);
        enviados++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) expirados.push(a.id);
      }
    }
    if (expirados.length) await admin.from('push_subscriptions').delete().in('id', expirados);

    return json({ ok: true, enviados, removidos: expirados.length });
  } catch (e) {
    console.error(e);
    return json({ erro: 'falha_interna' }, 500);
  }
});
