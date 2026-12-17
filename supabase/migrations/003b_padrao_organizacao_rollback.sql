-- So desfaz o default. Nao apaga organization_id ja gravado.

alter table public.eventos alter column organization_id drop default;
alter table public.animais alter column organization_id drop default;
alter table public.touros alter column organization_id drop default;
