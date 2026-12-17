-- DRAFT - NOT APPLIED
-- So troca o texto gravado em foto. Nao apaga arquivo nem linha.
-- A copia dos 13 objetos e feita antes, pela API de Storage (scripts/copiar-fotos-org.js).
-- fundo-pasto.webp nao entra.
-- Gatilhos de usuario desligados neste UPDATE para nao gerar auditoria nem updated_at.

create temporary table mapa_fotos (
  antigo text primary key,
  novo text not null
);

insert into mapa_fotos (antigo, novo) values
  ('animais/discreta.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/animals/discreta/discreta.webp'),
  ('animais/honesta.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/animals/honesta/honesta.webp'),
  ('animais/legitima.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/animals/legitima/legitima.webp'),
  ('animais/solucao.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/animals/solucao/solucao.webp'),
  ('animais/beleza.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/ancestors/beleza.webp'),
  ('animais/resenha.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/ancestors/resenha.webp'),
  ('animais/vitrine.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/ancestors/vitrine.webp'),
  ('animais/fabrica-fiv-de-brasilia.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/ancestors/fabrica-fiv-de-brasilia.webp'),
  ('animais/fecula-fiv-mutum.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/ancestors/fecula-fiv-mutum.webp'),
  ('touros/lipe-fiv-f-mutum.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/bulls/lipe/lipe.webp'),
  ('touros/feriado-fiv-da-jgva.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/bulls/feriado/feriado.webp'),
  ('touros/feron-da-estiva.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/bulls/feron/feron.webp'),
  ('touros/rivendell-mfu-scotch.webp', 'organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/bulls/scotch/scotch.webp');

alter table public.animais disable trigger user;
alter table public.touros disable trigger user;

do $$
declare
  item record;
  prefixo text := 'https://ufybfrfliuvvgxbdropf.supabase.co/storage/v1/object/public/fotos/';
begin
  for item in select antigo, novo from mapa_fotos loop
    update public.animais set foto = item.novo
      where foto is not null and position(item.antigo in foto) > 0;
    update public.animais set "maeFoto" = item.novo
      where "maeFoto" is not null and position(item.antigo in "maeFoto") > 0;
    update public.animais set "avoMaternoFoto" = item.novo
      where "avoMaternoFoto" is not null and position(item.antigo in "avoMaternoFoto") > 0;
    update public.animais set "avoMaternaFoto" = item.novo
      where "avoMaternaFoto" is not null and position(item.antigo in "avoMaternaFoto") > 0;
    update public.animais set "avoPaternoFoto" = item.novo
      where "avoPaternoFoto" is not null and position(item.antigo in "avoPaternoFoto") > 0;
    update public.animais set "avoPaternaFoto" = item.novo
      where "avoPaternaFoto" is not null and position(item.antigo in "avoPaternaFoto") > 0;
    update public.touros set foto = item.novo
      where foto is not null and position(item.antigo in foto) > 0;
    update public.touros set mae = replace(replace(mae::text, prefixo || item.antigo, item.novo), '"' || item.antigo || '"', '"' || item.novo || '"')::jsonb
      where mae is not null and position(item.antigo in mae::text) > 0;
    update public.touros set pai = replace(replace(pai::text, prefixo || item.antigo, item.novo), '"' || item.antigo || '"', '"' || item.novo || '"')::jsonb
      where pai is not null and position(item.antigo in pai::text) > 0;
    update public.touros set avos = replace(replace(avos::text, prefixo || item.antigo, item.novo), '"' || item.antigo || '"', '"' || item.novo || '"')::jsonb
      where avos is not null and position(item.antigo in avos::text) > 0;
    update public.touros set bisavos = replace(replace(bisavos::text, prefixo || item.antigo, item.novo), '"' || item.antigo || '"', '"' || item.novo || '"')::jsonb
      where bisavos is not null and position(item.antigo in bisavos::text) > 0;
  end loop;
end;
$$;

alter table public.animais enable trigger user;
alter table public.touros enable trigger user;
