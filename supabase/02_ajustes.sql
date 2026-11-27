-- =====================================================
-- Ajustes do esquema (rodar depois do 01_schema.sql)
-- =====================================================

-- Vencimento no formato dd/mm, como o app exibe
alter table public.alunas alter column venc type text using to_char(venc, 'DD/MM');

-- Descrição dos exercícios da biblioteca
alter table public.biblioteca add column if not exists descricao text not null default '';

-- Pagamento informado pela aluna (renova o vencimento se a mensalidade for automática)
create or replace function public.aluna_informa_pagamento()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_aluna public.alunas%rowtype;
  v_novo date;
begin
  select * into v_aluna from public.alunas where id = public.minha_aluna_id();
  if not found then raise exception 'sem_aluna'; end if;

  if v_aluna.recorrente and v_aluna.venc ~ '^\d{2}/\d{2}$' then
    v_novo := (make_date(extract(year from current_date)::int,
                         split_part(v_aluna.venc, '/', 2)::int,
                         split_part(v_aluna.venc, '/', 1)::int) + interval '1 month')::date;
    update public.alunas set venc = to_char(v_novo, 'DD/MM'), status = 'Pendente' where id = v_aluna.id;
  else
    update public.alunas set status = 'Pago' where id = v_aluna.id;
  end if;

  insert into public.notificacoes (para, aluna_id, texto)
  values ('personal', v_aluna.id,
    split_part(v_aluna.nome, ' ', 1) || ' informou que pagou a mensalidade pela InfinitePay.');
end;
$$;

-- Salvar treino: recebe os exercícios que a aluna marcou e aplica a regra de 60%
drop function if exists public.salvar_treino(text, int);
create or replace function public.salvar_treino(p_dia text, p_semana int, p_marcados bigint[])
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

  update public.treino_exercicios
     set feito = (id = any(coalesce(p_marcados, '{}'::bigint[])))
   where aluna_id = v_aluna and dia = p_dia;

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

grant execute on all functions in schema public to authenticated;
