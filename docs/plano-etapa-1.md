# Etapa 1 — diagnóstico e plano de execução

**Correção em 16/12/2026, já aprovada, detalhada em `docs/arquitetura-etapa-2.md`:** a Harmonia fica. A pesagem de 17 kg não é dela; a única pesagem dela é 100 kg em 03/12/2026. O 17 kg que existe é o da Discreta, mês 3, e permanece. Nada é apagado. O `user_id` que já está em `editores` vira `owner` da primeira organização. O site continua em JavaScript puro.

**Data:** 16/12/2026  
**Base lida:** `main` em `3ed11cef0dee57a628cc93fc5fe9d73df9b1d0a3` (inclui o PR #24, mesclado em 14/12/2026).  
**Este documento substitui**, para decisão, os rascunhos `docs/auditoria-tecnica-saas-readiness.md` e `docs/AUDITORIA_PREPARACAO_SAAS.md` do PR #25. Aqueles textos foram escritos sem o projeto Supabase. Aqui eles são corrigidos com o que o repositório realmente contém e com o estado informado do projeto `ufybfrfliuvvgxbdropf` (região `ca-central-1`).

Nada neste passo altera o site, o `schema.sql`, o banco ou as fotos. Nenhuma migração foi aplicada. A etapa estrutural só começa depois de aprovação explícita.

## 0. O que aconteceu com o pedido anterior de “só login”

Existe a branch `cursor/entrada-fechada-47d0`, commit `e22d8ef7b345fa13bfb7250d76d2cb100f80cf93`, em cima de `dcb6970` (antes do PR #24). Ela **não tem pull request** e **não está em `main`**.

Ela faria três coisas que este plano absorve, mas não deve ser mesclada nem executada como está:

- tela única de entrada e caderno só depois do login;
- tabela `leitores`, função `pode_ler()` e views sem leitura anônima;
- bucket `fotos` privado e links assinados.

O arquivo `supabase/acesso-fechado.sql` dessa branch **não está em `main`**. Aplicá-lo agora, antes do frontend novo publicado, esconderia o rebanho do site que ainda está no ar. Além disso a branch não tem organização, não acompanha o PR #24 e trata “leitor/editor” como listas globais, não como papéis de uma propriedade. O pedido de login fica incorporado às etapas 2, 3 e 4 abaixo. A branch antiga pode ser abandonada.

## 1. Fatos do banco informado e o que o repositório diz

O `supabase/schema.sql` de `main` **concorda** com o desenho descrito do projeto ao vivo. Não foi feita nenhuma consulta ao Supabase nesta etapa. Antes de qualquer migração, quem administra o projeto confere estes pontos no painel:

| Fato informado | O que o `schema.sql` de `main` diz | Conferir ao vivo antes de migrar |
| --- | --- | --- |
| Tabelas `fazenda` (1), `touros` (4), `animais` (10), `eventos` (56), `editores` (1), `auditoria` | As mesmas tabelas existem. `fazenda` tem `check (id = 'fazenda')`. Não há `organizations`, `profiles`, `organization_members` nem `leitores`. | Contagens: 30 `pesagem_leite` (incluindo 17 kg de Harmonia em 09/12/2026), 10 `pesagem_peso`, 9 `ia`, 5 `parto`, 1 `cio`, 1 `observacao`. |
| RLS ligado em todas | `enable row level security` em `fazenda`, `touros`, `animais`, `eventos`, `editores`, `auditoria`. | Confirmar que não há política extra ou tabela fora do SQL. |
| Anônimo lê só as views `caderno_*`, com `security_invoker = false`, sem `updated_by` nem `lancado_por` | Igual. O `grant select` final dessas views é `to anon, authenticated`. Como a view roda como dono, a RLS das tabelas **não** filtra essa leitura. | Confirmar que o anônimo não tem `select` direto nas tabelas. |
| Bucket `fotos` público para leitura; editores gravam; 14 WebP em `animais/` | `public = true` e política de leitura para `anon` e `authenticated`. Escrita só com `eh_editor()`. | Listar os 14 objetos e o caminho real (`animais/…`). |
| Migrações aplicadas: `schema_caderno_fazenda`, `endurecer_permissoes`, `service_role_migracao`, `auditoria_ignora_update_vazio` | O repositório tem um único `schema.sql`, não esses quatro nomes. O gatilho que ignora `UPDATE` só de `updated_at` **está** no `schema.sql` (`to_jsonb(new) - 'updated_at'`). | Bater o SQL instalado com o arquivo, não só o nome da migração. |
| Auth por link mágico; Site URL e redirect `https://joaovictormesmo.github.io/caderno-fazenda/**` | O cliente usa `signInWithOtp` com PKCE. A URL de redirect **não** está no Git. | Não mudar a allowlist até o frontend novo estar no mesmo endereço. |
| `auditoria` com cerca de 284 linhas da carga inicial e `quem` nulo, mais edições posteriores | A tabela existe. O site só mostra a auditoria para quem `souEditor()` aceita, e o texto é “conta do editor”, nunca o nome de quem lançou. | Não apagar essas linhas. `quem` nulo é histórico, não erro a “corrigir” inventando usuário. |

**Divergência que precisa de decisão antes da migração de dados:** o PR #24 tirou o animal Harmonia de `data/animais.json`. Em `main` o JSON tem **9** animais (`discreta`, `solucao`, `camponesa`, `receita`, `legitima`, `evidencia`, `honesta`, `boi`, `bezerro`) e **4** touros. O banco informado ainda tem **10** animais e o lançamento de 17 kg. Não apagar essa linha no banco só porque o JSON mudou. Na migração, o que está no banco é a fonte operacional; o JSON é cópia pública e fallback.

O proprietário no JSON continua sendo só Alexandre de Souza Martins. Isso não muda.

## 2. Diagnóstico do que está no repositório

Leitura estática de `main`. Sem executar o site contra o banco e sem rodar a suíte nesta etapa (nenhum código de aplicação foi alterado).

### 2.1 Estrutura

Site estático, sem framework e sem build obrigatório. GitHub Pages publica a pasta. Dependências de `package.json` (`@supabase/supabase-js`, `sharp`) servem só a `scripts/migrar.js`.

| Caminho | Papel real |
| --- | --- |
| `index.html` | Casca. Título genérico “Caderno”. Abre `js/config.js` e os scripts. Não há tela de login ocupando a página. |
| `css/estilos.css` | Visual claro único (PR #23). Outfit, areia, laranja, contraste para sol. Barra de ícones fixa no alto. Sem modo escuro. |
| `js/config.js` | URL e chave publishable/anon. Sem nome da fazenda, frase, proprietário ou foto de fundo. Sem `service_role`. |
| `js/app.js` | Ainda concentra ficha, PDF, navegação, sessão e a maior parte da tela. Carrega o rebanho **sem** exigir login. |
| `js/api.js` | Cliente Supabase, views `caderno_*`, magic link, `souEditor()`, gravação. Se a view falha ou volta vazia, cai no JSON. |
| `js/adaptador.js` | JSON ↔ linhas. Ida e volta coberta por teste. |
| `js/calculos.js` | Regras de gestação, D.L, janela 45–81, IEP, leite. PR #24 acrescentou duas regras com teste (ver abaixo). |
| `js/rotas.js` | Hash: visão, grupos, ficha, `#lancar`, `#novo`, `#animal/…/editar`. |
| `js/render/hoje.js` | Partos previstos, secagem, IA+21 e soma do leite, só com funções de `calculos.js`. Sem data: “em aberto”. |
| `js/editor/` | Lançamento rápido, fila offline, validação, formulário de animal, foto WebP no canvas. |
| `data/animais.json` | Cópia versionada do caderno. Pública se o repositório e o Pages estiverem públicos. |
| `supabase/schema.sql` | Um arquivo só. Não há pasta `supabase/migrations/`. |
| `scripts/migrar.js` | Carga inicial. Depois do PR #24, não apaga e, com rebanho já presente, só completa com `ignoreDuplicates` (`--completar`). |
| `test/verificar.js`, `test/etapa0.js` | Regras, adaptador, textos e proteções da carga. Não há teste de RLS nem de dois usuários. |

Não existe CI no repositório que aplique SQL nem que suba o Pages.

### 2.2 Implementado

- Cadastro de animais, grupos, peso, leite, reprodução e genealogia, lidos do banco (views) com fallback no JSON.
- Cálculos no navegador: IA+21, parto = IA+284, secagem = parto−64, D.L, janela 45–81, IEP, pico, média, acumulada estimada. A estimativa não é apresentada como pesagem.
- Curva de lactação quando há duas pesagens com data; senão “em aberto”.
- Painel de hoje, fichas, PDF de **um** animal no aparelho (`Baixar PDF`, `js/vendor/jspdf.umd.min.js`, fontes Outfit).
- Login opcional por link mágico. Sessão persiste (`persistSession: true`) até Sair.
- Quem está em `editores` vê faixa “Modo edição”, lança, cria, edita, envia foto e exclui com confirmação na página (sem `confirm()`).
- Fila `localStorage` para lançamento sem rede.
- Auditoria no banco; na ficha do editor aparece data e “conta do editor”. `lancado_por` e `updated_by` não entram nas views e não aparecem na tela.
- Site só claro, com `color-scheme: light`.

O PR #24, já em `main`, mudou regra de negócio de propósito e com teste em `test/etapa0.js`:

- parto com data posterior à IA encerra a gestação (`Parto realizado`);
- o D.L usa o parto mais novo, não só `leite.dataParto`;
- uma IA mais nova que a do cadastro, e não anterior ao último parto, propõe gravar `dataIA`, `gestacaoAtual: true` e, se a categoria diz “vazia”, trocar por “inseminada”.

Essas regras ficam. Não se mexe em fórmula nesta etapa.

### 2.3 Incompleto (não está quebrado; não foi feito)

- Uma organização na experiência e várias no banco. Não há `organization_id`.
- Papéis owner, admin, editor e viewer. Só existe “está em `editores`” ou não.
- Tela de entrada obrigatória. Visitante anônimo vê o rebanho.
- Dashboard com totais pedidos (vacas, novilhas, bezerros, bois, lactação, prenhes, vazias), evolução do rebanho, filtros de período, busca global, notificações.
- Módulo de rebanho com paginação, ordenação completa, abas da ficha no formato pedido e edição rápida em linha. Há ficha única, busca não global e formulário de cadastro.
- Calendário mês/semana/dia. O “hoje” é uma lista, não um calendário.
- Central de relatórios, exportação CSV, PDF de listas (rebanho, reprodução, produção, genealogia, pesagens).
- Administração na tela: marca, usuários, papéis, preferências, auditoria geral.
- Diagnóstico de gestação como tipo próprio. Os tipos de `eventos` são só `parto`, `cio`, `ia`, `pesagem_peso`, `pesagem_leite`, `observacao`. Serviço antigo vira `ia` com `subtipo = servico`.
- Documentos privados. Não há tabela nem pasta de documentos.
- Código de planos, assinatura, limite, onboarding ou superadmin. Correto não ter: fica para depois, sem biblioteca de pagamento.

### 2.4 Frágil ou inseguro para o produto pedido

1. **Leitura anônima é real.** Views com `security_invoker = false` mais `grant select … to anon` entregam o caderno a quem tiver a chave publishable. A RLS das tabelas não segura essa view.
2. **Fotos públicas.** URL em `/storage/v1/object/public/fotos/` não exige sessão.
3. **Fallback do JSON.** `carregarCaderno` em `js/api.js`, se a view falha ou volta sem animais, mostra `data/animais.json` e o aviso “Dados podem estar desatualizados”. Num caderno fechado isso vaza a cópia pública e esconde a falha.
4. **JSON e imagens no Git e no Pages** continuam baixáveis mesmo depois de fechar o banco, até serem retirados da publicação. Isso é decisão de publicação, separada do SQL.
5. **Um editor global.** `eh_editor()` não sabe de qual propriedade é a linha. Não há como impedir, no modelo atual, que o mesmo mecanismo futuro misture duas fazendas.
6. **`organization_id` vindo do navegador** não existe ainda; quando existir, não pode ser a fonte da autorização.
7. **Auditoria inicial com `quem` nulo** não identifica a pessoa da carga. Não preencher isso com um nome inventado.
8. **Harmonia** no banco e ausente no JSON. Tratar como dado real até decisão. Não gerar de novo e não apagar na migração.
9. **Testes não provam isolamento.** `verificar.js` e `etapa0.js` não abrem dois usuários nem duas organizações.
10. **PDF e impressão.** Existe ficha PDF por animal, gerada no clique, com os números da tela. Existe `@media print` para esconder moldura na impressão do navegador. Não existe página de impressão do rebanho inteiro nem exportação CSV. O PDF continua possível depois do login porque usa os dados já carregados na memória e as fontes locais; a foto dentro do PDF depende da URL da imagem continuar legível para quem está logado (hoje a URL é pública; no desenho novo será link assinado).

## 3. Modelo atual e modelo alvo

### 3.1 Hoje

- `fazenda`: uma linha obrigatória `id = 'fazenda'`. Nome, local, `responsaveis` (texto[]), contato.
- `touros`: id texto. Pedigree em jsonb (`pai`, `mae`, `avos`, `bisavos`, `fontes`). Sem fazenda.
- `animais`: id texto. Genealogia em colunas (`pai` → touros, mãe e avós como animal ou texto). Foto é texto (caminho ou URL).
- `eventos`: id texto estável (`animal|tipo|data|…`). Tipos fechados na lista da seção 2.3. `lancado_por` existe e não sai na view.
- `editores`: `user_id` → `auth.users`. Sem papel e sem fazenda.
- `auditoria`: tabela, id do registro, ação, quando, quem. Sem fazenda.
- Storage: bucket `fotos`, objetos atuais informados em `animais/*.webp`.

Nomes de coluna abaixo são os do `schema.sql` lido. Não se cria coluna “porque o alvo usa esse nome” sem este desenho aprovado.

### 3.2 Alvo (uma propriedade na tela, várias no banco)

Uma organização real: a fazenda que já está no banco. Nenhuma organização de demonstração.

```sql
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  document_number text,
  address text,
  city text,
  state text,
  phone text,
  email text,
  logo_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
```

`document_number`, telefone e e-mail da organização ficam nulos se não existirem. Não se inventa CNPJ nem e-mail.

Papéis, do mais estreito ao mais largo:

| Papel | Pode |
| --- | --- |
| `viewer` | Ler o caderno da própria organização. Não grava. |
| `editor` | Ler e lançar animal, evento, peso, leite e foto. Não mexe em membros nem na marca. |
| `admin` | O que o editor faz, mais dados da propriedade, marca e membros que não sejam `owner`. |
| `owner` | O que o admin faz, mais transferir ou remover outro owner. A primeira versão pode exigir que sempre reste um owner. |

`editores` não é apagada no primeiro passo. O usuário que já está lá vira `owner` ou `editor` da primeira organização, por decisão de quem aprova (não por chute de e-mail). `leitores` do rascunho não mesclado não entra: o papel `viewer` cobre isso.

`organization_id uuid not null` passa a existir, depois do preenchimento, em tudo que é da fazenda:

- `fazenda` (a linha atual aponta para a única organização);
- `touros`, `animais`, `eventos`, `auditoria`;
- no futuro: documentos, relatórios gravados, fila se um dia sair do aparelho.

Não entra em `organizations`, `profiles`, `organization_members` nem em `auth.users`. Catálogo global de raça ou de tipo de evento só nasce se houver justificativa; hoje raça é texto no animal e tipo é `check` em `eventos`. Não se cria catálogo fictício.

A organização ativa **não** vem de um campo enviado pelo navegador. Funções `security definer` leem `auth.uid()` e `organization_members`:

```sql
create or replace function public.orgs_do_usuario()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id
  from public.organization_members
  where user_id = auth.uid();
$$;

create or replace function public.papel(org uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.organization_members
  where user_id = auth.uid()
    and organization_id = org;
$$;
```

RLS, em cada tabela com `organization_id`:

- `SELECT`: `organization_id in (select public.orgs_do_usuario())`;
- `INSERT` e `UPDATE`: o mesmo, e `papel(organization_id) in ('owner','admin','editor')` (admin/owner nas tabelas de membros e de marca);
- `DELETE`: igual à escrita, com confirmação na tela; no banco, viewer não passa.

Views `caderno_*`: ou passam a `security_invoker = true` e herdam a RLS, ou continuam `security_invoker = false` **e** filtram com `where organization_id in (select public.orgs_do_usuario())`. O segundo jeito é o que já se sabe fazer com `security_invoker = false`. Anônimo perde o `GRANT SELECT`. Sem sessão, a função devolve conjunto vazio.

Integridade entre organizações: não basta a coluna. É preciso impedir touro de uma fazenda em animal de outra, e evento de uma fazenda em animal de outra. Caminho proposto, sem dropar a chave primária de texto no primeiro movimento:

- `unique (organization_id, id)` em `animais` e em `touros`;
- `eventos.organization_id` igual ao do animal, com chave estrangeira composta `(organization_id, animal_id)` → `animais (organization_id, id)`;
- `animais.pai` (touro) com a mesma ideia, quando `pai` não for nulo.

Isso é a parte que precisa de aprovação: mexe em chave e em dado já gravado. Não se faz no escuro.

Storage, sem apagar os 14 arquivos atuais:

- destino novo: `organizations/{organization_id}/animals/{animal_id}/…`;
- documentos futuros: `organizations/{organization_id}/documents/…`;
- cópia dos objetos `animais/*.webp` para o prefixo novo, conferindo os 14, e só então o bucket deixa de ser público;
- leitura com link assinado curto, só se `pode` ler aquela organização;
- a coluna `foto` guarda o caminho estável, não o link que expira.

Quem lançou continua em `lancado_por` / `updated_by` / `auditoria.quem` e fora da tela.

Nada de coluna de senha, banco, cartão ou plano. `settings` jsonb fica para preferência da propriedade (texto, fuso), não para segredo.

## 4. Sequência de migração (ainda não executar)

0. **Parar e perguntar** se alguma linha não der para ligar à fazenda atual. No inventário informado, tudo que existe é dessa fazenda. Harmonia incluída, até que se diga o contrário.
1. **Backup lógico** do banco (dump) e lista dos 14 objetos do bucket, com tamanho. Guardar fora do Git. Provada a leitura do dump antes de seguir.
2. Criar `organizations`, `profiles`, `organization_members` vazios de organização fictícia. Inserir **uma** organização com o nome já gravado em `fazenda` (não um nome novo).
3. Inserir o membro do `editores` existente com o papel aprovado (`owner` ou `editor`). O `user_id` é o que já está na tabela, lido no backup, não digitado de memória neste documento.
4. Acrescentar `organization_id` **anulável**. Preencher com o id da única organização. Contar de novo: 1 fazenda, 4 touros, 10 animais, 56 eventos, e a auditoria inteira (as ~284 mais as posteriores). Se a conta não fechar, parar.
5. Índices e `NOT NULL`. Chaves compostas da seção 3.2. RLS nova. Views sem anônimo.
6. Copiar fotos para o prefixo da organização. Site passa a pedir link assinado. Só depois `public = false` no bucket. Se o site publicado ainda usar URL pública, esse passo quebra as fotos: ele sai **junto** com o frontend, não antes.
7. Teste no banco, com dois usuários de laboratório em duas organizações (a segunda pode ser criada só no teste e removida no fim, sem dado do rebanho real). Usuário da A não lê nem grava linha da B, mesmo com o id na mão.
8. **Rollback:** restaurar o dump se a contagem ou o teste falhar antes de apagar qualquer coisa. Não há `drop table` neste plano. A constraint `uma_fazenda` só sai depois que a linha antiga aponta para a organização e o teste passou. Objetos velhos `animais/*.webp` permanecem até a cópia nova ser conferida; apagá-los é outro pedido.

Migrações seguintes entram como arquivos numerados em `supabase/` (o `schema.sql` único não escala). Cada arquivo é incremental, comentado, e não é colado no projeto ao vivo sem o passo de aprovação.

O script `scripts/migrar.js` não vira a migração multi-tenant. Ele continua sendo a carga antiga, que não deve rodar de novo em cima do banco já cheio sem `--completar`, e mesmo assim não reescreve linha existente.

## 5. Frontend: continuar em JavaScript puro

Recomendação: **não** trocar para React ou Next.js nesta série.

- O site é GitHub Pages, sem servidor. Next.js pede hospedagem com build ou servidor. Isso muda o endereço, o login e o risco de derrubar o que está no ar.
- `calculos.js` e `adaptador.js` já são a regra e o formato. Reescrever em componente não deixa o número mais certo.
- O que falta é cortar `js/app.js` em módulos (ficha, PDF, sessão, listas) e uma tela de entrada. Dá para fazer no modelo atual.
- Um framework só se justificaria se a administração e os relatórios passassem a doer demais para manter à mão. Isso se reavalia na etapa 9, com o banco já isolado, não agora.

Aparência pedida, quando a etapa visual for aprovada: verde-floresta, oliva, off-white, branco, cinza neutro, acento terracota, vermelho só para alerta. Pouca sombra, pouco movimento, só claro. Menu: Dashboard, Rebanho, Reprodução, Produção leiteira, Genealogia, Touros, Calendário, Relatórios, Administração, Configurações. Cabeçalho com o nome da propriedade ativa (resolvido no servidor), busca, avisos, conexão, pessoa e atalhos. Isso **não** entra neste PR.

Login obrigatório e tela só de marca ficam na mesma entrega que retira o `GRANT` anônimo e o bucket público. Uma sem a outra quebra o site ou deixa o dado aberto.

Marca (nome, frase curta, proprietário mostrado, foto de fundo) em `js/config.js`, não espalhada no HTML. O proprietário mostrado continua sendo só o que estiver nessa configuração e em `fazenda.responsaveis`. Nenhum outro nome.

## 6. Etapas, commits separados, e o que precisa de aprovação

Cada etapa abaixo é um conjunto de commits na própria branch, com PR para `main` **sem mesclar** até aprovação. No fim de cada uma: arquivos, o que passou a existir, testes rodados, problemas, decisão técnica. Mudança que apaga ou fecha o site no ar para e espera resposta.

| Etapa | Entrega | Aprovação antes de |
| --- | --- | --- |
| 1. Auditoria | Este documento. | Nada de banco. |
| 2. Arquitetura | SQL desenhado em arquivo, ainda sem aplicar. Papéis e helpers revistos em leitura. | Aplicar no projeto. |
| 3. Migração | Backup, uma organização, `organization_id`, RLS, views sem anônimo, fotos copiadas, testes de duas organizações. | `NOT NULL`, tirar `uma_fazenda`, `public = false` no bucket, qualquer `DELETE`. |
| 4. Sistema visual | Tokens da paleta, componentes, só claro. Sem página morta. | Publicar por cima do site atual. |
| 5. Dashboard | Totais e gráficos só com dado real. Sem número de enfeite. | — |
| 6. Rebanho | CRUD, busca, filtro, ordem, página, abas, foto, histórico. | Exclusão em massa. |
| 7. Reprodução e leite | Regras atuais intactas; calendário operacional mínimo do que já é calculado; pesagem distinta de estimativa. | Qualquer mudança em `calculos.js`. |
| 8. Genealogia e calendário | Árvore até bisavós com “não informado”; calendário mês/semana/dia. | — |
| 9. Administração | Propriedade, marca, membros, papéis, auditoria na tela. | Promover ou tirar o owner. |
| 10. Testes | CRUD, cálculos, leite, reprodução, genealogia, upload, auth, RLS no banco (A não lê B), integridade, fila. | — |
| 11. Publicação | Pages no mesmo endereço do redirect já cadastrado, junto com o SQL da etapa 3. | Ligar o DNS ou trocar o Pages. |

Fora destas etapas, de propósito: cobrança, plano, assinatura, limite comercial, onboarding automático, superadmin, pagamento. A pasta e os papéis ficam capazes de receber isso sem biblioteca agora.

## 7. Riscos

- Fechar a view ou o bucket **antes** do JavaScript novo publicado deixa o site atual em branco ou sem foto.
- Mesclar a branch `cursor/entrada-fechada-47d0` por cima de `main` perde o PR #24 ou exige rebase, e o SQL dela não isola organizações.
- Apagar Harmonia no banco para “igualar o JSON” perde um lançamento real.
- Preencher `auditoria.quem` nulo com um usuário inventa autoria.
- `security definer` mal escrito (sem `search_path` fixo, ou aceitando o id de organização que o cliente mandou) abre o que a RLS fechou.
- O JSON público já foi publicado. Fechar o banco não recolhe cópia antiga. Decisão à parte: o que pode continuar no Git.

## 8. O que este PR não faz

Não altera `js/`, `css/`, `index.html`, `data/`, `supabase/schema.sql` nem `scripts/`. Não roda SQL. Não mescla. Não cria organização. Não move foto.
