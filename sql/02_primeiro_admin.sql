-- 1) No painel: Authentication > Users > Add user > Create new user
--    (email + palavra-passe, com "Auto Confirm User" marcado).
-- 2) Troca o email abaixo pelo do utilizador criado e corre.
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users
where email = 'O_TEU_EMAIL@exemplo.com'
on conflict (user_id, role) do nothing;

-- o admin não precisa do role 'supervisor' por defeito
delete from public.user_roles where role = 'supervisor'
  and user_id = (select id from auth.users where email = 'O_TEU_EMAIL@exemplo.com');

update public.profiles set nome = 'Administrador' where email = 'O_TEU_EMAIL@exemplo.com';

-- Verificação: deve devolver 1 linha com o role 'admin'
select p.email, r.role
from public.profiles p join public.user_roles r on r.user_id = p.id
where p.email = 'O_TEU_EMAIL@exemplo.com' and r.role = 'admin';
