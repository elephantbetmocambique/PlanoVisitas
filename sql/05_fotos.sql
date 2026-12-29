-- =====================================================================
-- 05_fotos.sql · Fotos das visitas (idempotente). Corre depois do 01.
-- - Coluna visitas.foto_path (caminho do ficheiro)
-- - Bucket PRIVADO 'visitas-fotos' (máx. 5 MB, só imagens)
-- - Políticas: o supervisor só envia para a sua pasta; lê a foto quem pode ver a visita
--   (o próprio, supervisores atribuídos ao agente, chefe da zona, admin).
-- - Ninguém altera nem apaga ficheiros pela app (preserva o histórico).
-- =====================================================================
alter table public.visitas add column if not exists foto_path text;

-- A foto de uma visita tem de estar na pasta do próprio supervisor da visita
do $$ begin
  alter table public.visitas add constraint visitas_foto_path_proprio
    check (foto_path is null or foto_path like supervisor_id::text || '/%');
exception when duplicate_object then null; end $$;

create index if not exists idx_visitas_foto_path on public.visitas (foto_path) where foto_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visitas-fotos', 'visitas-fotos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists visitas_fotos_insert on storage.objects;
create policy visitas_fotos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'visitas-fotos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.usuario_activo()
              and (public.has_role(auth.uid(), 'supervisor') or public.has_role(auth.uid(), 'admin')));

drop policy if exists visitas_fotos_select on storage.objects;
create policy visitas_fotos_select on storage.objects for select to authenticated
  using (bucket_id = 'visitas-fotos'
         and public.usuario_activo()
         and ((storage.foldername(name))[1] = auth.uid()::text
              or exists (select 1 from public.visitas v where v.foto_path = objects.name)));  -- o RLS das visitas decide quem vê
-- (sem políticas de UPDATE/DELETE: ninguém altera nem apaga ficheiros pela app)
