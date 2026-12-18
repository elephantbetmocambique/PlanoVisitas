-- OPCIONAL. Corre DEPOIS do T1. Devolve uma tabela: todas as linhas devem dizer OK.
create or replace function public.zz_teste_res(_t text, _esp text, _obt text)
returns table (teste text, esperado text, obtido text, resultado text)
language sql immutable as $f$
  select _t, _esp, _obt, case when _esp = _obt then 'OK' else 'FALHOU' end
$f$;

create or replace function public.zz_teste_como(_u uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', _u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', _u::text, true);
  execute 'set local role authenticated';
end $f$;

create or replace function public.zz_teste_voltar() returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $f$;

create or replace function public.zz_teste_tenta(_sql text) returns text language plpgsql as $f$
declare n bigint;
begin
  execute _sql;
  get diagnostics n = row_count;
  if n = 0 then return 'bloqueado'; end if;
  raise exception 'OK_ROLLBACK';
exception when others then
  if sqlerrm = 'OK_ROLLBACK' then return 'permitido'; end if;
  return 'bloqueado';
end $f$;

grant execute on function public.zz_teste_res(text,text,text), public.zz_teste_tenta(text) to authenticated;

create or replace function public.zz_teste_seguranca()
returns table (teste text, esperado text, obtido text, resultado text)
language plpgsql as $f$
declare
  sup_a uuid := 'a0a0a0a0-0000-0000-0000-000000000001';
  sup_b uuid := 'b0b0b0b0-0000-0000-0000-000000000002';
  chefe uuid := 'c0c0c0c0-0000-0000-0000-000000000003';
  sem date := date_trunc('week', current_date)::date;
  atr_a1 uuid; atr_b uuid; v_a uuid; v_b uuid; n int;
  ins text := 'insert into public.visitas (atribuicao_id,agente_id,supervisor_id,data_visita,situacao_observada,decisao) values (%L,%s,%L,current_date,''t'',''t'')';
begin
  perform public.zz_teste_voltar();
  select id into atr_a1 from public.atribuicoes where agente_id = 900001 and semana = sem;
  select id into atr_b  from public.atribuicoes where agente_id = 900003 and semana = sem;
  select id into v_a from public.visitas where agente_id = 900001 limit 1;
  select id into v_b from public.visitas where agente_id = 900003 limit 1;

  -- SUPERVISOR A
  perform public.zz_teste_como(sup_a);
  select count(*) into n from public.agentes where id between 900001 and 900004;
  return query select * from public.zz_teste_res('A · agentes visíveis','2',n::text);
  select count(*) into n from public.atribuicoes where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('A · atribuições visíveis','2',n::text);
  select count(*) into n from public.visitas where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('A · visitas visíveis (só dos seus agentes)','1',n::text);
  select count(*) into n from public.indicadores_semanais where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('A · indicadores visíveis','2',n::text);
  select count(*) into n from public.vw_agentes_semana where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('A · vista vw_agentes_semana','2',n::text);
  select count(*) into n from public.profiles where email like '%@teste.invalid';
  return query select * from public.zz_teste_res('A · perfis visíveis (só o seu)','1',n::text);
  select count(*) into n from public.auditoria;
  return query select * from public.zz_teste_res('A · auditoria visível','0',n::text);
  select count(*) into n from public.config;
  return query select * from public.zz_teste_res('A · config legível','2',n::text);

  return query select * from public.zz_teste_res('A · registar visita no seu agente','permitido',
    public.zz_teste_tenta(format(ins, atr_a1, 900001, sup_a)));
  return query select * from public.zz_teste_res('A · registar visita no agente do B','bloqueado',
    public.zz_teste_tenta(format(ins, atr_b, 900003, sup_a)));
  return query select * from public.zz_teste_res('A · visita em nome do B','bloqueado',
    public.zz_teste_tenta(format(ins, atr_a1, 900001, sup_b)));
  return query select * from public.zz_teste_res('A · editar a sua visita (<24h)','permitido',
    public.zz_teste_tenta(format('update public.visitas set decisao=''x'' where id=%L', v_a)));
  return query select * from public.zz_teste_res('A · editar visita do B','bloqueado',
    public.zz_teste_tenta(format('update public.visitas set decisao=''x'' where id=%L', v_b)));
  return query select * from public.zz_teste_res('A · apagar a sua visita','bloqueado',
    public.zz_teste_tenta(format('delete from public.visitas where id=%L', v_a)));
  return query select * from public.zz_teste_res('A · alterar o próprio nome','permitido',
    public.zz_teste_tenta(format('update public.profiles set nome = nome where id=%L', sup_a)));
  return query select * from public.zz_teste_res('A · alterar a própria zona','bloqueado',
    public.zz_teste_tenta(format('update public.profiles set zona=''Maputo'' where id=%L', sup_a)));
  return query select * from public.zz_teste_res('A · dar-se role admin','bloqueado',
    public.zz_teste_tenta(format('insert into public.user_roles (user_id, role) values (%L,''admin'')', sup_a)));
  return query select * from public.zz_teste_res('A · alterar a meta (config)','bloqueado',
    public.zz_teste_tenta('update public.config set valor = ''1''::jsonb where chave = ''meta_media'''));
  return query select * from public.zz_teste_res('A · atribuir-se o agente do B','bloqueado',
    public.zz_teste_tenta(format('insert into public.atribuicoes (agente_id, supervisor_id, semana) values (900003,%L,%L)', sup_a, sem)));

  -- Limite de 24h
  perform public.zz_teste_voltar();
  update public.visitas set criado_em = now() - interval '2 days' where id = v_a;
  perform public.zz_teste_como(sup_a);
  return query select * from public.zz_teste_res('A · editar visita com >24h','bloqueado',
    public.zz_teste_tenta(format('update public.visitas set decisao=''x'' where id=%L', v_a)));
  perform public.zz_teste_voltar();
  update public.visitas set criado_em = now() where id = v_a;

  -- SUPERVISOR B
  perform public.zz_teste_como(sup_b);
  select count(*) into n from public.agentes where id between 900001 and 900004;
  return query select * from public.zz_teste_res('B · agentes visíveis','1',n::text);
  select count(*) into n from public.agentes where id = 900001;
  return query select * from public.zz_teste_res('B · vê o agente 900001 (do A)?','0',n::text);
  select count(*) into n from public.visitas where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('B · visitas visíveis','1',n::text);
  select count(*) into n from public.vw_agentes_semana where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('B · vista vw_agentes_semana','1',n::text);

  -- CHEFE (Matola)
  perform public.zz_teste_voltar();
  perform public.zz_teste_como(chefe);
  select count(*) into n from public.agentes where id between 900001 and 900004;
  return query select * from public.zz_teste_res('CHEFE · agentes visíveis (zona Matola)','3',n::text);
  select count(*) into n from public.agentes where id = 900004;
  return query select * from public.zz_teste_res('CHEFE · vê agente da zona Maputo?','0',n::text);
  select count(*) into n from public.visitas where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('CHEFE · visitas da zona','2',n::text);
  select count(*) into n from public.vw_agentes_semana where agente_id between 900001 and 900004;
  return query select * from public.zz_teste_res('CHEFE · vista vw_agentes_semana','3',n::text);
  select count(*) into n from public.profiles where email like '%@teste.invalid';
  return query select * from public.zz_teste_res('CHEFE · perfis da zona','3',n::text);
  return query select * from public.zz_teste_res('CHEFE · registar visita','bloqueado',
    public.zz_teste_tenta(format(ins, atr_a1, 900001, chefe)));
  return query select * from public.zz_teste_res('CHEFE · apagar visita','bloqueado',
    public.zz_teste_tenta(format('delete from public.visitas where id=%L', v_a)));
  return query select * from public.zz_teste_res('CHEFE · actualizar agente da zona','permitido',
    public.zz_teste_tenta('update public.agentes set nome = nome where id = 900001'));
  return query select * from public.zz_teste_res('CHEFE · reatribuir agente a supervisor da zona','permitido',
    public.zz_teste_tenta(format('update public.atribuicoes set supervisor_id=%L where agente_id=900001', sup_b)));

  -- UTILIZADOR DESACTIVADO
  perform public.zz_teste_voltar();
  update public.profiles set activo = false where id = sup_a;
  perform public.zz_teste_como(sup_a);
  select count(*) into n from public.agentes where id between 900001 and 900004;
  return query select * from public.zz_teste_res('A DESACTIVADO · agentes visíveis','0',n::text);
  perform public.zz_teste_voltar();
  update public.profiles set activo = true where id = sup_a;
  return;
end $f$;

select * from public.zz_teste_seguranca();
