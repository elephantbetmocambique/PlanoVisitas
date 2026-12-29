-- OPCIONAL. Corre depois do 05_fotos.sql, do T1 e do T2 (usa as funções auxiliares do T2). Antes do T4.
create or replace function public.zz_teste_fotos()
returns table (teste text, esperado text, obtido text, resultado text)
language plpgsql as $f$
declare
  sup_a uuid := 'a0a0a0a0-0000-0000-0000-000000000001';
  sup_b uuid := 'b0b0b0b0-0000-0000-0000-000000000002';
  chefe uuid := 'c0c0c0c0-0000-0000-0000-000000000003';
  v_a uuid; v_b uuid; n int;
  pa text := sup_a::text || '/teste-a.jpg';
  pb text := sup_b::text || '/teste-b.jpg';
begin
  perform public.zz_teste_voltar();
  select id into v_a from public.visitas where agente_id = 900001 limit 1;
  select id into v_b from public.visitas where agente_id = 900003 limit 1;
  update public.visitas set foto_path = pa where id = v_a;
  update public.visitas set foto_path = pb where id = v_b;
  insert into storage.objects (bucket_id, name, owner) values ('visitas-fotos', pa, sup_a), ('visitas-fotos', pb, sup_b);

  perform public.zz_teste_como(sup_a);
  select count(*) into n from storage.objects where bucket_id='visitas-fotos' and name = pa;
  return query select * from public.zz_teste_res('A · lê a sua foto','1',n::text);
  select count(*) into n from storage.objects where bucket_id='visitas-fotos' and name = pb;
  return query select * from public.zz_teste_res('A · lê a foto do B (agente não atribuído)','0',n::text);
  return query select * from public.zz_teste_res('A · enviar foto para a sua pasta','permitido',
    public.zz_teste_tenta(format('insert into storage.objects (bucket_id,name,owner) values (''visitas-fotos'',%L,%L)', sup_a::text||'/novo.jpg', sup_a)));
  return query select * from public.zz_teste_res('A · enviar foto para a pasta do B','bloqueado',
    public.zz_teste_tenta(format('insert into storage.objects (bucket_id,name,owner) values (''visitas-fotos'',%L,%L)', sup_b::text||'/novo.jpg', sup_a)));
  return query select * from public.zz_teste_res('A · apagar uma foto','bloqueado',
    public.zz_teste_tenta(format('delete from storage.objects where name = %L', pa)));
  return query select * from public.zz_teste_res('A · alterar uma foto','bloqueado',
    public.zz_teste_tenta(format('update storage.objects set name = %L where name = %L', sup_a::text||'/x.jpg', pa)));
  return query select * from public.zz_teste_res('A · visita a apontar para ficheiro do B','bloqueado',
    public.zz_teste_tenta(format('update public.visitas set foto_path = %L where id = %L', pb, v_a)));
  return query select * from public.zz_teste_res('A · visita a apontar para ficheiro seu','permitido',
    public.zz_teste_tenta(format('update public.visitas set foto_path = %L where id = %L', sup_a::text||'/outra.jpg', v_a)));

  perform public.zz_teste_voltar(); perform public.zz_teste_como(sup_b);
  select count(*) into n from storage.objects where bucket_id='visitas-fotos' and name = pa;
  return query select * from public.zz_teste_res('B · lê a foto do A','0',n::text);
  select count(*) into n from storage.objects where bucket_id='visitas-fotos' and name = pb;
  return query select * from public.zz_teste_res('B · lê a sua foto','1',n::text);

  perform public.zz_teste_voltar(); perform public.zz_teste_como(chefe);
  select count(*) into n from storage.objects where bucket_id='visitas-fotos' and name in (pa, pb);
  return query select * from public.zz_teste_res('CHEFE · lê as fotos da zona','2',n::text);
  return query select * from public.zz_teste_res('CHEFE · enviar foto (não é supervisor)','bloqueado',
    public.zz_teste_tenta(format('insert into storage.objects (bucket_id,name,owner) values (''visitas-fotos'',%L,%L)', chefe::text||'/x.jpg', chefe)));

  perform public.zz_teste_voltar();
  update public.profiles set activo = false where id = sup_a;
  perform public.zz_teste_como(sup_a);
  select count(*) into n from storage.objects where bucket_id='visitas-fotos' and name = pa;
  return query select * from public.zz_teste_res('A DESACTIVADO · lê a sua foto','0',n::text);
  perform public.zz_teste_voltar();
  update public.profiles set activo = true where id = sup_a;
  return;
end $f$;

select * from public.zz_teste_fotos();
