-- DRAFT - NOT APPLIED
-- Volta o gatilho de auditoria ao texto de schema.sql (sem organization_id).

create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  registro text;
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then
    return new;
  end if;
  if tg_op = 'DELETE' then
    registro := old.id::text;
  else
    registro := new.id::text;
  end if;
  insert into public.auditoria (tabela, registro_id, acao, quem)
  values (tg_table_name, coalesce(registro, ''), lower(tg_op), auth.uid());
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

alter table public.eventos drop constraint if exists eventos_animal_mesma_org;
alter table public.animais drop constraint if exists animais_avo_paterna_mesma_org;
alter table public.animais drop constraint if exists animais_avo_paterno_mesma_org;
alter table public.animais drop constraint if exists animais_avo_materna_mesma_org;
alter table public.animais drop constraint if exists animais_avo_materno_mesma_org;
alter table public.animais drop constraint if exists animais_mae_mesma_org;
alter table public.animais drop constraint if exists animais_pai_mesma_org;

drop index if exists public.animais_org_id_unica;
drop index if exists public.touros_org_id_unica;
drop index if exists public.fazenda_org_unica;

alter table public.auditoria alter column organization_id drop not null;
alter table public.eventos alter column organization_id drop not null;
alter table public.animais alter column organization_id drop not null;
alter table public.touros alter column organization_id drop not null;
alter table public.fazenda alter column organization_id drop not null;
