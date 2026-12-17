-- APLICADO. Nao rodar de novo.
-- Troca a autorizacao das tabelas do rebanho para o papel na organizacao.
-- NAO revoga o select anonimo das views. Isso so ocorre em 090, junto com o site novo.
-- Viewer le. Editor, admin e owner gravam o rebanho. Admin e owner gravam a marca.
-- Quem lancou (lancado_por, updated_by) nao entra em view nenhuma.

drop policy if exists fazenda_editor on public.fazenda;
drop policy if exists fazenda_select on public.fazenda;
drop policy if exists fazenda_write on public.fazenda;
create policy fazenda_select on public.fazenda
  for select to authenticated
  using (public.is_member(organization_id));
create policy fazenda_write on public.fazenda
  for all to authenticated
  using (public.has_role(organization_id, array['owner', 'admin']))
  with check (public.has_role(organization_id, array['owner', 'admin']));

drop policy if exists touros_editor on public.touros;
drop policy if exists touros_select on public.touros;
drop policy if exists touros_write on public.touros;
create policy touros_select on public.touros
  for select to authenticated
  using (public.is_member(organization_id));
create policy touros_write on public.touros
  for all to authenticated
  using (public.has_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists animais_editor on public.animais;
drop policy if exists animais_select on public.animais;
drop policy if exists animais_write on public.animais;
create policy animais_select on public.animais
  for select to authenticated
  using (public.is_member(organization_id));
create policy animais_write on public.animais
  for all to authenticated
  using (public.has_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists eventos_editor on public.eventos;
drop policy if exists eventos_select on public.eventos;
drop policy if exists eventos_write on public.eventos;
create policy eventos_select on public.eventos
  for select to authenticated
  using (public.is_member(organization_id));
create policy eventos_write on public.eventos
  for all to authenticated
  using (public.has_role(organization_id, array['owner', 'admin', 'editor']))
  with check (public.has_role(organization_id, array['owner', 'admin', 'editor']));

drop policy if exists auditoria_editor on public.auditoria;
drop policy if exists auditoria_select on public.auditoria;
create policy auditoria_select on public.auditoria
  for select to authenticated
  using (public.is_member(organization_id));

-- Insert da auditoria continua no gatilho security definer (dono da funcao).
-- Nao ha policy de insert para authenticated: o cliente nao grava auditoria a mao.
-- Nao ligar FORCE ROW LEVEL SECURITY sem uma policy para esse gatilho.
