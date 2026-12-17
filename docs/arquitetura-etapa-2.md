# Etapa 2 — arquitetura

**Estado em 16/12/2026, depois da etapa 3 reduzida:** já estão no projeto `ufybfrfliuvvgxbdropf` o backup `etapa3_000_backup_tabelas` (schema `backup_etapa3`, fora da API), `001`, `002`, `003` (com gatilhos pausados no preenchimento e as 8 linhas órfãs de auditoria ligadas à organização, `quem` intacto), `003b` (default `organizacao_ativa()` em touros, animais e eventos) e `006`. Organização `f967ca99-e6b9-41e9-98fa-f51b7cd6be0b`, nome Rebanho Santa Terezinha, slug `fazenda`. Contagens: fazenda 1, touros 4, animais 10, eventos 55, editores 1, auditoria 288, fotos 14. Harmonia segue sem pesagem de leite. Ainda não aplicados: `003c`, `004`, `005`, `090`. O `003c` precisa entrar antes de novos lançamentos, porque o gatilho atual grava auditoria com `organization_id` nulo.

**Decisões já dadas em 16/12/2026**

- A Harmonia continua. Não há pesagem de leite de 17 kg dela para apagar: no banco conferido ela só tem pesagem de peso de 100 kg em 2026-12-03. O único evento de 17 kg é o da Discreta, mês 3, e fica. O plano da etapa 1 dizia o contrário; esta nota corrige.
- O JSON de fallback ainda existe, então a Harmonia voltou para `data/animais.json` com o registro que o PR #24 tinha tirado (novilha, 100 kg, 2026-12-03, sem leite, genealogia em branco, sem foto).
- O `user_id` que já está em `editores` vira `owner` da primeira organização. O identificador está só em `supabase/migrations/003_preencher_organizacao.sql`. Este texto não traz nome nem e-mail.
- O site continua em JavaScript puro, no GitHub Pages.
- Leitura anônima e bucket público só caem no mesmo lançamento que publica a tela de entrada. Isso é o arquivo `090`, não os arquivos `001`–`006`.

O proprietário mostrado continua sendo só Alexandre de Souza Martins, vindo de `fazenda.responsaveis` e do JSON. Não há cobrança, plano nem segredo em `settings`.

## 1. Modelo

Uma organização real, a fazenda que já está no banco. Nenhuma organização de demonstração. Nome e endereço copiados da linha `fazenda` (`nome`, `local`). Cidade, estado, documento, telefone e e-mail da organização ficam nulos. O slug é `fazenda`, o mesmo id da linha atual. Não se inventa outro nome.

### 1.1 Tabelas novas

`organizations`, `profiles`, `organization_members`, como no plano da etapa 1, com um acréscimo: `profiles.active_organization_id`. Esse campo é a preferência de quem pertence a mais de uma organização. Com uma só, `organizacao_ativa()` devolve essa única filiação mesmo se o campo estiver nulo. O isolamento **não** lê esse campo. Cada linha do rebanho vale pelo `organization_id` dela.

Papéis, do mais estreito ao mais largo:

| Papel | Pode |
| --- | --- |
| `viewer` | Ler o caderno da própria organização. Não grava. |
| `editor` | Ler e lançar animal, touro, evento, peso, leite e foto. Não altera a marca nem membros. |
| `admin` | O que o editor faz, mais a linha `fazenda` (nome, local, responsáveis, contato) e membros `editor` ou `viewer`. Não cria, transfere nem remove `owner`. |
| `owner` | O que o admin faz, mais nomear ou remover outro `owner`. A organização não fica sem um `owner`. |

Não há política de `INSERT` em `organizations` para o navegador. A segunda organização, quando existir, nasce num SQL revisto, não num botão. Não há `DELETE` da organização pelo cliente.

`editores` permanece. O site atual ainda pergunta `souEditor()` nessa tabela, e as políticas antigas de foto ainda usam `eh_editor()` até o arquivo `090`. A partir do `005`, quem está só em `editores` e não é membro deixa de gravar o rebanho. Hoje há uma linha; o `003` para se a contagem não for exatamente essa.

### 1.2 Onde entra `organization_id`

| Tabela | Entra? | Por quê |
| --- | --- | --- |
| `fazenda` | Sim | É o perfil da propriedade. Uma linha por organização (`unique (organization_id)`). A trava `id = 'fazenda'` **fica** neste rascunho: uma segunda linha de perfil ainda não cabe. |
| `touros` | Sim | O touro é do rebanho. O pedigree jsonb continua texto da mesma linha; não vira catálogo. |
| `animais` | Sim | O animal é do rebanho. Mãe, avós e pai (quando são id) têm de ser da mesma organização. |
| `eventos` | Sim | O lançamento segue o animal. `lancado_por` continua, e não aparece na view. |
| `auditoria` | Sim | O histórico é da organização do registro. `quem` nulo da carga inicial não é preenchido. |
| `organizations` | Não | A linha já é a organização. |
| `profiles` | Não | A pessoa pode participar de mais de uma. A preferência ativa é coluna, não dona do dado. |
| `organization_members` | Não como coluna extra | `organization_id` já é a filiação. |
| `auth.users` | Não | Conta global do Auth. |
| `editores` | Não neste passo | Lista antiga, global, conservada até um pedido de `DROP`. |

Raça continua texto no animal. Tipo de evento continua o `check` já existente (`parto`, `cio`, `ia`, `pesagem_peso`, `pesagem_leite`, `observacao`). Não se cria catálogo global.

`eventos.touro` continua texto livre. O `schema.sql` não o liga a `touros(id)`. Uma chave estrangeira nova rejeitaria nome que não é id. Não entra neste rascunho.

### 1.3 Funções

Todas as de autorização são `security definer`, com `search_path = public`, e leem só `auth.uid()`. Nenhuma aceita o id de organização vindo do navegador como se fosse prova.

| Função | Faz |
| --- | --- |
| `orgs_do_usuario()` | Conjunto de organizações do `auth.uid()`. Vazio se não há sessão. |
| `papel(org)` | O papel dessa pessoa nessa organização, ou nulo. |
| `is_member(org)` | Verdadeiro se `org` está nesse conjunto. |
| `has_role(org, papeis[])` | Verdadeiro se o papel está na lista. |
| `organizacao_ativa()` | A preferência, se ainda for membro; senão a única filiação; senão nulo. Não escolhe “a primeira que aparecer” quando há várias. |
| `definir_organizacao_ativa(org)` | Grava a preferência só se `is_member(org)`. |
| `proteger_ultimo_owner()` | Impede a organização de ficar sem `owner`. Promover alguém a `owner` exige quem já é `owner` (sessão com `auth.uid()`). |
| `garantir_perfil()` | Cria `profiles` com `display_name` nulo ao entrar um membro. Não copia nome de lugar nenhum. |

O gatilho `registrar_auditoria` passa, no arquivo `004`, a gravar `organization_id` da linha (`new` ou `old`). O salto de `UPDATE` que só muda `updated_at` continua. Sem esse ajuste, o `NOT NULL` faria o lançamento seguinte falhar.

Não se liga `FORCE ROW LEVEL SECURITY`. O gatilho de auditoria é `security definer` e grava como dono da função. Forçar RLS sem uma política para esse caminho quebra a auditoria.

## 2. Matriz de RLS

Políticas permissivas se somam. Por isso o `005` **tira** `fazenda_editor`, `touros_editor`, `animais_editor`, `eventos_editor` e `auditoria_editor` e cria as novas. Acrescentar sem tirar deixaria o `eh_editor()` antigo valendo para o rebanho inteiro.

A view `caderno_*` tem `security_invoker = false`: ela corre como dono e **não** obedece a RLS da tabela. Até o `090`, o `GRANT SELECT` para `anon` continua. O site no ar segue lendo por aí. O `005` muda quem grava pela tabela; não fecha a leitura pública.

| Tabela | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `organizations` | membro | ninguém pelo cliente | `owner`, `admin` | ninguém pelo cliente |
| `profiles` | a própria linha (`user_id = auth.uid()`) | só o gatilho / a migração | a própria linha; `active_organization_id` nulo ou organização em que é membro | não |
| `organization_members` | membro da mesma organização | `owner` qualquer papel; `admin` só `editor` e `viewer` | igual ao insert, e o `admin` só mexe em linha que já é `editor` ou `viewer` | igual |
| `fazenda` | membro | `owner`, `admin` | `owner`, `admin` | `owner`, `admin` |
| `touros` | membro | `owner`, `admin`, `editor` | `owner`, `admin`, `editor` | `owner`, `admin`, `editor` |
| `animais` | membro | `owner`, `admin`, `editor` | `owner`, `admin`, `editor` | `owner`, `admin`, `editor` |
| `eventos` | membro | `owner`, `admin`, `editor` | `owner`, `admin`, `editor` | `owner`, `admin`, `editor` |
| `auditoria` | membro, até o `090` incluindo a coluna `quem` | só o gatilho | não | não |
| `editores` | como hoje: `eh_editor()` | como hoje | como hoje | como hoje |
| `caderno_*` | até o `090`: `anon` e `authenticated`, a fazenda inteira. Depois: só `authenticated` e só onde `is_member` | a view não recebe escrita | — | — |

`viewer` não passa em nenhum `INSERT`/`UPDATE`/`DELETE` do rebanho. Confirmação na tela fica para o frontend; no banco o papel já barra.

No `090`, `authenticated` perde o `SELECT` da coluna `auditoria.quem`. O site atual pede essa coluna e mostra o texto “conta do editor”, nunca o nome. Tirar a coluna antes do JavaScript novo faria o histórico do editor atual responder “Histórico indisponível”. Por isso a revogação está no `090`, junto com a tela nova, que não pede `quem`.

## 3. Chave estrangeira composta

A chave primária de texto fica. Por cima dela:

- `unique (organization_id, id)` em `animais` e em `touros`;
- `unique (organization_id)` em `fazenda`;
- `animais (organization_id, pai)` → `touros (organization_id, id)`, só quando `pai` não é nulo (`MATCH SIMPLE`);
- `animais (organization_id, "maeAnimal")` e as quatro colunas de avô/avó animal → `animais (organization_id, id)`, com a mesma regra;
- `eventos (organization_id, animal_id)` → `animais (organization_id, id)` com `ON DELETE CASCADE`, igual à chave simples que já existe.

As chaves simples atuais permanecem. A composta é a que recusa touro ou mãe de outra organização. Se algum `pai` ou `"maeAnimal"` gravado não for id (texto solto que a chave simples já teria barrado), o `004` para. Não se converte texto em nulo para “fazer passar”.

`uma_fazenda` não sai nestes arquivos. Tirá-la é outro pedido, depois do teste. Sem isso, o laboratório não cria uma segunda linha em `fazenda`. O teste de isolamento usa touro, animal e evento, não uma segunda ficha de propriedade.

## 4. Storage

Bucket `fotos`, hoje público. Objetos atuais informados em `animais/*.webp` (14). O site grava `animais/{id}.webp` e monta a URL pública.

Destino, sem apagar a origem:

`organizations/{organization_id}/animals/{id}/{arquivo}.webp`

`{id}` é o id que já está no nome do arquivo, e só se esse id existir em `animais` ou em `touros` dessa organização. Nome que não casa com um id: parar. Não há pasta `bulls/` neste desenho; o layout aprovado tem `animals/` e `documents/`. Documento futuro:

`organizations/{organization_id}/documents/{arquivo}`

A coluna `foto` guarda o caminho estável, não o link que expira. O link assinado nasce no cliente, curto, depois do `090`, só se a política deixar ler aquele prefixo.

O `006` **não copia bytes**. `INSERT` em `storage.objects` não duplica o arquivo. Ele só abre política de leitura e escrita no prefixo novo para membro e para `owner`/`admin`/`editor`. A política antiga `fotos_leitura` continua, então o prefixo novo também fica público até o `090`. A cópia dos 14 arquivos é feita pela API de Storage, com a chave de serviço só no script local, no mesmo lançamento do `090`, nunca no JavaScript do site. O `090` confere pelo menos 14 objetos em `animais/` e 14 em `organizations/%/animals/` e, se faltar, interrompe sem fechar o bucket.

O `090` então: `public = false`, tira `fotos_leitura` anônima e as políticas `fotos_editor_*` (que ainda autorizam qualquer editor global), e deixa leitura autenticada só no prefixo `organizations/{uuid}/` quando `is_member`.

## 5. Auditoria e “quem lançou”

- `auditoria.organization_id` aponta para a organização do registro que existia na hora do preenchimento (`fazenda`, `touros`, `animais`, `eventos`).
- Linha de auditoria cujo `registro_id` não existe mais: o `003` e o `004` param. Não se atribui organização no chute e não se apaga a linha.
- `quem` nulo permanece nulo.
- `lancado_por` e `updated_by` continuam nas tabelas e fora das views `caderno_*`.
- A tela nova não pede `quem`. O texto público não mostra quem lançou.

## 6. Corte da leitura anônima

Ordem que não apaga o site no ar:

1. `000` backup (dump e lista dos 14 objetos, fora do Git) e prova de que o dump abre.
2. `001` esqueleto. Rebanho intocado. Views intocadas.
3. `003` uma organização e o `owner`. Para se `editores` não for exatamente a linha esperada, se já houver organização, ou se sobrar linha sem `organization_id`.
4. `004` `NOT NULL` e chaves compostas. Para se a auditoria não fechar.
5. `005` RLS das tabelas. O anônimo ainda lê as views. O editor atual, já `owner`, continua gravando. `souEditor()` ainda lê `editores`.
6. Frontend novo, ainda não neste PR: entrada por link mágico, caderno só com sessão, fotos por link assinado, módulos da seção 7. `calculos.js` igual.
7. `090` no mesmo publicação desse frontend: views com `is_member`, `REVOKE` do `anon`, coluna `quem` fora do `GRANT`, bucket privado. Antes da cópia conferida, o próprio `090` recusa.

A branch `cursor/entrada-fechada-47d0` não entra. Ela fecha o anônimo sem organização e foi feita antes do PR #24.

Rollback de cada arquivo está ao lado, com o mesmo número. Se a contagem falhar antes de qualquer `DELETE`, restaura-se o dump. Nenhum destes rascunhos dá `DELETE` em animal, evento ou objeto. `003` rollback só zera `organization_id` e remove a organização `slug = fazenda` e a filiação daquele `user_id`.

## 7. Frontend (ainda não neste PR)

JavaScript puro, sem build, GitHub Pages. `js/calculos.js` não muda: gestação 284 dias, secagem 64, retorno de IA 21, janela 45–81, IEP, dias em lactação, `partoDepoisDaIa`, `atualizacaoPorIA`.

| Pasta futura | Responsabilidade |
| --- | --- |
| `js/servicos/` | Ler e gravar caderno, eventos e fotos. A URL do Supabase e a chave publishable ficam em `js/config.js`. Sem `service_role`. |
| `js/auth/` | `signInWithOtp`, sessão PKCE, saída. Redirect continua o que já está no Auth, o endereço do Pages. |
| `js/authz/` | Chama `organizacao_ativa()` e `papel()`. Não manda `organization_id` como autorização. O cabeçalho usa o nome que a view devolveu para essa sessão. |
| `js/componentes/` | Ficha, lista, PDF, tela de entrada. O PDF segue com os números já carregados. |
| `js/calculos.js`, `js/adaptador.js` | Regra e formato. Ficam. |

O que existe hoje (`js/api.js`, `js/app.js`, `js/editor/`, `js/render/`, `js/rotas.js`) permanece até a etapa que publica a entrada. Este PR não os altera.

Marca (nome, frase, proprietário mostrado) continua saindo do dado da organização e de `fazenda.responsaveis`. O proprietário mostrado é Alexandre de Souza Martins. `display_name` do perfil nasce nulo e não substitui esse campo.

## 8. Teste de isolamento (desenho, não aplicado)

Roda num banco de laboratório, ou numa transação que termina em `ROLLBACK`. Não usa o rebanho real como organização B. Não usa o `owner` de produção como usuário B. A segunda organização e os dois usuários de laboratório somem no rollback.

Depois do `005`, com `SET ROLE authenticated` e `request.jwt.claim.sub` (e `request.jwt.claims`, conforme o `auth.uid()` instalado) apontando para o usuário de laboratório:

1. Usuário da A seleciona `animais`, `touros`, `eventos` e `auditoria` e não vê linha da B.
2. `INSERT`/`UPDATE`/`DELETE` da A com `organization_id` da B falha ou altera zero linhas.
3. Usuário da B não lê a linha real da fazenda.
4. Chave composta: animal da A com `pai` de touro da B é rejeitado.
5. `viewer` da A não insere evento. `editor` da A insere evento na A e não na B. `admin` da A não promove membro a `owner`.
6. As views, **antes** do `090`, ainda devolvem as duas organizações para `anon`. Isso é o comportamento esperado deste corte, não um teste que “passou isolado” cedo demais.
7. Depois do `090`, `anon` perde o `SELECT` das views, e o usuário da A também não vê a B pela view.

Não se cria a segunda linha em `fazenda` enquanto `uma_fazenda` existir. O teste não exige essa linha.

## 9. Arquivos de migração

Todos rascunho. Ordem:

| Arquivo | Estado | Faz |
| --- | --- | --- |
| `000_backup.sql` | Aplicado como `etapa3_000_backup_tabelas` | Schema `backup_etapa3`, cópia das tabelas e da lista de fotos. Sem política, fora da API. |
| `001_organizacoes.sql` | Aplicado | Tabelas, funções, RLS do esqueleto. |
| `002_organization_id_anulavel.sql` | Aplicado | Coluna anulável. |
| `003_preencher_organizacao.sql` | Aplicado, com pausa de gatilho e 8 órfãs | Uma organização e o `owner`. |
| `003b_padrao_organizacao.sql` | Aplicado | Default `organizacao_ativa()` em touros, animais e eventos. Coluna anulável. |
| `003c_auditoria_organizacao.sql` | Não aplicado | Gatilho grava `organization_id`. Preenche nulos, inclusive registro apagado na única organização. `quem` intacto. |
| `004_chaves_compostas.sql` | Não aplicado | Repete o preenchimento, depois `NOT NULL` e chaves compostas. |
| `005_rls.sql` | Não aplicado | Troca a RLS do rebanho. Não mexe no `GRANT` das views. |
| `006_storage_rascunho.sql` | Aplicado | Políticas do prefixo novo. Bucket continua público. |
| `090_corte_privado.sql` | Não aplicado | Views filtradas, sem `anon`, bucket privado. Só com o frontend novo e com as 14 cópias. |

## 10. O que ainda precisa de aprovação antes da etapa 3

Aplicar qualquer arquivo desta pasta no projeto ao vivo.

Além disso, ponto a ponto:

1. Confirmar no dump, antes de rodar, as contagens: 1 fazenda, 4 touros, 10 animais (Harmonia incluída), 56 eventos, 1 editor, auditoria inteira. Se a auditoria tiver `registro_id` órfão, o `003` para. Decidir então, com a linha na mão. Não preencher `quem`.
2. `NOT NULL` e as chaves compostas do `004`, inclusive `ON DELETE CASCADE` na composta de `eventos`. As chaves simples ficam.
3. `uma_fazenda` permanece neste rascunho. Tirá-la não está nos arquivos. Uma segunda ficha de propriedade só existe depois de um pedido separado.
4. Marca (`fazenda`) só para `owner` e `admin`. O usuário atual vira `owner`, então ele continua podendo alterar o nome. Um `editor` futuro não altera a marca.
5. Cópia das 14 fotos pela API, no mesmo lançamento do `090`, sem apagar `animais/*.webp`. Objeto cujo nome não é um id conhecido: parar.
6. `090` (anon e bucket) somente junto com o JavaScript da tela de entrada. `001`–`006` sozinhos deixam o site público de propósito.
7. O site novo não busca `data/animais.json`. A cópia de teste foi para `test/fixtures/animais.json`. O histórico do Git ainda tem a cópia antiga.
8. `editores` não é apagada agora. Dropar essa tabela é outro pedido, depois que o site deixar de chamar `souEditor()`.
9. Revogar `SELECT` de `auditoria.quem` só no `090`.
