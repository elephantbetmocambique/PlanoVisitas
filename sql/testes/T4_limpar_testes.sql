-- OPCIONAL. Apaga TODOS os dados e funções de teste.
drop function if exists public.zz_teste_seguranca(), public.zz_teste_historico(), public.zz_teste_como(uuid),
  public.zz_teste_fotos(), public.zz_teste_voltar(), public.zz_teste_tenta(text), public.zz_teste_res(text,text,text);

delete from public.auditoria
 where utilizador_id in ('a0a0a0a0-0000-0000-0000-000000000001','b0b0b0b0-0000-0000-0000-000000000002','c0c0c0c0-0000-0000-0000-000000000003')
    or (tabela = 'visitas' and registo_id in (select id::text from public.visitas where agente_id between 900001 and 900004))
    or (tabela = 'revisoes_semanais' and registo_id in (select id::text from public.revisoes_semanais where agente_id between 900001 and 900004));

-- (fotos de teste, se o T5 foi corrido)
delete from storage.objects where bucket_id = 'visitas-fotos'
  and (name like 'a0a0a0a0-%' or name like 'b0b0b0b0-%' or name like 'c0c0c0c0-%');

alter table public.visitas disable trigger trg_visitas_sem_delete;   -- só para a limpeza
delete from public.visitas where agente_id between 900001 and 900004;
alter table public.visitas enable trigger trg_visitas_sem_delete;

delete from public.revisoes_semanais    where agente_id between 900001 and 900004;
delete from public.indicadores_semanais where agente_id between 900001 and 900004;
delete from public.atribuicoes          where agente_id between 900001 and 900004;
delete from public.agentes              where id between 900001 and 900004;
delete from auth.users where email like '%@teste.invalid';   -- apaga perfis e roles em cascata
