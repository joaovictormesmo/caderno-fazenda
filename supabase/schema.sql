-- Caderno do Rebanho Santa Terezinha.
-- Rode este arquivo inteiro no SQL Editor do Supabase, uma vez.
-- O caderno não guarda gestão financeira nem credencial de acesso.
-- A coluna de quem lançou fica gravada e some da leitura pública.

create or replace function public.eh_editor()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return exists (
    select 1 from public.editores where user_id = auth.uid()
  );
end;
$$;

revoke all on function public.eh_editor() from public, anon;
grant execute on function public.eh_editor() to authenticated;

create or replace function public.tocar_atualizacao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

create table if not exists public.fazenda (
  id text primary key,
  nome text not null,
  local text,
  responsaveis text[] not null default '{}',
  contato text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  constraint uma_fazenda check (id = 'fazenda')
);

create table if not exists public.touros (
  id text primary key,
  nome text not null,
  raca text,
  registro text,
  central text,
  "ancestraisInformados" boolean not null default false,
  foto text,
  "fotoCredito" text,
  "fotoFonte" text,
  pai jsonb,
  mae jsonb,
  avos jsonb,
  bisavos jsonb,
  fontes jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create table if not exists public.animais (
  id text primary key,
  numero integer,
  nome text not null,
  grupo text not null check (grupo in ('vacas', 'novilhas', 'bezerros', 'bois')),
  categoria text,
  raca text,
  "dataCadastro" date,
  "dataIA" date,
  "gestacaoAtual" boolean not null default false,
  "ordemCria" text,
  observacoes text,
  foto text,
  "fotoPosicao" text,
  pai text references public.touros (id),
  "maeAnimal" text references public.animais (id),
  "maeNome" text,
  "maeFoto" text,
  "maeAncestraisInformados" boolean,
  "avoMaternoAnimal" text references public.animais (id),
  "avoMaternoNome" text,
  "avoMaternoFoto" text,
  "avoMaternaAnimal" text references public.animais (id),
  "avoMaternaNome" text,
  "avoMaternaFoto" text,
  "avoPaternoAnimal" text references public.animais (id),
  "avoPaternoNome" text,
  "avoPaternoFoto" text,
  "avoPaternaAnimal" text references public.animais (id),
  "avoPaternaNome" text,
  "avoPaternaFoto" text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create table if not exists public.eventos (
  id text primary key,
  animal_id text not null references public.animais (id) on delete cascade,
  tipo text not null check (tipo in ('parto', 'cio', 'ia', 'pesagem_peso', 'pesagem_leite', 'observacao')),
  data date,
  mes integer check (mes is null or mes > 0),
  kg numeric check (
    tipo not in ('pesagem_peso', 'pesagem_leite') or kg is not null
  ),
  touro text,
  "sexoCria" text,
  anotacao text,
  rotulo text,
  subtipo text check (subtipo is null or subtipo = 'servico'),
  fonte text check (fonte is null or fonte = 'planilha'),
  ordem integer not null default 0,
  lancado_por uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create index if not exists eventos_animal_tipo_idx
  on public.eventos (animal_id, tipo, data);

create table if not exists public.editores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.leitores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  tabela text not null,
  registro_id text not null,
  acao text not null check (acao in ('insert', 'update', 'delete')),
  quando timestamptz not null default now(),
  quem uuid
);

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

do $$
declare
  tabela text;
begin
  foreach tabela in array array['fazenda', 'touros', 'animais', 'eventos']
  loop
    execute format('drop trigger if exists tocar_%1$s on public.%1$I', tabela);
    execute format(
      'create trigger tocar_%1$s before update on public.%1$I
       for each row execute function public.tocar_atualizacao()',
      tabela
    );
    execute format('drop trigger if exists auditar_%1$s on public.%1$I', tabela);
    execute format(
      'create trigger auditar_%1$s after insert or update or delete on public.%1$I
       for each row execute function public.registrar_auditoria()',
      tabela
    );
  end loop;
end;
$$;

alter table public.fazenda enable row level security;
alter table public.touros enable row level security;
alter table public.animais enable row level security;
alter table public.eventos enable row level security;
alter table public.editores enable row level security;
alter table public.leitores enable row level security;
alter table public.auditoria enable row level security;

create or replace function public.pode_ler()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  return exists (select 1 from public.editores where user_id = auth.uid())
    or exists (select 1 from public.leitores where user_id = auth.uid());
end;
$$;

revoke all on function public.pode_ler() from public, anon;
grant execute on function public.pode_ler() to authenticated;

-- As views rodam como dono (security_invoker = false). O filtro é pode_ler().
-- updated_by e lancado_por ficam de fora.
create or replace view public.caderno_fazenda
with (security_barrier = true, security_invoker = false) as
select id, nome, local, responsaveis, contato, created_at, updated_at
from public.fazenda
where public.pode_ler();

create or replace view public.caderno_touros
with (security_barrier = true, security_invoker = false) as
select
  id, nome, raca, registro, central, "ancestraisInformados",
  foto, "fotoCredito", "fotoFonte", pai, mae, avos, bisavos, fontes,
  created_at, updated_at
from public.touros
where public.pode_ler();

create or replace view public.caderno_animais
with (security_barrier = true, security_invoker = false) as
select
  id, numero, nome, grupo, categoria, raca,
  "dataCadastro", "dataIA", "gestacaoAtual", "ordemCria",
  observacoes, foto, "fotoPosicao", pai,
  "maeAnimal", "maeNome", "maeFoto", "maeAncestraisInformados",
  "avoMaternoAnimal", "avoMaternoNome", "avoMaternoFoto",
  "avoMaternaAnimal", "avoMaternaNome", "avoMaternaFoto",
  "avoPaternoAnimal", "avoPaternoNome", "avoPaternoFoto",
  "avoPaternaAnimal", "avoPaternaNome", "avoPaternaFoto",
  created_at, updated_at
from public.animais
where public.pode_ler();

create or replace view public.caderno_eventos
with (security_barrier = true, security_invoker = false) as
select
  id, animal_id, tipo, data, mes, kg, touro, "sexoCria",
  anotacao, rotulo, subtipo, fonte, ordem, created_at, updated_at
from public.eventos
where public.pode_ler();

grant usage on schema public to anon, authenticated;

revoke all on public.fazenda, public.touros, public.animais, public.eventos, public.editores, public.leitores, public.auditoria from public, anon;
grant select on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos to authenticated;
grant select, insert, update, delete on public.fazenda, public.touros, public.animais, public.eventos, public.editores to authenticated;
grant select on public.leitores to authenticated;
grant select on public.auditoria to authenticated;
grant usage, select on sequence public.auditoria_id_seq to authenticated;

drop policy if exists fazenda_editor on public.fazenda;
create policy fazenda_editor on public.fazenda
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

drop policy if exists touros_editor on public.touros;
create policy touros_editor on public.touros
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

drop policy if exists animais_editor on public.animais;
create policy animais_editor on public.animais
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

drop policy if exists eventos_editor on public.eventos;
create policy eventos_editor on public.eventos
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

drop policy if exists editores_editor on public.editores;
create policy editores_editor on public.editores
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

drop policy if exists leitores_le on public.leitores;
create policy leitores_le on public.leitores
  for select to authenticated
  using (user_id = auth.uid() or public.eh_editor());

drop policy if exists leitores_editor on public.leitores;
create policy leitores_editor on public.leitores
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

drop policy if exists auditoria_editor on public.auditoria;
create policy auditoria_editor on public.auditoria
  for select to authenticated
  using (public.eh_editor());

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do update set public = false;

drop policy if exists fotos_leitura on storage.objects;
create policy fotos_leitura on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and public.pode_ler());

drop policy if exists fotos_editor_insere on storage.objects;
create policy fotos_editor_insere on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'fotos'
    and public.eh_editor()
  );

drop policy if exists fotos_editor_atualiza on storage.objects;
create policy fotos_editor_atualiza on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and public.eh_editor())
  with check (bucket_id = 'fotos' and public.eh_editor());

drop policy if exists fotos_editor_apaga on storage.objects;
create policy fotos_editor_apaga on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and public.eh_editor());

-- O script de migração (scripts/migrar.js) usa a chave service_role.
grant select, insert, update, delete on public.fazenda, public.touros, public.animais, public.eventos to service_role;
revoke all on function public.registrar_auditoria() from public, anon, authenticated;
revoke all on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos from public, anon, authenticated;
grant select on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos to authenticated;
