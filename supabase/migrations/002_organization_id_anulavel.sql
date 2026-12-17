-- APLICADO na etapa 3 reduzida, sem mudanca neste arquivo.
-- Acrescenta organization_id anulavel. A leitura anonima das views nao muda:
-- as views listam colunas e nao incluem esta.

alter table public.fazenda add column if not exists organization_id uuid references public.organizations (id);
alter table public.touros add column if not exists organization_id uuid references public.organizations (id);
alter table public.animais add column if not exists organization_id uuid references public.organizations (id);
alter table public.eventos add column if not exists organization_id uuid references public.organizations (id);
alter table public.auditoria add column if not exists organization_id uuid references public.organizations (id);

create index if not exists fazenda_organization_id_idx on public.fazenda (organization_id);
create index if not exists touros_organization_id_idx on public.touros (organization_id);
create index if not exists animais_organization_id_idx on public.animais (organization_id);
create index if not exists eventos_organization_id_idx on public.eventos (organization_id);
create index if not exists auditoria_organization_id_idx on public.auditoria (organization_id);
