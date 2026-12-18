-- =====================================================================
-- 03_configurar_utilizadores.sql
-- 1) Cria TODOS os utilizadores em Authentication > Users > Add user
--    (2 chefes + os supervisores), com "Auto Confirm User".
-- 2) Edita as listas abaixo (emails reais) e corre.
-- 3) O NOME do supervisor tem de ser o código da folha (Matola 01, Maputo 04...).
-- =====================================================================

-- A) Chefes: role, nome e zona
insert into public.user_roles (user_id, role)
select id, 'chefe' from auth.users
 where email in ('chefe.matola@exemplo.com', 'chefe.maputo@exemplo.com')
on conflict (user_id, role) do nothing;

-- Os chefes não são supervisores: retira o role por defeito
delete from public.user_roles
 where role = 'supervisor'
   and user_id in (select id from auth.users where email in ('chefe.matola@exemplo.com', 'chefe.maputo@exemplo.com'));

update public.profiles set nome = 'Chefe Matola', zona = 'Matola' where email = 'chefe.matola@exemplo.com';
update public.profiles set nome = 'Chefe Maputo', zona = 'Maputo' where email = 'chefe.maputo@exemplo.com';

-- B) Supervisores: nome (código), zona e chefe.  (email, nome, zona, email do chefe)
update public.profiles p
   set nome     = v.nome,
       zona     = v.zona::public.zona_t,
       chefe_id = (select id from public.profiles where email = v.chefe_email)
  from (values
    ('sup.matola01@exemplo.com', 'Matola 01', 'Matola', 'chefe.matola@exemplo.com'),
    ('sup.matola02@exemplo.com', 'Matola 02', 'Matola', 'chefe.matola@exemplo.com'),
    ('sup.matola03@exemplo.com', 'Matola 03', 'Matola', 'chefe.matola@exemplo.com'),
    ('sup.matola04@exemplo.com', 'Matola 04', 'Matola', 'chefe.matola@exemplo.com'),
    ('sup.matola06@exemplo.com', 'Matola 06', 'Matola', 'chefe.matola@exemplo.com'),
    ('sup.maputo04@exemplo.com', 'Maputo 04', 'Maputo', 'chefe.maputo@exemplo.com'),
    ('sup.maputo05@exemplo.com', 'Maputo 05', 'Maputo', 'chefe.maputo@exemplo.com')
    -- ... acrescenta as restantes linhas (mesmo formato, vírgula no fim de cada uma menos a última)
  ) as v(email, nome, zona, chefe_email)
 where p.email = v.email;

-- C) Verificação: supervisores por zona (nenhum deve ficar sem zona ou sem chefe)
select p.nome, p.zona, c.nome as chefe, p.email
  from public.profiles p
  join public.user_roles r on r.user_id = p.id and r.role = 'supervisor'
  left join public.profiles c on c.id = p.chefe_id
 order by p.zona, p.nome;
