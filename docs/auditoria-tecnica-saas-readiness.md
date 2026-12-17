# Auditoria técnica — Caderno Fazenda

> Substituído, para decisão, por [plano-etapa-1.md](plano-etapa-1.md). O texto abaixo ficou como registro do que foi escrito sem o projeto Supabase. O plano novo corrige o que mudou com o PR #24 e com o estado informado do banco.


**Data:** 14/12/2026  
**Base analisada:** branch `main`, commit `3ed11cef0dee57a628cc93fc5fe9d73df9b1d0a3`  
**Branch deste documento:** `docs/auditoria-saas-readiness`

## 1. Objetivo e limite da auditoria

Avaliar a arquitetura existente e preparar a evolução do Caderno Fazenda de um caderno público de uma propriedade para um sistema privado, inicialmente usado por uma única propriedade, mas com fundação técnica preparada para múltiplas organizações no futuro.

Esta auditoria foi feita por leitura do repositório. Não houve acesso ao projeto Supabase, às configurações de autenticação, às políticas efetivamente instaladas em produção, aos dados reais do banco ou aos logs. Portanto, as conclusões sobre o banco descrevem o SQL versionado, não certificam o estado atual do ambiente remoto.

## 2. Resumo executivo

O repositório ainda representa um **site público de uma única fazenda com ferramentas de edição protegidas por uma lista de e-mails**, e não um sistema privado SaaS-ready.

O principal risco atual é a exposição de dados operacionais: o README documenta publicação via GitHub Pages, o arquivo `data/animais.json` contém registros detalhados de animais e a implementação tem fallback local quando o Supabase não fornece dados. O SQL também configura bucket público de fotos e views legíveis por usuários anônimos.

A base funcional tem valor e deve ser preservada: cadastro e histórico de animais, reprodução, produção leiteira, genealogia, fotos, exportação PDF, fila/offline e testes. A migração precisa ser incremental, sem reescrever esses domínios de negócio.

**Não foi feita nenhuma alteração no schema, no banco remoto, no frontend de produção ou nos dados.** Esta branch contém apenas este relatório de auditoria.

## 3. Inventário do repositório

A árvore da branch principal contém, entre outros:

- `index.html`, `css/estilos.css`: aplicação estática.
- `js/app.js`: interface e fluxo principal.
- `js/api.js`: integração Supabase e operações de dados.
- `js/adaptador.js`, `js/calculos.js`: adaptação e regras de domínio.
- `js/editor/*`: cadastro, lançamentos, fotos, fila e validações.
- `js/render/hoje.js`, `js/rotas.js`: renderização e navegação.
- `data/animais.json`: cópia estática do cadastro.
- `img/*`: imagens de animais e touros.
- `supabase/schema.sql`: definição versionada de tabelas, views, RLS e Storage.
- `scripts/migrar.js`: importação de dados e fotos para Supabase.
- `test/verificar.js`, `test/etapa0.js`: testes automatizados.
- `package.json`: scripts de migração e testes; dependências `@supabase/supabase-js` e `sharp`.

Não há, na árvore analisada, diretório de migrations SQL incrementais nem configuração de CI/testes de banco que demonstre execução automática das políticas.

## 4. Achados técnicos

### A-01 — Dados operacionais publicados no frontend
**Severidade: CRÍTICA**

O README identifica o projeto como site estático para mostrar animais a clientes e visitas e orienta publicar a pasta no GitHub Pages. O arquivo `data/animais.json` contém dados de fazenda, nomes/identificadores dos animais, datas de reprodução, histórico, produção leiteira, observações e genealogia. O próprio README alerta para não colocar informações particulares nesse JSON.

**Impacto:** qualquer dado colocado nesse arquivo é distribuído como ativo público do site/repositório. Tornar o repositório privado ou remover a página não apaga cópias já baixadas ou caches.

**Ação:** antes de usar o sistema com dados privados, decidir quais dados podem permanecer no histórico público. Preparar uma versão pública sem dados operacionais e mover o uso autenticado para leitura exclusiva do banco. Não apagar o JSON sem validar dependências e estratégia de backup.

### A-02 — Views do Supabase permitem leitura anônima
**Severidade: CRÍTICA**

No `supabase/schema.sql`, as views `caderno_fazenda`, `caderno_touros`, `caderno_animais` e `caderno_eventos` são criadas com `security_barrier=true, security_invoker=false`, e há concessão de SELECT para `anon` e `authenticated`.

**Impacto:** a leitura pública é intencional na arquitetura atual. RLS das tabelas-base não deve ser tratado como garantia de isolamento dessas views com `security_invoker=false`.

**Ação:** revisar o desenho das views na migração. A experiência privada deve exigir sessão autenticada e autorização de membro da organização; views devem usar semântica segura compatível com RLS (preferencialmente `security_invoker=true` quando aplicável) ou ser substituídas por consultas/tabelas com políticas explícitas. Revogar permissões anônimas após validar o novo cliente.

### A-03 — Modelo de dados força uma única fazenda
**Severidade: ALTA**

A tabela `fazenda` tem a restrição `uma_fazenda check (id = 'fazenda')`. As tabelas `animais`, `eventos` e `touros` não possuem `organization_id`.

**Impacto:** não há como particionar os dados entre propriedades sem alteração estrutural. A constraint atual impede múltiplas linhas de fazenda.

**Ação:** criar `organizations`, `profiles` e `organization_members`; adicionar `organization_id` às entidades de negócio; migrar os registros existentes para uma organização inicial; validar todas as relações e só então remover a constraint antiga. Não executar a migração sem backup e contagem de reconciliação.

### A-04 — Autorização depende de uma lista simples de editores
**Severidade: ALTA**

O SQL define `public.eh_editor()` verificando se `auth.uid()` está em `public.editores`. O frontend consulta essa lista para ativar funções de edição. O modelo não distingue proprietário, administrador, editor e leitor.

**Impacto:** não há gestão de membros por propriedade nem autorização granular por papel. A presença no frontend não é uma fronteira de segurança; a autorização precisa ser aplicada no banco.

**Ação:** introduzir papéis `owner`, `admin`, `editor`, `viewer` em `organization_members`, com funções SQL/RLS que validem o usuário autenticado e a organização do registro. O `organization_id` não pode ser confiado ao cliente.

### A-05 — Bucket de fotos público
**Severidade: ALTA**

O SQL cria o bucket `fotos` com `public=true`. As imagens podem ser acessadas por URL pública; o frontend constrói URLs em `/storage/v1/object/public/fotos/`.

**Impacto:** conhecer o endereço de uma imagem é suficiente para acessá-la, sem comprovar associação à propriedade.

**Ação:** criar bucket privado ou estratégia de acesso privado por organização, migrar objetos com caminho prefixado por organização e usar URLs assinadas ou download autenticado. Validar políticas de upload, leitura, atualização e exclusão. Não tornar o bucket privado antes de adaptar o frontend, pois isso quebraria imagens atuais.

### A-06 — Fallback para JSON pode mascarar falha de banco
**Severidade: ALTA**

O fluxo inicial em `js/app.js` chama `Api.carregarCaderno`; a camada de API mantém fallback para `data/animais.json` quando a leitura remota falha ou retorna vazia (conforme implementação atual da API).

**Impacto:** em um sistema privado, erro de autenticação, política RLS incorreta ou indisponibilidade do banco pode acabar mostrando uma cópia local potencialmente pública e desatualizada, em vez de falhar de forma fechada.

**Ação:** separar explicitamente modo público/demo de modo privado. Em produção privada, ausência de sessão, erro de autorização ou erro de rede deve mostrar estado de erro/login e nunca carregar dados operacionais do JSON. Manter fallback apenas em desenvolvimento ou demonstração com dados fictícios.

### A-07 — Migração atual não é uma migração multi-tenant
**Severidade: ALTA**

`scripts/migrar.js` importa registros para tabelas existentes e contém proteções contra sobrescrita, além de opção `--completar`. Os testes `test/etapa0.js` verificam que não apaga e não sobrescreve registros. O script não demonstra associação de registros a uma organização, nem migração transacional do schema.

**Impacto:** a proteção contra duplicação é útil, mas não garante integridade de uma migração para modelo multi-tenant. O uso de `ignoreDuplicates` pode deixar registros existentes sem atualizar; isso precisa ser uma decisão consciente de importação, não mecanismo geral de atualização.

**Ação:** manter o script legado para importação controlada, documentar sua finalidade e criar migrations SQL versionadas, idempotentes quando possível, com pré-condições, pós-condições, backup e plano de rollback. Atribuir organização aos dados existentes por migração explícita.

### A-08 — Identidade e auditoria precisam de escopo por organização
**Severidade: MÉDIA/ALTA**

Há tabela `auditoria` e registros de quem lançou/alterou. A auditoria é lida pelo frontend em contexto de editor. Não há escopo multi-tenant descrito no modelo atual.

**Impacto:** ao introduzir organizações, trilhas de auditoria precisam garantir que um membro de uma propriedade não veja os registros de outra.

**Ação:** adicionar `organization_id`, políticas de SELECT/INSERT adequadas e restrições para que ator e registro pertençam ao mesmo tenant. Preservar histórico legado.

### A-09 — Configuração pública do Supabase
**Severidade: INFORMATIVA**

`js/config.js` contém URL e chave pública/anon do Supabase. Isso é esperado em aplicações cliente Supabase, desde que a chave seja a publishable/anon key e que RLS esteja corretamente aplicada. Não deve existir `service_role` no frontend ou no repositório.

**Ação:** conferir no painel e no histórico do Git que nenhuma chave privilegiada ou senha foi commitada. Rotacionar qualquer segredo que tenha sido exposto. Usar variáveis locais para scripts administrativos e nunca incluí-las no bundle.

### A-10 — Cobertura de testes não prova isolamento de dados
**Severidade: MÉDIA**

Os testes existentes cobrem cálculos e proteções de importação. Não foi encontrada suíte que execute políticas RLS com dois usuários e duas organizações.

**Impacto:** os testes atuais não detectariam leitura, edição ou acesso a fotos entre propriedades.

**Ação:** adicionar testes de integração com dois tenants e usuários em papéis diferentes. Testar SELECT, INSERT, UPDATE, DELETE, views, Storage e referências cruzadas. Incluir testes negativos de acesso a IDs de outra organização.

## 5. O que deve ser preservado

A migração deve preservar as regras e dados de domínio existentes:

- Cadastro de animais, grupos e categorias.
- Histórico de partos, cios e inseminações.
- Cálculos reprodutivos e indicadores de lactação.
- Pesagens e consolidação da produção leiteira.
- Genealogia e cadastro de touros.
- Fotos, fichas PDF, fila de lançamentos e suporte offline, após revisão de segurança.
- Auditoria histórica e dados existentes.

Os testes de cálculo devem continuar passando antes e depois de qualquer mudança de arquitetura.

## 6. Arquitetura de destino recomendada

### Entidades estruturais

- `organizations`: uma linha inicial para a propriedade atual.
- `profiles`: dados básicos do usuário autenticado, sem duplicar credenciais.
- `organization_members`: relação usuário-organização e papel.
- `fazenda`: dados de identificação da propriedade, associados à organização.
- `animais`, `touros`, `eventos`, `auditoria`: todos com `organization_id`.

### Papéis iniciais

| Papel | Permissão |
| --- | --- |
| `owner` | Controle total da organização e gestão de membros |
| `admin` | Administração operacional e membros, sem transferir propriedade |
| `editor` | Criar e atualizar dados operacionais |
| `viewer` | Consultar dados sem alterar |

A primeira implantação pode ter apenas o proprietário como membro, mas o modelo já deve suportar os demais papéis.

### Regras obrigatórias de isolamento

1. Obter a organização autorizada a partir da sessão autenticada e de `organization_members`, nunca confiar em `organization_id` enviado pelo navegador.
2. Aplicar RLS em todas as tabelas com dados de tenant.
3. Impedir relações cruzadas com chaves estrangeiras compostas ou constraints equivalentes que incluam `organization_id`.
4. Proteger views, RPCs, funções, Storage e auditoria com o mesmo escopo.
5. Não expor dados operacionais via JSON, views anônimas, URLs públicas ou páginas estáticas.
6. Falhar de forma fechada: falha de autenticação/autorização não deve recorrer a dados locais.

## 7. Plano de execução

### Fase 0 — Preparação e inventário (atual)
- [x] Inspecionar árvore do branch principal.
- [x] Ler README, schema SQL, fluxo principal, migração, configuração e testes.
- [x] Registrar achados e riscos.
- [ ] Conferir o estado real do Supabase e suas políticas implantadas.
- [ ] Confirmar estratégia de visibilidade do GitHub Pages e do repositório.

### Fase 1 — Proteção e baseline
1. Fazer backup/exportação do banco e Storage.
2. Confirmar se o site está publicado e se o repositório é público.
3. Separar dados fictícios de dados reais e definir o que deve ser removido da distribuição pública.
4. Rodar `npm test` e guardar resultado de referência.
5. Confirmar ausência de service-role keys e outros segredos no histórico.

### Fase 2 — Fundação multi-tenant no banco
1. Criar migrations SQL incrementais e versionadas.
2. Criar `organizations`, `profiles`, `organization_members`.
3. Criar organização inicial e vincular o usuário proprietário.
4. Adicionar `organization_id` inicialmente nullable às tabelas existentes.
5. Preencher registros legados e validar contagens e referências.
6. Tornar `organization_id` NOT NULL, criar índices e constraints compostas.
7. Atualizar RLS e funções de autorização por papel.
8. Revisar views e remover leitura anônima.
9. Testar com dois tenants antes de qualquer liberação.

### Fase 3 — Storage privado
1. Definir política de nomes de objetos: `<organization_id>/<entidade>/<arquivo>`.
2. Criar bucket privado.
3. Migrar e validar fotos e metadados.
4. Atualizar frontend para URLs assinadas ou acesso autenticado.
5. Só então desativar o bucket público legado.

### Fase 4 — Aplicação e autenticação
1. Exigir login para acessar dados privados.
2. Resolver organização ativa pelo vínculo do usuário.
3. Remover fallback de produção para JSON.
4. Aplicar autorização por papel na interface como conveniência, mantendo RLS como autoridade.
5. Preservar os módulos atuais e adaptar consultas/alterações para escopo tenant.
6. Implementar estados claros para sessão expirada, sem acesso, erro de rede e organização sem dados.

### Fase 5 — Validação e entrega
- Testes de regressão de regras de negócio.
- Testes RLS com dois tenants e quatro papéis.
- Testes de Storage e URLs expiradas.
- Testes de importação, exportação PDF e fluxo offline.
- Revisão de acessibilidade, logs e mensagens de erro.
- Documentação de deploy, backup e recuperação.

### Fase futura — SaaS comercial
Billing, planos, assinaturas, limites de uso, onboarding self-service e painel de suporte ficam fora do escopo atual. A fundação de tenant e permissões deve permitir adicionar esses módulos depois sem implementá-los agora.

## 8. Itens que dependem de você / acesso externo

Não consigo verificar ou alterar apenas pelo repositório:

- Projeto Supabase remoto, tabelas reais, policies instaladas, Auth URL allowlist, usuários e bucket em produção.
- Exportar backup do banco e objetos do Storage.
- Confirmar se o GitHub Pages está habilitado e se o domínio está sendo usado.
- Decidir se o repositório deve continuar público. Essa decisão é diferente de proteger o banco: um repositório privado não substitui RLS e Storage privado.
- Definir qual usuário/e-mail deve ser o primeiro `owner` da organização. Não inserir e-mail presumido no SQL.

## 9. Critérios de aceite antes de considerar a base privada

- Usuário não autenticado não lê nenhum dado operacional.
- Usuário autenticado sem associação não lê nem altera dados.
- Usuário da organização A não acessa animais, eventos, auditoria ou fotos da organização B, mesmo conhecendo os IDs.
- Viewer não altera registros.
- Editor não administra membros nem configurações críticas.
- Admin não consegue transferir ou remover o owner.
- Não existe caminho de fallback para dados reais no JSON.
- Fotos não são acessíveis por URL pública permanente.
- Testes antigos de domínio continuam passando.
- Backup e procedimento de restauração foram testados.

---
**Conclusão:** o projeto tem uma base funcional aproveitável, mas não deve ser tratado como privado nem multi-tenant no estado atual. A primeira mudança de código deve ser uma preparação segura e revisável; as mudanças de schema e dados devem ocorrer somente após validar o ambiente Supabase e produzir backup recuperável.
