-- APLICADO na etapa 3 reduzida, com dois ajustes em relacao ao rascunho:
-- 1. Os gatilhos de usuario ficam desligados durante o preenchimento de organization_id.
-- 2. Depois da auditoria que casa com registro vivo, as 8 linhas orfas
--    (ids 69, 140, 211, 282, 285, 286, 287, 288; tabela eventos;
--    registro_id das pesagens de leite da Harmonia que foram apagadas)
--    recebem a unica organizacao. quem nao e alterado.
-- Resultado ao vivo: organizacao f967ca99-e6b9-41e9-98fa-f51b7cd6be0b,
-- nome Rebanho Santa Terezinha, slug fazenda.
-- Contagens depois desta etapa: fazenda 1, touros 4, animais 10, eventos 55,
-- editores 1, auditoria 288.
-- Harmonia permanece. Nenhuma linha de evento e apagada por este arquivo.

do $$
declare
  org uuid;
  fazenda_nome text;
  fazenda_local text;
  dono uuid := 'f5ca5a02-456a-4862-baf6-10aaf186b8c0';
  sem_org int;
begin
  if (select count(*) from public.editores) <> 1
    or not exists (select 1 from public.editores where user_id = dono) then
    raise exception 'editores nao tem exatamente essa uma linha; parar';
  end if;
  if (select count(*) from public.organizations) > 0 then
    raise exception 'ja existe organizacao; parar e nao reatribuir o rebanho';
  end if;

  select nome, local into fazenda_nome, fazenda_local
  from public.fazenda
  where id = 'fazenda';
  if fazenda_nome is null then
    raise exception 'nao ha a linha fazenda id=fazenda; parar';
  end if;

  insert into public.organizations (name, slug, address)
  values (fazenda_nome, 'fazenda', fazenda_local)
  on conflict (slug) do update set name = excluded.name, address = excluded.address
  returning id into org;

  insert into public.profiles (user_id)
  values (dono)
  on conflict (user_id) do nothing;

  insert into public.organization_members (organization_id, user_id, role)
  values (org, dono, 'owner')
  on conflict (organization_id, user_id) do update set role = 'owner';

  update public.profiles set active_organization_id = org where user_id = dono;

  alter table public.fazenda disable trigger user;
  alter table public.touros disable trigger user;
  alter table public.animais disable trigger user;
  alter table public.eventos disable trigger user;

  update public.fazenda set organization_id = org where id = 'fazenda';
  update public.touros set organization_id = org where organization_id is null;
  update public.animais set organization_id = org where organization_id is null;
  update public.eventos set organization_id = org where organization_id is null;

  alter table public.fazenda enable trigger user;
  alter table public.touros enable trigger user;
  alter table public.animais enable trigger user;
  alter table public.eventos enable trigger user;

  update public.auditoria a
  set organization_id = org
  where a.organization_id is null
    and (
      (a.tabela = 'fazenda' and exists (select 1 from public.fazenda f where f.id = a.registro_id))
      or (a.tabela = 'touros' and exists (select 1 from public.touros t where t.id = a.registro_id))
      or (a.tabela = 'animais' and exists (select 1 from public.animais n where n.id = a.registro_id))
      or (a.tabela = 'eventos' and exists (select 1 from public.eventos e where e.id = a.registro_id))
    );

  update public.auditoria
  set organization_id = org
  where id in (69, 140, 211, 282, 285, 286, 287, 288)
    and organization_id is null;

  select count(*) into sem_org from public.animais where organization_id is null;
  if sem_org <> 0 then
    raise exception 'animais sem organizacao: %; parar', sem_org;
  end if;
  select count(*) into sem_org from public.touros where organization_id is null;
  if sem_org <> 0 then
    raise exception 'touros sem organizacao: %; parar', sem_org;
  end if;
  select count(*) into sem_org from public.eventos where organization_id is null;
  if sem_org <> 0 then
    raise exception 'eventos sem organizacao: %; parar', sem_org;
  end if;
  select count(*) into sem_org from public.fazenda where organization_id is null;
  if sem_org <> 0 then
    raise exception 'fazenda sem organizacao: %; parar', sem_org;
  end if;
  select count(*) into sem_org from public.auditoria where organization_id is null;
  if sem_org <> 0 then
    raise exception 'auditoria sem organizacao: %; parar e nao inventar vinculo', sem_org;
  end if;
end;
$$;
