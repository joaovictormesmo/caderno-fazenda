-- APLICADO na etapa 3 reduzida, com o nome etapa3_000_backup_tabelas.
-- Copia de seguranca dentro do banco. Nao entra na API (schema fora do exposed schemas).
-- Nao apaga o rebanho. Nao lista nomes de arquivo inventados: a copia le storage.objects.

create schema if not exists backup_etapa3;

create table if not exists backup_etapa3.fazenda as
select * from public.fazenda;

create table if not exists backup_etapa3.touros as
select * from public.touros;

create table if not exists backup_etapa3.animais as
select * from public.animais;

create table if not exists backup_etapa3.eventos as
select * from public.eventos;

create table if not exists backup_etapa3.editores as
select * from public.editores;

create table if not exists backup_etapa3.auditoria as
select * from public.auditoria;

create table if not exists backup_etapa3.storage_fotos as
select
  id,
  bucket_id,
  name,
  created_at,
  updated_at,
  metadata
from storage.objects
where bucket_id = 'fotos';

revoke all on schema backup_etapa3 from public, anon, authenticated;
revoke all on all tables in schema backup_etapa3 from public, anon, authenticated;

alter table backup_etapa3.fazenda enable row level security;
alter table backup_etapa3.touros enable row level security;
alter table backup_etapa3.animais enable row level security;
alter table backup_etapa3.eventos enable row level security;
alter table backup_etapa3.editores enable row level security;
alter table backup_etapa3.auditoria enable row level security;
alter table backup_etapa3.storage_fotos enable row level security;
