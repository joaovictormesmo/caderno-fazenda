-- DRAFT - NOT APPLIED
-- Uma organizacao, a fazenda que ja existe. Nenhum rebanho de teste.
-- O dono e o user_id que ja esta em editores. Sem nome e sem e-mail neste arquivo.
-- Harmonia permanece. Nenhuma linha de evento e apagada.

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

  update public.fazenda set organization_id = org where id = 'fazenda';
  update public.touros set organization_id = org where organization_id is null;
  update public.animais set organization_id = org where organization_id is null;
  update public.eventos set organization_id = org where organization_id is null;

  update public.auditoria a
  set organization_id = org
  where a.organization_id is null
    and (
      (a.tabela = 'fazenda' and exists (select 1 from public.fazenda f where f.id = a.registro_id))
      or (a.tabela = 'touros' and exists (select 1 from public.touros t where t.id = a.registro_id))
      or (a.tabela = 'animais' and exists (select 1 from public.animais n where n.id = a.registro_id))
      or (a.tabela = 'eventos' and exists (select 1 from public.eventos e where e.id = a.registro_id))
    );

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
