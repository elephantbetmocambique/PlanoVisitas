-- =====================================================================
-- 04_correccao_importacao.sql  · CORRE UMA VEZ (idempotente)
-- Corrige a importação: permite ao chefe criar/actualizar agentes em lote (upsert).
-- Se criaste a base com o 01_schema.sql actualizado (versão com este patch), não é preciso.
-- =====================================================================
create or replace function public.agente_atribuido_a_zona(_ag bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'chefe')
     and exists (select 1 from public.atribuicoes a
                  where a.agente_id = _ag and public.supervisor_na_minha_zona(a.supervisor_id))
$$;
revoke execute on function public.agente_atribuido_a_zona(bigint) from public, anon;
grant  execute on function public.agente_atribuido_a_zona(bigint) to authenticated;

drop policy if exists agentes_select_chefe on public.agentes;
create policy agentes_select_chefe on public.agentes for select to authenticated
  using (public.has_role((select auth.uid()), 'chefe')
         and ((zona is not null and zona = public.minha_zona()) or public.agente_atribuido_a_zona(id)));

drop policy if exists agentes_update_chefe on public.agentes;
create policy agentes_update_chefe on public.agentes for update to authenticated
  using (public.has_role((select auth.uid()), 'chefe')
         and ((zona is not null and zona = public.minha_zona()) or public.agente_atribuido_a_zona(id)))
  with check (public.has_role((select auth.uid()), 'chefe') and zona = public.minha_zona());
