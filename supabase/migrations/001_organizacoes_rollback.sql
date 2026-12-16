-- DRAFT - NOT APPLIED
-- Desfaz somente 001. Nao mexe no rebanho.

drop policy if exists members_delete on public.organization_members;
drop policy if exists members_update on public.organization_members;
drop policy if exists members_insert on public.organization_members;
drop policy if exists members_write on public.organization_members;
drop policy if exists members_select on public.organization_members;
drop policy if exists profiles_update on public.profiles;
drop policy if exists profiles_select on public.profiles;
drop policy if exists organizations_update on public.organizations;
drop policy if exists organizations_select on public.organizations;

drop trigger if exists proteger_ultimo_owner on public.organization_members;
drop trigger if exists membros_garantem_perfil on public.organization_members;
drop trigger if exists tocar_profiles on public.profiles;
drop trigger if exists tocar_organizations on public.organizations;

drop function if exists public.proteger_ultimo_owner();
drop function if exists public.garantir_perfil();
drop function if exists public.tocar_updated_at();
drop function if exists public.definir_organizacao_ativa(uuid);
drop function if exists public.organizacao_ativa();
drop function if exists public.has_role(uuid, text[]);
drop function if exists public.is_member(uuid);
drop function if exists public.papel(uuid);
drop function if exists public.orgs_do_usuario();

drop table if exists public.organization_members;
drop table if exists public.profiles;
drop table if exists public.organizations;
