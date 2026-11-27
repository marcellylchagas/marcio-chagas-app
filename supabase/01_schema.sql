-- =====================================================
-- Márcio Chagas Personal Trainer — esquema do banco
-- Rodar no SQL Editor do projeto marciochagas
-- =====================================================

-- ---------- PERFIS (um por usuário de login) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  papel text not null default 'aluna' check (papel in ('personal','aluna')),
  nome text not null default '',
  criado_em timestamptz not null default now()
);

create or replace function public.is_personal()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and papel = 'personal');
$$;

create or replace function public.minha_aluna_id()
returns bigint language plpgsql stable security definer set search_path = public as $$
begin
  return (select id from public.alunas where user_id = auth.uid() limit 1);
end;
$$;

-- Todo usuário criado no Auth ganha um perfil de aluna por padrão.
-- O personal é promovido manualmente (ver 03_personal.sql).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, papel, nome)
  values (new.id, 'aluna', coalesce(new.raw_user_meta_data->>'nome', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- ALUNAS ----------
create table if not exists public.alunas (
  id bigint generated always as identity primary key,
  user_id uuid unique references auth.users(id) on delete set null,
  nome text not null,
  email text not null default '',
  telefone text not null default '',
  nasc date,
  objetivo text not null default '',
  plano text not null default 'Mensal',
  valor numeric(10,2) not null default 0,
  venc date,
  status text not null default 'Pendente' check (status in ('Pendente','Pago','Atrasado')),
  recorrente boolean not null default false,
  inicio_ciclo date,
  obs text not null default '',
  meta jsonb,
  anamnese jsonb,
  criado_em timestamptz not null default now()
);

-- ---------- TREINOS ----------
create table if not exists public.treino_exercicios (
  id bigint generated always as identity primary key,
  aluna_id bigint not null references public.alunas(id) on delete cascade,
  dia text not null check (dia in ('seg','ter','qua','qui','sex','sab','dom')),
  ordem int not null default 0,
  nome text not null,
  bib_id bigint,
  feito boolean not null default false,
  semanas jsonb not null default '[]'::jsonb  -- [{series, reps, carga} x 4]
);

create table if not exists public.treino_historico (
  id bigint generated always as identity primary key,
  aluna_id bigint not null references public.alunas(id) on delete cascade,
  data date not null default current_date,
  dia text not null,
  semana int not null,
  feitos int not null,
  total int not null,
  itens jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now()
);

create table if not exists public.biblioteca (
  id bigint generated always as identity primary key,
  nome text not null,
  grupo text not null default '',
  youtube text not null default '',
  video_caminho text,
  criado_em timestamptz not null default now()
);

-- ---------- MEDIDAS, FOTOS ----------
create table if not exists public.medidas (
  id bigint generated always as identity primary key,
  aluna_id bigint not null references public.alunas(id) on delete cascade,
  data date not null default current_date,
  dados jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

create table if not exists public.fotos (
  id bigint generated always as identity primary key,
  aluna_id bigint not null references public.alunas(id) on delete cascade,
  data date not null default current_date,
  caminho text not null,
  criado_em timestamptz not null default now()
);

-- ---------- MENSAGENS (histórico completo; conversa = não ocultas) ----------
create table if not exists public.mensagens (
  id bigint generated always as identity primary key,
  aluna_id bigint not null references public.alunas(id) on delete cascade,
  de text not null check (de in ('personal','aluna')),
  texto text not null,
  oculta_conversa boolean not null default false,
  criado_em timestamptz not null default now()
);

-- ---------- AGENDA ----------
create table if not exists public.agenda (
  id bigint generated always as identity primary key,
  aluna_id bigint not null references public.alunas(id) on delete cascade,
  dia text not null,
  hora time not null,
  status text not null default 'Pendente' check (status in ('Pendente','Confirmada','Cancelada')),
  criado_em timestamptz not null default now()
);

-- ---------- NOTIFICAÇÕES (só dentro dos painéis) ----------
create table if not exists public.notificacoes (
  id bigint generated always as identity primary key,
  para text not null check (para in ('personal','aluna')),
  aluna_id bigint references public.alunas(id) on delete cascade,
  texto text not null,
  lida boolean not null default false,
  criado_em timestamptz not null default now()
);

-- =====================================================
-- SEGURANÇA (RLS): cada aluna vê só os próprios dados
-- =====================================================
alter table public.profiles enable row level security;
alter table public.alunas enable row level security;
alter table public.treino_exercicios enable row level security;
alter table public.treino_historico enable row level security;
alter table public.biblioteca enable row level security;
alter table public.medidas enable row level security;
alter table public.fotos enable row level security;
alter table public.mensagens enable row level security;
alter table public.agenda enable row level security;
alter table public.notificacoes enable row level security;

-- profiles
create policy "perfil: ver o próprio ou personal" on public.profiles for select
  using (id = auth.uid() or public.is_personal());

-- alunas: personal faz tudo; aluna só lê a própria ficha (não altera nada)
create policy "alunas: personal tudo" on public.alunas for all
  using (public.is_personal()) with check (public.is_personal());
create policy "alunas: aluna lê a própria" on public.alunas for select
  using (user_id = auth.uid());

-- tabelas ligadas à aluna: personal tudo; aluna só lê as dela
create policy "treino: personal tudo" on public.treino_exercicios for all
  using (public.is_personal()) with check (public.is_personal());
create policy "treino: aluna lê o seu" on public.treino_exercicios for select
  using (aluna_id = public.minha_aluna_id());

create policy "historico: personal tudo" on public.treino_historico for all
  using (public.is_personal()) with check (public.is_personal());
create policy "historico: aluna lê o seu" on public.treino_historico for select
  using (aluna_id = public.minha_aluna_id());

create policy "medidas: personal tudo" on public.medidas for all
  using (public.is_personal()) with check (public.is_personal());
create policy "medidas: aluna lê as suas" on public.medidas for select
  using (aluna_id = public.minha_aluna_id());

create policy "fotos: personal tudo" on public.fotos for all
  using (public.is_personal()) with check (public.is_personal());
create policy "fotos: aluna lê as suas" on public.fotos for select
  using (aluna_id = public.minha_aluna_id());

create policy "agenda: personal tudo" on public.agenda for all
  using (public.is_personal()) with check (public.is_personal());
create policy "agenda: aluna lê a sua" on public.agenda for select
  using (aluna_id = public.minha_aluna_id());

-- biblioteca: personal edita; alunas leem (para ver os vídeos)
create policy "biblioteca: personal tudo" on public.biblioteca for all
  using (public.is_personal()) with check (public.is_personal());
create policy "biblioteca: todos leem" on public.biblioteca for select
  using (auth.uid() is not null);

-- mensagens: personal vê tudo (inclusive ocultas, para o histórico);
-- aluna vê só as não ocultas da própria conversa e só envia mensagens dela
create policy "mensagens: personal tudo" on public.mensagens for all
  using (public.is_personal()) with check (public.is_personal());
create policy "mensagens: aluna lê a conversa" on public.mensagens for select
  using (aluna_id = public.minha_aluna_id() and oculta_conversa = false);
create policy "mensagens: aluna envia" on public.mensagens for insert
  with check (aluna_id = public.minha_aluna_id() and de = 'aluna');

-- notificações
create policy "notif: personal lê as suas" on public.notificacoes for select
  using (para = 'personal' and public.is_personal());
create policy "notif: aluna lê as suas" on public.notificacoes for select
  using (para = 'aluna' and aluna_id = public.minha_aluna_id());
create policy "notif: personal envia para aluna" on public.notificacoes for insert
  with check (public.is_personal() and para = 'aluna');
create policy "notif: aluna avisa personal" on public.notificacoes for insert
  with check (para = 'personal' and aluna_id = public.minha_aluna_id());
create policy "notif: marcar como lida" on public.notificacoes for update
  using (public.is_personal() or aluna_id = public.minha_aluna_id())
  with check (public.is_personal() or aluna_id = public.minha_aluna_id());

-- =====================================================
-- AÇÕES DA ALUNA (feitas no servidor, com as regras do app)
-- =====================================================

-- Marcar/desmarcar um exercício do próprio treino (ela não edita carga, série ou reps)
create or replace function public.marcar_exercicio(p_id bigint, p_feito boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.treino_exercicios
     set feito = p_feito
   where id = p_id and aluna_id = public.minha_aluna_id();
  if not found then raise exception 'exercicio_nao_encontrado'; end if;
end;
$$;

-- Salvar o treino do dia: só com pelo menos 60% dos exercícios marcados
create or replace function public.salvar_treino(p_dia text, p_semana int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_aluna bigint := public.minha_aluna_id();
  v_nome text;
  v_total int;
  v_feitos int;
  v_itens jsonb;
  v_id bigint;
begin
  if v_aluna is null then raise exception 'sem_aluna'; end if;
  if p_semana < 1 or p_semana > 4 then raise exception 'semana_invalida'; end if;

  select count(*), count(*) filter (where feito)
    into v_total, v_feitos
    from public.treino_exercicios
   where aluna_id = v_aluna and dia = p_dia;

  if v_total = 0 then raise exception 'sem_exercicios'; end if;
  if (v_feitos * 100 / v_total) < 60 then raise exception 'minimo_60_porcento'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'nome', nome, 'feito', feito,
           'carga', coalesce(semanas->(p_semana-1)->>'carga', ''))
         order by ordem, id), '[]'::jsonb)
    into v_itens
    from public.treino_exercicios
   where aluna_id = v_aluna and dia = p_dia;

  insert into public.treino_historico (aluna_id, dia, semana, feitos, total, itens)
  values (v_aluna, p_dia, p_semana, v_feitos, v_total, v_itens)
  returning id into v_id;

  update public.treino_exercicios set feito = false
   where aluna_id = v_aluna and dia = p_dia;

  select nome into v_nome from public.alunas where id = v_aluna;
  insert into public.notificacoes (para, aluna_id, texto)
  values ('personal', v_aluna,
    split_part(v_nome, ' ', 1) || ' concluiu o treino (' || v_feitos || ' de ' || v_total || ' exercícios).');

  return v_id;
end;
$$;

-- Aluna informa que pagou (o personal confirma depois, pela integração com a InfinitePay)
create or replace function public.aluna_informa_pagamento()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_aluna public.alunas%rowtype;
begin
  select * into v_aluna from public.alunas where id = public.minha_aluna_id();
  if not found then raise exception 'sem_aluna'; end if;

  if v_aluna.recorrente and v_aluna.venc is not null then
    update public.alunas
       set venc = (v_aluna.venc + interval '1 month')::date, status = 'Pendente'
     where id = v_aluna.id;
  else
    update public.alunas set status = 'Pago' where id = v_aluna.id;
  end if;

  insert into public.notificacoes (para, aluna_id, texto)
  values ('personal', v_aluna.id,
    split_part(v_aluna.nome, ' ', 1) || ' informou que pagou a mensalidade pela InfinitePay.');
end;
$$;

-- Permissões para o app (chave pública + usuário logado)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.profiles, public.alunas to anon;
-- Aluna não tem política de UPDATE em treino_exercicios: ela só marca exercícios pela função marcar_exercicio
grant execute on all functions in schema public to authenticated;

-- Tempo real (atualização automática dos painéis)
alter publication supabase_realtime add table public.mensagens;
alter publication supabase_realtime add table public.notificacoes;
alter publication supabase_realtime add table public.agenda;
alter publication supabase_realtime add table public.alunas;
alter publication supabase_realtime add table public.treino_historico;
