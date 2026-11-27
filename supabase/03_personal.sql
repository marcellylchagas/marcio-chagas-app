-- =====================================================
-- Conta do personal (rodar DEPOIS de criar o login)
-- 1) No Supabase: Authentication > Users > Add user > Create new user
--    (informe o e-mail e a senha do personal e marque "Auto Confirm User").
-- 2) Troque o e-mail abaixo pelo e-mail desse login e rode este comando.
-- =====================================================
update public.profiles
   set papel = 'personal'
 where id = (select id from auth.users where email = 'SEU_EMAIL_AQUI@exemplo.com');

-- Conferir:
select p.id, u.email, p.papel
  from public.profiles p join auth.users u on u.id = p.id
 order by u.email;
