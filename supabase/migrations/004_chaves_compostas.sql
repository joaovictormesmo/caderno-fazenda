-- APLICADO. Nao rodar de novo.
-- Rodar depois de 003c no mesmo corte do frontend.
-- 003c ja troca o gatilho e preenche auditoria nula, inclusive registro apagado
-- ligado a unica organizacao, sem mexer em quem.
-- Este arquivo repete o preenchimento para o caso de uma linha nula ter nascido
-- entre os dois, e so entao torna organization_id obrigatorio.
-- Nao remove a chave primaria de texto. Nao apaga linha.

create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  registro text;
  org uuid;
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then
    return new;
  end if;
  if tg_op = 'DELETE' then
    registro := old.id::text;
    org := old.organization_id;
  else
    registro := new.id::text;
    org := new.organization_id;
  end if;
  insert into public.auditoria (tabela, registro_id, acao, quem, organization_id)
  values (tg_table_name, coalesce(registro, ''), lower(tg_op), auth.uid(), org);
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

update public.auditoria a
set organization_id = f.organization_id
from public.fazenda f
where a.organization_id is null and a.tabela = 'fazenda' and a.registro_id = f.id;

update public.auditoria a
set organization_id = t.organization_id
from public.touros t
where a.organization_id is null and a.tabela = 'touros' and a.registro_id = t.id;

update public.auditoria a
set organization_id = n.organization_id
from public.animais n
where a.organization_id is null and a.tabela = 'animais' and a.registro_id = n.id;

update public.auditoria a
set organization_id = e.organization_id
from public.eventos e
where a.organization_id is null and a.tabela = 'eventos' and a.registro_id = e.id;

update public.auditoria a
set organization_id = o.id
from public.organizations o
where a.organization_id is null
  and (select count(*) from public.organizations) = 1;

do $$
declare
  sem_org int;
begin
  select count(*) into sem_org from public.auditoria where organization_id is null;
  if sem_org <> 0 then
    raise exception 'auditoria sem organizacao: %; parar sem inventar outra fazenda', sem_org;
  end if;
end;
$$;

alter table public.fazenda alter column organization_id set not null;
alter table public.touros alter column organization_id set not null;
alter table public.animais alter column organization_id set not null;
alter table public.eventos alter column organization_id set not null;
alter table public.auditoria alter column organization_id set not null;

create unique index if not exists fazenda_org_unica on public.fazenda (organization_id);
create unique index if not exists touros_org_id_unica on public.touros (organization_id, id);
create unique index if not exists animais_org_id_unica on public.animais (organization_id, id);

alter table public.animais drop constraint if exists animais_pai_mesma_org;
alter table public.animais
  add constraint animais_pai_mesma_org
  foreign key (organization_id, pai)
  references public.touros (organization_id, id);

alter table public.animais drop constraint if exists animais_mae_mesma_org;
alter table public.animais
  add constraint animais_mae_mesma_org
  foreign key (organization_id, "maeAnimal")
  references public.animais (organization_id, id);

alter table public.animais drop constraint if exists animais_avo_materno_mesma_org;
alter table public.animais
  add constraint animais_avo_materno_mesma_org
  foreign key (organization_id, "avoMaternoAnimal")
  references public.animais (organization_id, id);

alter table public.animais drop constraint if exists animais_avo_materna_mesma_org;
alter table public.animais
  add constraint animais_avo_materna_mesma_org
  foreign key (organization_id, "avoMaternaAnimal")
  references public.animais (organization_id, id);

alter table public.animais drop constraint if exists animais_avo_paterno_mesma_org;
alter table public.animais
  add constraint animais_avo_paterno_mesma_org
  foreign key (organization_id, "avoPaternoAnimal")
  references public.animais (organization_id, id);

alter table public.animais drop constraint if exists animais_avo_paterna_mesma_org;
alter table public.animais
  add constraint animais_avo_paterna_mesma_org
  foreign key (organization_id, "avoPaternaAnimal")
  references public.animais (organization_id, id);

alter table public.eventos drop constraint if exists eventos_animal_mesma_org;
alter table public.eventos
  add constraint eventos_animal_mesma_org
  foreign key (organization_id, animal_id)
  references public.animais (organization_id, id)
  on delete cascade;

-- A trava uma_fazenda (id = 'fazenda') continua ate um pedido separado.
-- Ela nao impede a coluna organization_id. Tira-la e irreversivel sem restaurar o dump.
