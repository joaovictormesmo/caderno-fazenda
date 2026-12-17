-- DRAFT - NOT APPLIED
-- Devolve o gatilho sem organization_id. Nao apaga o valor ja preenchido.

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
