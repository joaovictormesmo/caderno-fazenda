-- DRAFT - NOT APPLIED
-- So desfaz o preenchimento se ainda nao houve 004 (colunas anulaveis).

update public.auditoria set organization_id = null;
update public.eventos set organization_id = null;
update public.animais set organization_id = null;
update public.touros set organization_id = null;
update public.fazenda set organization_id = null;

update public.profiles
set active_organization_id = null
where user_id = 'f5ca5a02-456a-4862-baf6-10aaf186b8c0';

delete from public.organization_members
where user_id = 'f5ca5a02-456a-4862-baf6-10aaf186b8c0'
  and organization_id in (select id from public.organizations where slug = 'fazenda');

delete from public.organizations where slug = 'fazenda';
