// Edge Function: o personal cadastra uma aluna e o login dela é criado aqui.
// A chave de serviço fica no próprio Supabase (variável automática), nunca no app.
import { createClient } from 'jsr:@supabase/supabase-js@2';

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
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ erro: 'nao_autorizado' }, 401);

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // Quem está chamando precisa estar logado e ser o personal
    const { data: quem, error: erroQuem } = await admin.auth.getUser(token);
    if (erroQuem || !quem.user) return json({ erro: 'nao_autorizado' }, 401);

    const { data: perfil } = await admin
      .from('profiles').select('papel').eq('id', quem.user.id).maybeSingle();
    if (perfil?.papel !== 'personal') return json({ erro: 'somente_personal' }, 403);

    const d = await req.json();
    const nome = String(d.nome || '').trim();
    const email = String(d.email || '').trim().toLowerCase();
    const senha = String(d.senha || '');
    if (!nome) return json({ erro: 'nome_obrigatorio' }, 400);
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({ erro: 'email_invalido' }, 400);
    if (senha.length < 8) return json({ erro: 'senha_curta' }, 400);

    // 1) cria o login da aluna
    const { data: novo, error: erroUser } = await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { nome },
    });
    if (erroUser || !novo.user) {
      const dup = /already|registered|exists/i.test(erroUser?.message || '');
      return json({ erro: dup ? 'email_ja_cadastrado' : 'nao_foi_possivel_criar_login' }, 400);
    }

    // 2) cria a ficha da aluna ligada ao login
    const { data: aluna, error: erroAluna } = await admin.from('alunas').insert({
      user_id: novo.user.id,
      nome,
      email,
      telefone: String(d.telefone || ''),
      nasc: d.nasc || null,
      objetivo: String(d.objetivo || ''),
      plano: String(d.plano || 'Mensal'),
      valor: Number(d.valor || 0),
      venc: d.venc || null,
      status: 'Pendente',
      recorrente: !!d.recorrente,
      inicio_ciclo: d.inicio_ciclo || null,
      obs: String(d.obs || ''),
    }).select('id').single();

    if (erroAluna || !aluna) {
      // desfaz o login para não ficar conta órfã
      await admin.auth.admin.deleteUser(novo.user.id);
      return json({ erro: 'nao_foi_possivel_salvar_aluna' }, 400);
    }

    return json({ ok: true, aluna_id: aluna.id });
  } catch (_e) {
    return json({ erro: 'erro_interno' }, 500);
  }
});
