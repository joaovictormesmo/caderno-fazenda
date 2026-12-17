-- DRAFT - NOT APPLIED
-- So roda se 003 ainda nao tornou a coluna obrigatoria.

alter table public.auditoria drop column if exists organization_id;
alter table public.eventos drop column if exists organization_id;
alter table public.animais drop column if exists organization_id;
alter table public.touros drop column if exists organization_id;
alter table public.fazenda drop column if exists organization_id;
