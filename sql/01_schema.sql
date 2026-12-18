-- =====================================================================
-- PLANO DE VISITAS · 01_schema.sql  (versão final, já inclui os ajustes)
-- Cola tudo no SQL Editor do Supabase e carrega em "Run".
-- Idempotente: pode ser executado mais de uma vez.
-- ATENÇÃO: apaga e recria TODAS as políticas do schema public (projecto novo).
-- =====================================================================

-- ---------------------------------------------------------------
-- 1. TIPOS
-- ---------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin','chefe','supervisor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.zona_t as enum ('Matola','Maputo');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------
-- 2. TABELAS
-- ---------------------------------------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  nome           text not null,
  email          text,
  zona           public.zona_t,
  chefe_id       uuid references public.profiles(id) on delete set null,
  activo         boolean not null default true,
  criado_em      timestamptz not null default now(),
  actualizado_em timestamptz not null default now()
);

-- Roles em tabela SEPARADA (evita escalada de privilégios)
create table if not exists public.user_roles (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role    public.app_role not null,
  unique (user_id, role)
);

-- id = ID do sistema da empresa (não autogerado)
create table if not exists public.agentes (
  id                 bigint primary key,
  nome               text not null,
  tipo_agente        text,
  outras_actividades text,
  data_entrada       date,
  zona               public.zona_t,
  activo             boolean not null default true,
  criado_em          timestamptz not null default now(),
  actualizado_em     timestamptz not null default now()
);

create table if not exists public.atribuicoes (
  id                    uuid primary key default gen_random_uuid(),
  agente_id             bigint not null references public.agentes(id),
  supervisor_id         uuid not null references public.profiles(id),
  semana                date not null,   -- segunda-feira da semana
  data_visita_planeada  date,
  criado_por            uuid default auth.uid() references public.profiles(id) on delete set null,
  criado_em             timestamptz not null default now(),
  actualizado_em        timestamptz not null default now(),
  constraint atribuicoes_semana_segunda check (extract(isodow from semana) = 1),
  constraint atribuicoes_agente_semana_uk unique (agente_id, semana)
);

-- Histórico semanal: nunca se sobrescreve a semana anterior
create table if not exists public.indicadores_semanais (
  id        uuid primary key default gen_random_uuid(),
  agente_id bigint not null references public.agentes(id),
  semana    date not null,
  actividade int,
  vendas    numeric(14,2),
  media     numeric(12,2),
  criado_em timestamptz not null default now(),
  constraint indicadores_semana_segunda check (extract(isodow from semana) = 1),
  constraint indicadores_agente_semana_uk unique (agente_id, semana)
);

create table if not exists public.visitas (
  id                 uuid primary key default gen_random_uuid(),
  atribuicao_id      uuid not null references public.atribuicoes(id),
  agente_id          bigint not null references public.agentes(id),
  supervisor_id      uuid not null references public.profiles(id),
  supervisor_nome    text,   -- preenchido por trigger (o supervisor não lê perfis de outros)
  data_visita        date not null,
  situacao_observada text not null check (length(btrim(situacao_observada)) > 0),
  decisao            text not null check (length(btrim(decisao)) > 0),
  criado_em          timestamptz not null default now(),
  actualizado_em     timestamptz not null default now()
);
alter table public.visitas add column if not exists supervisor_nome text;

create table if not exists public.revisoes_semanais (
  id                uuid primary key default gen_random_uuid(),
  agente_id         bigint not null references public.agentes(id),
  semana            date not null,
  media_na_revisao  numeric(12,2) not null,
  supervisor_id     uuid not null references public.profiles(id),
  criado_em         timestamptz not null default now(),
  actualizado_em    timestamptz not null default now(),
  constraint revisoes_semana_segunda check (extract(isodow from semana) = 1),
  constraint revisoes_agente_semana_uk unique (agente_id, semana)
);

create table if not exists public.config (
  chave          text primary key,
  valor          jsonb not null,
  actualizado_em timestamptz not null default now()
);

create table if not exists public.auditoria (
  id           bigserial primary key,
  tabela       text,
  registo_id   text,
  accao        text,
  valor_antigo jsonb,
  valor_novo   jsonb,
  utilizador_id uuid,
  data         timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- 3. ÍNDICES
-- ---------------------------------------------------------------
create index if not exists idx_profiles_zona          on public.profiles (zona);
create index if not exists idx_profiles_chefe         on public.profiles (chefe_id);
-- Nomes de perfil únicos (ignora maiúsculas e espaços): a importação encontra sempre 1 supervisor
create unique index if not exists ux_profiles_nome_norm on public.profiles (lower(btrim(nome)));
create index if not exists idx_agentes_zona           on public.agentes (zona);
create index if not exists idx_atrib_agente           on public.atribuicoes (agente_id);
create index if not exists idx_atrib_supervisor       on public.atribuicoes (supervisor_id);
create index if not exists idx_atrib_semana           on public.atribuicoes (semana);
create index if not exists idx_indic_agente           on public.indicadores_semanais (agente_id);
create index if not exists idx_indic_semana           on public.indicadores_semanais (semana);
create index if not exists idx_visitas_agente         on public.visitas (agente_id);
create index if not exists idx_visitas_supervisor     on public.visitas (supervisor_id);
create index if not exists idx_visitas_atribuicao     on public.visitas (atribuicao_id);
create index if not exists idx_visitas_data           on public.visitas (data_visita);
create index if not exists idx_revisoes_agente        on public.revisoes_semanais (agente_id);
create index if not exists idx_revisoes_supervisor    on public.revisoes_semanais (supervisor_id);
create index if not exists idx_revisoes_semana        on public.revisoes_semanais (semana);
create index if not exists idx_auditoria_tabela_reg   on public.auditoria (tabela, registo_id);

-- ---------------------------------------------------------------
-- 4. FUNÇÕES AUXILIARES (SECURITY DEFINER: evitam recursão de RLS)
-- ---------------------------------------------------------------
create or replace function public.has_role(_user uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user and role = _role)
$$;

create or replace function public.minha_zona()
returns public.zona_t language sql stable security definer set search_path = public as $$
  select zona from public.profiles where id = auth.uid()
$$;

-- profiles.activo = false => bloqueio total
create or replace function public.usuario_activo()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select activo from public.profiles where id = auth.uid()), false)
$$;

-- true se o autenticado é chefe e o supervisor _sup é da zona dele
create or replace function public.supervisor_na_minha_zona(_sup uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'chefe')
     and public.has_role(_sup, 'supervisor')
     and exists (select 1 from public.profiles p
                  where p.id = _sup and p.zona is not null
                    and p.zona = public.minha_zona())
$$;

-- true se o autenticado é chefe e o agente é da zona dele (ou de um supervisor da zona)
create or replace function public.agente_na_minha_zona(_ag bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'chefe') and (
    exists (select 1 from public.agentes g
             where g.id = _ag and g.zona is not null and g.zona = public.minha_zona())
    or exists (select 1 from public.atribuicoes a
                where a.agente_id = _ag and public.supervisor_na_minha_zona(a.supervisor_id))
  )
$$;

-- true se o agente está atribuído a um supervisor da zona do chefe autenticado
create or replace function public.agente_atribuido_a_zona(_ag bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'chefe')
     and exists (select 1 from public.atribuicoes a
                  where a.agente_id = _ag and public.supervisor_na_minha_zona(a.supervisor_id))
$$;

-- true se o agente foi atribuído (alguma vez) ao supervisor autenticado
create or replace function public.sou_supervisor_do_agente(_ag bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.atribuicoes a
                  where a.agente_id = _ag and a.supervisor_id = auth.uid())
$$;

create or replace function public.tem_atribuicao(_ag bigint, _semana date, _sup uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.atribuicoes a
                  where a.agente_id = _ag and a.semana = _semana and a.supervisor_id = _sup)
$$;

create or replace function public.atribuicao_valida(_atrib uuid, _ag bigint, _sup uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.atribuicoes a
                  where a.id = _atrib and a.agente_id = _ag and a.supervisor_id = _sup)
$$;

-- ---------------------------------------------------------------
-- 5. FUNÇÕES DE TRIGGER
-- ---------------------------------------------------------------
-- 5.1 Novo utilizador => perfil + role 'supervisor'
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nome, email)
  values (new.id,
          coalesce(nullif(btrim(new.raw_user_meta_data->>'nome'), ''), new.email),
          new.email)
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'supervisor')
  on conflict (user_id, role) do nothing;
  return new;
end $$;

-- 5.2 actualizado_em automático
create or replace function public.set_actualizado_em()
returns trigger language plpgsql as $$
begin
  new.actualizado_em := now();
  return new;
end $$;

-- 5.3 Só o admin altera zona/chefe/activo/email/id do perfil (o resto: só o nome)
create or replace function public.proteger_perfil()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.zona is distinct from old.zona
       or new.chefe_id is distinct from old.chefe_id
       or new.activo is distinct from old.activo then
      raise exception 'Só o administrador pode alterar este campo do perfil.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- 5.4 Visitas: supervisor só edita nas primeiras 24h e não muda as chaves
create or replace function public.proteger_visita_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    if new.atribuicao_id <> old.atribuicao_id
       or new.agente_id <> old.agente_id
       or new.supervisor_id <> old.supervisor_id
       or new.criado_em <> old.criado_em then
      raise exception 'Não é permitido alterar a atribuição, o agente ou o supervisor de uma visita.' using errcode = '42501';
    end if;
    if now() - old.criado_em > interval '24 hours' then
      raise exception 'Só é possível editar uma visita nas primeiras 24 horas.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- 5.5 Ninguém apaga visitas (preserva o histórico)
create or replace function public.impedir_delete_visitas()
returns trigger language plpgsql as $$
begin
  raise exception 'As visitas não podem ser apagadas.' using errcode = '42501';
end $$;

-- 5.6 Auditoria (escreve com privilégios do dono; ninguém mais escreve)
create or replace function public.auditar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.auditoria (tabela, registo_id, accao, valor_antigo, valor_novo, utilizador_id)
  values (tg_table_name::text, new.id::text, tg_op,
          case when tg_op = 'UPDATE' then to_jsonb(old) end,
          to_jsonb(new), auth.uid());
  return new;
end $$;

-- 5.7 Guarda o nome do supervisor na visita
create or replace function public.preencher_supervisor_nome()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select nome into new.supervisor_nome from public.profiles where id = new.supervisor_id;
  return new;
end $$;

-- 5.8 Só o admin muda a zona de um agente que já tem zona
create or replace function public.proteger_agente()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    if new.id is distinct from old.id then
      raise exception 'Não é permitido alterar o ID do agente.' using errcode = '42501';
    end if;
    if old.zona is not null and new.zona is distinct from old.zona then
      raise exception 'Só o administrador pode transferir um agente de zona.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------
-- 6. TRIGGERS
-- ---------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists trg_profiles_actualizado on public.profiles;
create trigger trg_profiles_actualizado before update on public.profiles
  for each row execute function public.set_actualizado_em();
drop trigger if exists trg_profiles_proteger on public.profiles;
create trigger trg_profiles_proteger before update on public.profiles
  for each row execute function public.proteger_perfil();

drop trigger if exists trg_agentes_actualizado on public.agentes;
create trigger trg_agentes_actualizado before update on public.agentes
  for each row execute function public.set_actualizado_em();
drop trigger if exists trg_agentes_proteger on public.agentes;
create trigger trg_agentes_proteger before update on public.agentes
  for each row execute function public.proteger_agente();
drop trigger if exists trg_atribuicoes_actualizado on public.atribuicoes;
create trigger trg_atribuicoes_actualizado before update on public.atribuicoes
  for each row execute function public.set_actualizado_em();
drop trigger if exists trg_config_actualizado on public.config;
create trigger trg_config_actualizado before update on public.config
  for each row execute function public.set_actualizado_em();

drop trigger if exists trg_visitas_supervisor_nome on public.visitas;
create trigger trg_visitas_supervisor_nome before insert on public.visitas
  for each row execute function public.preencher_supervisor_nome();
drop trigger if exists trg_visitas_actualizado on public.visitas;
create trigger trg_visitas_actualizado before update on public.visitas
  for each row execute function public.set_actualizado_em();
drop trigger if exists trg_visitas_proteger_update on public.visitas;
create trigger trg_visitas_proteger_update before update on public.visitas
  for each row execute function public.proteger_visita_update();
drop trigger if exists trg_visitas_sem_delete on public.visitas;
create trigger trg_visitas_sem_delete before delete on public.visitas
  for each row execute function public.impedir_delete_visitas();
drop trigger if exists trg_visitas_auditoria on public.visitas;
create trigger trg_visitas_auditoria after insert or update on public.visitas
  for each row execute function public.auditar();

drop trigger if exists trg_revisoes_actualizado on public.revisoes_semanais;
create trigger trg_revisoes_actualizado before update on public.revisoes_semanais
  for each row execute function public.set_actualizado_em();
drop trigger if exists trg_revisoes_auditoria on public.revisoes_semanais;
create trigger trg_revisoes_auditoria after insert or update on public.revisoes_semanais
  for each row execute function public.auditar();

-- ---------------------------------------------------------------
-- 7. RLS: activar em todas as tabelas + bloqueio de utilizadores inactivos
--    (política RESTRICTIVE: aplica-se em conjunto com todas as outras)
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','user_roles','agentes','atribuicoes',
      'indicadores_semanais','visitas','revisoes_semanais','config','auditoria'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- limpa políticas antigas para o script ser re-executável
  for t in select format('drop policy if exists %I on %I.%I', policyname, schemaname, tablename)
             from pg_policies where schemaname = 'public' loop
    execute t;
  end loop;

  foreach t in array array['profiles','user_roles','agentes','atribuicoes',
      'indicadores_semanais','visitas','revisoes_semanais','config','auditoria'] loop
    execute format($p$create policy bloqueio_utilizador_inactivo on public.%I
      as restrictive for all to authenticated
      using (public.usuario_activo()) with check (public.usuario_activo())$p$, t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- 8. POLÍTICAS
-- ---------------------------------------------------------------
-- profiles
create policy profiles_select_proprio on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_select_chefe_zona on public.profiles for select to authenticated
  using (public.has_role((select auth.uid()), 'chefe') and zona is not null and zona = public.minha_zona());
create policy profiles_select_admin on public.profiles for select to authenticated
  using (public.has_role((select auth.uid()), 'admin'));
create policy profiles_insert_admin on public.profiles for insert to authenticated
  with check (public.has_role((select auth.uid()), 'admin'));
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));
-- o próprio só altera o nome (o trigger proteger_perfil bloqueia o resto)
create policy profiles_update_proprio_nome on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- user_roles
create policy user_roles_select_proprio on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_roles_select_chefe_zona on public.user_roles for select to authenticated
  using (public.supervisor_na_minha_zona(user_id));
create policy user_roles_admin_escrita on public.user_roles for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- agentes
create policy agentes_select_supervisor on public.agentes for select to authenticated
  using (public.sou_supervisor_do_agente(id));
-- (usa a coluna zona da própria linha: necessário para o upsert de agentes novos)
create policy agentes_select_chefe on public.agentes for select to authenticated
  using (public.has_role((select auth.uid()), 'chefe')
         and ((zona is not null and zona = public.minha_zona()) or public.agente_atribuido_a_zona(id)));
create policy agentes_insert_chefe on public.agentes for insert to authenticated
  with check (public.has_role((select auth.uid()), 'chefe') and zona = public.minha_zona());
create policy agentes_update_chefe on public.agentes for update to authenticated
  using (public.has_role((select auth.uid()), 'chefe')
         and ((zona is not null and zona = public.minha_zona()) or public.agente_atribuido_a_zona(id)))
  with check (public.has_role((select auth.uid()), 'chefe') and zona = public.minha_zona());
create policy agentes_admin_tudo on public.agentes for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- atribuicoes
create policy atribuicoes_select_supervisor on public.atribuicoes for select to authenticated
  using (supervisor_id = (select auth.uid()));
create policy atribuicoes_chefe_gere on public.atribuicoes for all to authenticated
  using (public.supervisor_na_minha_zona(supervisor_id))
  with check (public.supervisor_na_minha_zona(supervisor_id));
create policy atribuicoes_admin_tudo on public.atribuicoes for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- indicadores_semanais
create policy indicadores_select_supervisor on public.indicadores_semanais for select to authenticated
  using (public.sou_supervisor_do_agente(agente_id));
create policy indicadores_chefe_zona on public.indicadores_semanais for all to authenticated
  using (public.agente_na_minha_zona(agente_id))
  with check (public.agente_na_minha_zona(agente_id));
create policy indicadores_admin_tudo on public.indicadores_semanais for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- visitas (ninguém apaga: sem política de DELETE + privilégio revogado + trigger)
-- O supervisor LÊ as visitas dos agentes que lhe estão atribuídos, mas só EDITA as suas.
create policy visitas_select_supervisor on public.visitas for select to authenticated
  using (supervisor_id = (select auth.uid())
         or public.sou_supervisor_do_agente(agente_id));
create policy visitas_insert_supervisor on public.visitas for insert to authenticated
  with check (supervisor_id = (select auth.uid())
              and public.atribuicao_valida(atribuicao_id, agente_id, (select auth.uid())));
create policy visitas_update_supervisor on public.visitas for update to authenticated
  using (supervisor_id = (select auth.uid()))
  with check (supervisor_id = (select auth.uid()));
create policy visitas_select_chefe_zona on public.visitas for select to authenticated
  using (public.supervisor_na_minha_zona(supervisor_id));
create policy visitas_admin_select on public.visitas for select to authenticated
  using (public.has_role((select auth.uid()), 'admin'));
create policy visitas_admin_insert on public.visitas for insert to authenticated
  with check (public.has_role((select auth.uid()), 'admin'));
create policy visitas_admin_update on public.visitas for update to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- revisoes_semanais
create policy revisoes_select_supervisor on public.revisoes_semanais for select to authenticated
  using (supervisor_id = (select auth.uid())
         or public.sou_supervisor_do_agente(agente_id));
create policy revisoes_insert_supervisor on public.revisoes_semanais for insert to authenticated
  with check (supervisor_id = (select auth.uid())
              and public.tem_atribuicao(agente_id, semana, (select auth.uid())));
create policy revisoes_update_supervisor on public.revisoes_semanais for update to authenticated
  using (supervisor_id = (select auth.uid()))
  with check (supervisor_id = (select auth.uid()));
create policy revisoes_select_chefe_zona on public.revisoes_semanais for select to authenticated
  using (public.supervisor_na_minha_zona(supervisor_id));
create policy revisoes_admin_select on public.revisoes_semanais for select to authenticated
  using (public.has_role((select auth.uid()), 'admin'));
create policy revisoes_admin_insert on public.revisoes_semanais for insert to authenticated
  with check (public.has_role((select auth.uid()), 'admin'));
create policy revisoes_admin_update on public.revisoes_semanais for update to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- config
create policy config_select_autenticados on public.config for select to authenticated
  using (true);
create policy config_admin_escrita on public.config for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- auditoria (só admin lê; escrita só pelos triggers)
create policy auditoria_select_admin on public.auditoria for select to authenticated
  using (public.has_role((select auth.uid()), 'admin'));

-- ---------------------------------------------------------------
-- 9. VISTA: agentes do supervisor na semana
-- ---------------------------------------------------------------
create or replace view public.vw_agentes_semana
with (security_invoker = true) as
select
  a.id                    as atribuicao_id,
  a.semana,
  a.supervisor_id,
  a.data_visita_planeada,
  g.id                    as agente_id,
  g.nome,
  g.tipo_agente,
  g.outras_actividades,
  g.data_entrada,
  g.zona,
  i.actividade,
  i.vendas,
  i.media,
  (select (c.valor #>> '{}')::numeric from public.config c where c.chave = 'meta_media') as meta_media,
  case when exists (select 1 from public.visitas v where v.atribuicao_id = a.id)
       then 'Visitado' else 'Pendente' end as estado,
  (select max(v.data_visita) from public.visitas v where v.atribuicao_id = a.id) as data_ultima_visita
from public.atribuicoes a
join public.agentes g on g.id = a.agente_id
left join public.indicadores_semanais i
       on i.agente_id = a.agente_id and i.semana = a.semana;

-- ---------------------------------------------------------------
-- 10. CONFIG POR DEFEITO
-- ---------------------------------------------------------------
insert into public.config (chave, valor) values
  ('meta_media', '700'::jsonb),
  ('opcoes_decisao', '["Manter acompanhamento","Reforçar formação","Reposição de material","Advertência","Sem acção necessária"]'::jsonb)
on conflict (chave) do nothing;

-- ---------------------------------------------------------------
-- 11. RECUPERAR utilizadores criados antes do trigger (se existirem)
-- ---------------------------------------------------------------
insert into public.profiles (id, nome, email)
select u.id, coalesce(nullif(btrim(u.raw_user_meta_data->>'nome'), ''), u.email), u.email
from auth.users u
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
select p.id, 'supervisor' from public.profiles p
where not exists (select 1 from public.user_roles r where r.user_id = p.id)
on conflict (user_id, role) do nothing;

-- Preenche o nome do supervisor em visitas antigas (se existirem)
update public.visitas v set supervisor_nome = p.nome
  from public.profiles p
 where p.id = v.supervisor_id and v.supervisor_nome is null;

-- ---------------------------------------------------------------
-- 12. PRIVILÉGIOS (defesa em profundidade, além do RLS)
-- ---------------------------------------------------------------
-- Privilégios base para 'authenticated' (alguns projectos Supabase novos não os dão
-- automaticamente às tabelas criadas por SQL). O RLS continua a filtrar as linhas.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke delete on public.visitas, public.revisoes_semanais from authenticated;
revoke insert, update, delete on public.auditoria from authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.has_role(uuid, public.app_role),
  public.minha_zona(),
  public.usuario_activo(),
  public.supervisor_na_minha_zona(uuid),
  public.agente_na_minha_zona(bigint),
  public.agente_atribuido_a_zona(bigint),
  public.sou_supervisor_do_agente(bigint),
  public.tem_atribuicao(bigint, date, uuid),
  public.atribuicao_valida(uuid, bigint, uuid)
to authenticated;
