-- DRAFT - NOT APPLIED
-- Devolve a leitura anonima das views e o bucket publico, como em schema.sql.
-- Nao restaura dados. Nao apaga a copia organizations/.

create or replace view public.caderno_fazenda
with (security_barrier = true, security_invoker = false) as
select id, nome, local, responsaveis, contato, created_at, updated_at
from public.fazenda;

create or replace view public.caderno_touros
with (security_barrier = true, security_invoker = false) as
select
  id, nome, raca, registro, central, "ancestraisInformados",
  foto, "fotoCredito", "fotoFonte", pai, mae, avos, bisavos, fontes,
  created_at, updated_at
from public.touros;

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
from public.animais;

create or replace view public.caderno_eventos
with (security_barrier = true, security_invoker = false) as
select
  id, animal_id, tipo, data, mes, kg, touro, "sexoCria",
  anotacao, rotulo, subtipo, fonte, ordem, created_at, updated_at
from public.eventos;

revoke all on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos from public, anon, authenticated;
grant select on public.caderno_fazenda, public.caderno_touros, public.caderno_animais, public.caderno_eventos to anon, authenticated;

grant select on public.auditoria to authenticated;

update storage.buckets set public = true where id = 'fotos';

drop policy if exists fotos_leitura on storage.objects;
create policy fotos_leitura on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'fotos');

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
