-- OPCIONAL. Corre DEPOIS do T2 e ANTES do T4 (altera os números do T2, por isso não repitas o T2 depois).
drop function if exists public.zz_teste_historico();
create or replace function public.zz_teste_historico()
returns table (teste text, esperado text, obtido text, resultado text)
language plpgsql as $f$
declare
  sup_a uuid := 'a0a0a0a0-0000-0000-0000-000000000001';
  sup_b uuid := 'b0b0b0b0-0000-0000-0000-000000000002';
  chefe uuid := 'c0c0c0c0-0000-0000-0000-000000000003';
  sem  date := date_trunc('week', current_date)::date;
  seg  date := (date_trunc('week', current_date) + interval '7 days')::date;
  v_b uuid; n int; nm text;
begin
  perform public.zz_teste_voltar();
  select id into v_b from public.visitas where agente_id = 900003 limit 1;

  perform public.zz_teste_como(sup_a);
  select count(*) into n from public.visitas where agente_id = 900003;
  return query select * from public.zz_teste_res('A · antes: histórico do agente 900003','0',n::text);

  perform public.zz_teste_voltar();
  insert into public.atribuicoes (agente_id, supervisor_id, semana) values (900003, sup_a, seg) on conflict do nothing;
  insert into public.revisoes_semanais (agente_id, semana, media_na_revisao, supervisor_id)
    values (900003, sem, 500, sup_b) on conflict do nothing;

  perform public.zz_teste_como(sup_a);
  select count(*) into n from public.visitas where agente_id = 900003;
  return query select * from public.zz_teste_res('A · depois: vê histórico do agente 900003','1',n::text);
  select supervisor_nome into nm from public.visitas where id = v_b;
  return query select * from public.zz_teste_res('A · vê o nome do autor da visita','TESTE Supervisor B',coalesce(nm,'(vazio)'));
  select count(*) into n from public.revisoes_semanais where agente_id = 900003;
  return query select * from public.zz_teste_res('A · vê revisões do agente 900003','1',n::text);
  return query select * from public.zz_teste_res('A · editar visita do B (agora legível)','bloqueado',
    public.zz_teste_tenta(format('update public.visitas set decisao=''x'' where id=%L', v_b)));

  perform public.zz_teste_voltar();
  perform public.zz_teste_como(chefe);
  return query select * from public.zz_teste_res('CHEFE · mudar zona de agente','bloqueado',
    public.zz_teste_tenta('update public.agentes set zona=''Maputo'' where id=900001'));
  return query select * from public.zz_teste_res('CHEFE · criar agente noutra zona','bloqueado',
    public.zz_teste_tenta('insert into public.agentes (id,nome,zona) values (900099,''X'',''Maputo'')'));
  perform public.zz_teste_voltar();
end $f$;

select * from public.zz_teste_historico();
