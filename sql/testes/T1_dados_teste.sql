-- OPCIONAL. Dados fictícios (@teste.invalid, agentes 900001-900004). Apaga-se com T4.
-- Corre depois do 01_schema.sql.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
 ('a0a0a0a0-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated',
  'sup.a@teste.invalid','',now(),'{"provider":"email","providers":["email"]}','{"nome":"TESTE Supervisor A"}',now(),now()),
 ('b0b0b0b0-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated',
  'sup.b@teste.invalid','',now(),'{"provider":"email","providers":["email"]}','{"nome":"TESTE Supervisor B"}',now(),now()),
 ('c0c0c0c0-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated',
  'chefe@teste.invalid','',now(),'{"provider":"email","providers":["email"]}','{"nome":"TESTE Chefe Matola"}',now(),now())
on conflict (id) do nothing;

update public.profiles set zona = 'Matola' where email like '%@teste.invalid';
update public.profiles set chefe_id = 'c0c0c0c0-0000-0000-0000-000000000003'
 where id in ('a0a0a0a0-0000-0000-0000-000000000001','b0b0b0b0-0000-0000-0000-000000000002');
delete from public.user_roles where user_id = 'c0c0c0c0-0000-0000-0000-000000000003' and role = 'supervisor';
insert into public.user_roles (user_id, role)
values ('c0c0c0c0-0000-0000-0000-000000000003','chefe') on conflict do nothing;

insert into public.agentes (id, nome, tipo_agente, data_entrada, zona) values
 (900001,'TESTE Agente 1','Agente','2025-01-10','Matola'),
 (900002,'TESTE Agente 2','Agente','2025-02-10','Matola'),
 (900003,'TESTE Agente 3','Agente','2025-03-10','Matola'),
 (900004,'TESTE Agente 4','Agente','2025-04-10','Maputo')
on conflict (id) do nothing;

insert into public.indicadores_semanais (agente_id, semana, actividade, vendas, media) values
 (900001, date_trunc('week', current_date)::date, 12, 8000, 650),
 (900002, date_trunc('week', current_date)::date, 15, 11000, 720),
 (900003, date_trunc('week', current_date)::date, 9,  5000, 400),
 (900004, date_trunc('week', current_date)::date, 20, 15000, 800)
on conflict do nothing;

insert into public.atribuicoes (agente_id, supervisor_id, semana, data_visita_planeada) values
 (900001,'a0a0a0a0-0000-0000-0000-000000000001', date_trunc('week', current_date)::date, current_date),
 (900002,'a0a0a0a0-0000-0000-0000-000000000001', date_trunc('week', current_date)::date, current_date + 1),
 (900003,'b0b0b0b0-0000-0000-0000-000000000002', date_trunc('week', current_date)::date, current_date)
on conflict do nothing;

insert into public.visitas (atribuicao_id, agente_id, supervisor_id, data_visita, situacao_observada, decisao)
select id, agente_id, supervisor_id, current_date, 'TESTE situação', 'Manter acompanhamento'
from public.atribuicoes where agente_id in (900001, 900003);
