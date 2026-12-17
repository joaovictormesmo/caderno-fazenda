-- APLICADO. Nao rodar de novo.
-- Aplicar ANTES do 004, e antes de novos lancamentos, no mesmo corte do frontend.
-- O gatilho ainda em producao nao grava organization_id. Cada edicao nova deixa
-- a auditoria com organizacao nula. Este arquivo corrige o gatilho e preenche
-- as linhas nulas. quem nao e alterado.
-- Registro que ainda existe: copia a organizacao da linha viva.
-- Registro apagado: liga a unica organizacao. Se houver mais de uma, para.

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
  if org is null then
    org := public.organizacao_ativa();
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
where a.organization_id is null
  and a.tabela = 'fazenda'
  and a.registro_id = f.id;

update public.auditoria a
set organization_id = t.organization_id
from public.touros t
where a.organization_id is null
  and a.tabela = 'touros'
  and a.registro_id = t.id;

update public.auditoria a
set organization_id = n.organization_id
from public.animais n
where a.organization_id is null
  and a.tabela = 'animais'
  and a.registro_id = n.id;

update public.auditoria a
set organization_id = e.organization_id
from public.eventos e
where a.organization_id is null
  and a.tabela = 'eventos'
  and a.registro_id = e.id;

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
    raise exception 'auditoria sem organizacao: %; ha mais de uma organizacao ou o registro nao casa; parar', sem_org;
  end if;
end;
$$;
