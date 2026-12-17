-- DRAFT - NOT APPLIED
-- Devolve a URL publica antiga. Nao apaga a copia em organizations/.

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
  url text;
begin
  for item in select antigo, novo from mapa_fotos loop
    url := prefixo || item.antigo;
    update public.animais set foto = url where foto = item.novo;
    update public.animais set "maeFoto" = url where "maeFoto" = item.novo;
    update public.animais set "avoMaternoFoto" = url where "avoMaternoFoto" = item.novo;
    update public.animais set "avoMaternaFoto" = url where "avoMaternaFoto" = item.novo;
    update public.animais set "avoPaternoFoto" = url where "avoPaternoFoto" = item.novo;
    update public.animais set "avoPaternaFoto" = url where "avoPaternaFoto" = item.novo;
    update public.touros set foto = url where foto = item.novo;
    update public.touros set mae = replace(mae::text, item.novo, url)::jsonb
      where mae is not null and position(item.novo in mae::text) > 0;
    update public.touros set pai = replace(pai::text, item.novo, url)::jsonb
      where pai is not null and position(item.novo in pai::text) > 0;
    update public.touros set avos = replace(avos::text, item.novo, url)::jsonb
      where avos is not null and position(item.novo in avos::text) > 0;
    update public.touros set bisavos = replace(bisavos::text, item.novo, url)::jsonb
      where bisavos is not null and position(item.novo in bisavos::text) > 0;
  end loop;
end;
$$;

alter table public.animais enable trigger user;
alter table public.touros enable trigger user;
