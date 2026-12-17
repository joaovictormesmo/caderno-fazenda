-- DRAFT - NOT APPLIED
-- SOMENTE no mesmo lancamento que publica o frontend com tela de entrada.
-- Antes disso, este arquivo deixa o site atual sem rebanho e sem foto.
-- Nao apaga linha nem arquivo. fundo-pasto.webp fica de fora.
-- Sao 13 copias, conferidas uma a uma. Os 4 animais ja podem estar copiados.
-- Rodar como um unico script: se faltar uma copia, nada disto fica.

do $$
declare
  org text := 'f967ca99-e6b9-41e9-98fa-f51b7cd6be0b';
  destino text;
  destinos text[] := array[
    'animals/discreta/discreta.webp',
    'animals/honesta/honesta.webp',
    'animals/legitima/legitima.webp',
    'animals/solucao/solucao.webp',
    'ancestors/beleza.webp',
    'ancestors/resenha.webp',
    'ancestors/vitrine.webp',
    'ancestors/fabrica-fiv-de-brasilia.webp',
    'ancestors/fecula-fiv-mutum.webp',
    'bulls/lipe/lipe.webp',
    'bulls/feriado/feriado.webp',
    'bulls/feron/feron.webp',
    'bulls/scotch/scotch.webp'
  ];
  faltando text := '';
begin
  foreach destino in array destinos loop
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'fotos'
        and name = 'organizations/' || org || '/' || destino
    ) then
      faltando := faltando || ' ' || destino;
    end if;
  end loop;
  if faltando <> '' then
    raise exception 'fotos incompletas:% ; parar sem fechar o bucket', faltando;
  end if;
end;
$$;

create or replace view public.caderno_fazenda
with (security_barrier = true, security_invoker = false) as
select id, nome, local, responsaveis, contato, created_at, updated_at, organization_id
from public.fazenda
where public.is_member(organization_id);

create or replace view public.caderno_touros
with (security_barrier = true, security_invoker = false) as
select
  id, nome, raca, registro, central, "ancestraisInformados",
  foto, "fotoCredito", "fotoFonte", pai, mae, avos, bisavos, fontes,
  created_at, updated_at, organization_id
from public.touros
where public.is_member(organization_id);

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
  created_at, updated_at, organization_id
from public.animais
where public.is_member(organization_id);

create or replace view public.caderno_eventos
with (security_barrier = true, security_invoker = false) as
select
  id, animal_id, tipo, data, mes, kg, touro, "sexoCria",
  anotacao, rotulo, subtipo, fonte, ordem, created_at, updated_at, organization_id
from public.eventos
where public.is_member(organization_id);

revoke all on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos from public, anon;
grant select on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos to authenticated;

revoke select on public.auditoria from authenticated;
grant select (id, tabela, registro_id, acao, quando, organization_id)
  on public.auditoria to authenticated;

update storage.buckets set public = false where id = 'fotos';

drop policy if exists fotos_leitura on storage.objects;
drop policy if exists fotos_editor_insere on storage.objects;
drop policy if exists fotos_editor_atualiza on storage.objects;
drop policy if exists fotos_editor_apaga on storage.objects;

create policy fotos_leitura on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fotos'
    and name ~ '^organizations/[0-9a-fA-F-]{36}/'
    and public.is_member(split_part(name, '/', 2)::uuid)
  );
