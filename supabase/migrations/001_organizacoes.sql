-- DRAFT - NOT APPLIED
-- Nao executar ate a etapa 3 aprovada.
-- Cria o esqueleto multi-tenant. Nao mexe nas tabelas do rebanho nem nas views.
-- Nao cria organizacao de demonstracao.

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  document_number text,
  address text,
  city text,
  state text,
  phone text,
  email text,
  logo_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  active_organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

alter table public.profiles
  drop constraint if exists profiles_active_org_fk;
alter table public.profiles
  add constraint profiles_active_org_fk
  foreign key (active_organization_id) references public.organizations (id);

-- A organizacao ativa e uma preferencia do usuario, conferida no banco.
-- O isolamento nao usa esse campo: cada linha vale pelo organization_id dela.
create or replace function public.orgs_do_usuario()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id
  from public.organization_members
  where user_id = auth.uid();
$$;

create or replace function public.papel(org uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.organization_members
  where user_id = auth.uid()
    and organization_id = org;
$$;

create or replace function public.is_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select org is not null
    and org in (select public.orgs_do_usuario());
$$;

create or replace function public.has_role(org uuid, papeis text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members
    where user_id = auth.uid()
      and organization_id = org
      and role = any (papeis)
  );
$$;

create or replace function public.organizacao_ativa()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  ativa uuid;
  n int;
begin
  if auth.uid() is null then
    return null;
  end if;
  select p.active_organization_id
    into ativa
  from public.profiles p
  where p.user_id = auth.uid()
    and public.is_member(p.active_organization_id);
  if ativa is not null then
    return ativa;
  end if;
  select count(*) into n
  from public.organization_members
  where user_id = auth.uid();
  if n = 1 then
    select organization_id into ativa
    from public.organization_members
    where user_id = auth.uid();
    return ativa;
  end if;
  return null;
end;
$$;

create or replace function public.definir_organizacao_ativa(org uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_member(org) then
    raise exception 'organizacao nao autorizada';
  end if;
  insert into public.profiles (user_id, active_organization_id)
  values (auth.uid(), org)
  on conflict (user_id) do update
    set active_organization_id = excluded.active_organization_id,
        updated_at = now();
end;
$$;

revoke all on function public.orgs_do_usuario() from public, anon;
revoke all on function public.papel(uuid) from public, anon;
revoke all on function public.is_member(uuid) from public, anon;
revoke all on function public.has_role(uuid, text[]) from public, anon;
revoke all on function public.organizacao_ativa() from public, anon;
revoke all on function public.definir_organizacao_ativa(uuid) from public, anon;
grant execute on function public.orgs_do_usuario() to authenticated;
grant execute on function public.papel(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, text[]) to authenticated;
grant execute on function public.organizacao_ativa() to authenticated;
grant execute on function public.definir_organizacao_ativa(uuid) to authenticated;

create or replace function public.tocar_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists tocar_organizations on public.organizations;
create trigger tocar_organizations
  before update on public.organizations
  for each row execute function public.tocar_updated_at();

drop trigger if exists tocar_profiles on public.profiles;
create trigger tocar_profiles
  before update on public.profiles
  for each row execute function public.tocar_updated_at();

create or replace function public.garantir_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id)
  values (new.user_id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists membros_garantem_perfil on public.organization_members;
create trigger membros_garantem_perfil
  after insert on public.organization_members
  for each row execute function public.garantir_perfil();

create or replace function public.proteger_ultimo_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  restantes int;
begin
  if tg_op = 'UPDATE' and new.role = 'owner' and old.role is distinct from 'owner' then
    if auth.uid() is not null
      and not public.has_role(old.organization_id, array['owner']) then
      raise exception 'so o owner transfere o papel owner';
    end if;
  end if;
  if tg_op = 'DELETE' and old.role = 'owner'
    and auth.uid() is not null
    and not public.has_role(old.organization_id, array['owner']) then
    raise exception 'so o owner remove outro owner';
  end if;
  if (tg_op = 'DELETE' and old.role = 'owner')
    or (tg_op = 'UPDATE' and old.role = 'owner' and new.role is distinct from 'owner') then
    select count(*) into restantes
    from public.organization_members
    where organization_id = old.organization_id
      and role = 'owner'
      and user_id <> old.user_id;
    if restantes < 1 then
      raise exception 'a organizacao precisa de um owner';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_ultimo_owner on public.organization_members;
create trigger proteger_ultimo_owner
  before update or delete on public.organization_members
  for each row execute function public.proteger_ultimo_owner();

revoke all on function public.garantir_perfil() from public, anon, authenticated;
revoke all on function public.proteger_ultimo_owner() from public, anon, authenticated;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;

drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_member(id));

drop policy if exists organizations_update on public.organizations;
create policy organizations_update on public.organizations
  for update to authenticated
  using (public.has_role(id, array['owner', 'admin']))
  with check (public.has_role(id, array['owner', 'admin']));

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      active_organization_id is null
      or public.is_member(active_organization_id)
    )
  );

drop policy if exists members_select on public.organization_members;
create policy members_select on public.organization_members
  for select to authenticated
  using (public.is_member(organization_id));

drop policy if exists members_insert on public.organization_members;
create policy members_insert on public.organization_members
  for insert to authenticated
  with check (
    public.has_role(organization_id, array['owner'])
    or (
      public.has_role(organization_id, array['admin'])
      and role in ('editor', 'viewer')
    )
  );

drop policy if exists members_update on public.organization_members;
create policy members_update on public.organization_members
  for update to authenticated
  using (
    public.has_role(organization_id, array['owner'])
    or (
      public.has_role(organization_id, array['admin'])
      and role in ('editor', 'viewer')
    )
  )
  with check (
    public.has_role(organization_id, array['owner'])
    or (
      public.has_role(organization_id, array['admin'])
      and role in ('editor', 'viewer')
    )
  );

drop policy if exists members_delete on public.organization_members;
create policy members_delete on public.organization_members
  for delete to authenticated
  using (
    public.has_role(organization_id, array['owner'])
    or (
      public.has_role(organization_id, array['admin'])
      and role in ('editor', 'viewer')
    )
  );

revoke all on public.organizations, public.profiles, public.organization_members from public, anon;
grant select on public.organizations, public.profiles, public.organization_members to authenticated;
grant update on public.organizations, public.profiles to authenticated;
grant insert, update, delete on public.organization_members to authenticated;
