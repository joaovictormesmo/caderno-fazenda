-- APLICADO na etapa 3 reduzida.
-- O cliente pode omitir organization_id: o banco usa a organizacao da sessao.
-- A coluna continua anulavel. Quem grava sem sessao (auth.uid nulo) fica com nulo.
-- Nao torna a coluna obrigatoria. Isso continua no 004, ainda nao aplicado.

alter table public.touros
  alter column organization_id set default public.organizacao_ativa();

alter table public.animais
  alter column organization_id set default public.organizacao_ativa();

alter table public.eventos
  alter column organization_id set default public.organizacao_ativa();
