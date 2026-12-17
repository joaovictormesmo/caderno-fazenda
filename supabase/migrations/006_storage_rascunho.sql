-- APLICADO na etapa 3 reduzida, sem mudanca neste arquivo.
-- Nao torna o bucket privado. Nao apaga animais/*.webp.
-- A copia dos bytes nao e um INSERT em storage.objects: isso nao duplica o arquivo.
-- Na etapa 3, com o backup da lista dos 14 objetos, copiar pela API de Storage
-- (service_role so no script local, nunca no site) para:
--   organizations/{organization_id}/animals/{animal_id}/{arquivo}.webp
-- Documentos futuros, ainda sem tabela:
--   organizations/{organization_id}/documents/{arquivo}
-- So depois da copia conferida (14 objetos, mesmo tamanho) o 090 pode fechar o bucket.
-- A coluna animais.foto continua com o caminho estavel, nao com o link que expira.

-- Politica nova, somada a leitura publica atual. Nao remove fotos_leitura.
drop policy if exists fotos_org_leitura on storage.objects;
create policy fotos_org_leitura on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fotos'
    and name ~ '^organizations/[0-9a-fA-F-]{36}/'
    and public.is_member(split_part(name, '/', 2)::uuid)
  );

drop policy if exists fotos_org_escrita on storage.objects;
create policy fotos_org_escrita on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'fotos'
    and name ~ '^organizations/[0-9a-fA-F-]{36}/(animals|documents)/'
    and public.has_role(split_part(name, '/', 2)::uuid, array['owner', 'admin', 'editor'])
  );

drop policy if exists fotos_org_atualiza on storage.objects;
create policy fotos_org_atualiza on storage.objects
  for update to authenticated
  using (
    bucket_id = 'fotos'
    and name ~ '^organizations/[0-9a-fA-F-]{36}/'
    and public.has_role(split_part(name, '/', 2)::uuid, array['owner', 'admin', 'editor'])
  )
  with check (
    bucket_id = 'fotos'
    and name ~ '^organizations/[0-9a-fA-F-]{36}/(animals|documents)/'
    and public.has_role(split_part(name, '/', 2)::uuid, array['owner', 'admin', 'editor'])
  );

drop policy if exists fotos_org_apaga on storage.objects;
create policy fotos_org_apaga on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'fotos'
    and name ~ '^organizations/[0-9a-fA-F-]{36}/'
    and public.has_role(split_part(name, '/', 2)::uuid, array['owner', 'admin', 'editor'])
  );
