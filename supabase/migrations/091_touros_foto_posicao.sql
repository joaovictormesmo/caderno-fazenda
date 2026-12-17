-- APLICADO em producao (touros_foto_posicao). Nao rodar de novo.
-- Os 4 touros permanecem; "fotoPosicao" nasce nula.
-- A coluna fica por ultimo na view, depois de organization_id.

alter table public.touros add column if not exists "fotoPosicao" text;

create or replace view public.caderno_touros
with (security_barrier = true, security_invoker = false) as
select
  id, nome, raca, registro, central, "ancestraisInformados",
  foto, "fotoCredito", "fotoFonte", pai, mae, avos, bisavos, fontes,
  created_at, updated_at, organization_id, "fotoPosicao"
from public.touros
where public.is_member(organization_id);
