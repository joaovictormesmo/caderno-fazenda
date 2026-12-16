-- DRAFT - NOT APPLIED
-- Nao apaga objetos. So tira as policies do prefixo novo.

drop policy if exists fotos_org_apaga on storage.objects;
drop policy if exists fotos_org_atualiza on storage.objects;
drop policy if exists fotos_org_escrita on storage.objects;
drop policy if exists fotos_org_leitura on storage.objects;
