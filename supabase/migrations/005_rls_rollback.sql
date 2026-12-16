-- DRAFT - NOT APPLIED
-- Volta as policies de eh_editor() que estao no schema.sql de main.

drop policy if exists fazenda_select on public.fazenda;
drop policy if exists fazenda_write on public.fazenda;
drop policy if exists touros_select on public.touros;
drop policy if exists touros_write on public.touros;
drop policy if exists animais_select on public.animais;
drop policy if exists animais_write on public.animais;
drop policy if exists eventos_select on public.eventos;
drop policy if exists eventos_write on public.eventos;
drop policy if exists auditoria_select on public.auditoria;

create policy fazenda_editor on public.fazenda
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

create policy touros_editor on public.touros
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

create policy animais_editor on public.animais
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

create policy eventos_editor on public.eventos
  for all to authenticated
  using (public.eh_editor())
  with check (public.eh_editor());

create policy auditoria_editor on public.auditoria
  for select to authenticated
  using (public.eh_editor());
