-- DRAFT - NOT APPLIED
-- SOMENTE no mesmo lancamento que publica o frontend com tela de entrada.
-- Antes disso, este arquivo deixa o site atual sem rebanho e sem foto.
-- Nao apaga linha nem arquivo. Os 14 originais em animais/ continuam no bucket.
-- Rodar como um unico script: se a conferencia das fotos falhar, nada disto fica.

do $$
declare
  originais int;
  copias int;
begin
  select count(*) into originais
  from storage.objects
  where bucket_id = 'fotos'
    and name like 'animais/%';
  select count(*) into copias
  from storage.objects
  where bucket_id = 'fotos'
    and name like 'organizations/%/animals/%';
  if originais < 14 or copias < 14 then
    raise exception 'fotos incompletas (originais %, copias %); parar sem fechar o bucket', originais, copias;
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
