-- Fecha o caderno: só editor ou leitor lê. O espaço fotos fica privado.
-- Rode este arquivo no SQL Editor depois que o site novo estiver publicado.
-- Rodar antes disso esconde o rebanho no site que ainda está no ar.

create table if not exists public.leitores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.leitores enable row level security;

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

revoke all on public.leitores from public, anon;
grant select on public.leitores to authenticated;

revoke all on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos from public, anon, authenticated;
grant select on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos to authenticated;

drop policy if exists leitores_le on public.leitores;
create policy leitores_le on public.leitores
  for select to authenticated
  using (user_id = auth.uid() or public.eh_editor());

drop policy if exists leitores_editor on public.leitores;
create policy leitores_editor on public.leitores
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do update set public = false;

drop policy if exists fotos_leitura on storage.objects;
create policy fotos_leitura on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and public.pode_ler());
