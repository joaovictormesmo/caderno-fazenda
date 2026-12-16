# Auditoria inicial — preparação SaaS do Caderno Fazenda

> Substituído, para decisão, por [plano-etapa-1.md](plano-etapa-1.md). Este arquivo permanece como registro da leitura inicial.



Data da análise: 2026-12-14  
Branch de trabalho: `docs/auditoria-saas-readiness`  
Base analisada: `main` no commit `3ed11cef0dee57a628cc93fc5fe9d73df9b1d0a3`

> Esta é uma auditoria estática inicial do código versionado. Não houve conexão ao projeto Supabase, execução de SQL, teste em navegador, execução local dos testes ou inspeção das configurações do GitHub Pages. Os pontos que dependem desses acessos estão marcados como pendentes.

## 1. Resumo executivo

O projeto atual é um site estático de apresentação e operação de um único rebanho, com integração opcional ao Supabase. Ele ainda não tem estrutura multi-tenant.

A evolução recomendada continua sendo: experiência inicialmente particular para uma fazenda, mas com isolamento por organização implementado desde a fundação. Não implementar cobrança, planos ou assinaturas nesta fase.

**Não executar ainda uma migração de banco em produção.** Antes disso, precisamos inventariar o estado real do Supabase, obter backup verificável e definir a política de privacidade/publicação dos dados.

## 2. Arquitetura observada no repositório

- Frontend estático: HTML, CSS e JavaScript sem framework ou etapa de build.
- Arquivo de entrada: `index.html`.
- Aplicação principal: `js/app.js`.
- Integração Supabase: `js/api.js`.
- Conversão entre JSON e linhas relacionais: `js/adaptador.js`.
- Cálculos zootécnicos: `js/calculos.js`.
- Dados locais versionados: `data/animais.json`.
- Migração/carga inicial: `scripts/migrar.js`.
- Esquema do banco: `supabase/schema.sql`.
- Testes Node: `test/verificar.js` e `test/etapa0.js`.

O README descreve publicação em GitHub Pages e leitura pública do caderno. O frontend tenta carregar views do Supabase, mas retorna ao JSON local quando ocorre erro ou quando a tabela de animais vem vazia.

## 3. Achados técnicos

### 3.1 Modelo de dados ainda single-tenant

O esquema contém as tabelas:

- `fazenda`
- `touros`
- `animais`
- `eventos`
- `editores`
- `auditoria`

A tabela `fazenda` tem a restrição `check (id = 'fazenda')`, que fixa o identificador e confirma o modelo de uma única fazenda. As tabelas operacionais não possuem `organization_id`. Também não há tabelas `organizations`, `profiles` ou `organization_members`.

As FKs atuais ligam eventos a animais e animais a touros/animais por IDs globais. Ao introduzir múltiplas organizações, será necessário impedir referências cruzadas entre propriedades, não apenas adicionar uma coluna.

### 3.2 Autorização atual baseada em editores

A função `public.eh_editor()` verifica se `auth.uid()` existe em `public.editores`. As políticas das tabelas operacionais permitem todas as operações a esse conjunto de usuários.

Não há papéis Owner/Admin/Editor/Viewer nem associação de usuário a uma propriedade. A política atual da própria tabela `editores` também usa `eh_editor()` para todas as operações; isso precisa ser revisto cuidadosamente na migração para evitar que a autorização de uma organização permita administrar membros de outra.

### 3.3 Leitura pública do conteúdo

O SQL cria as views:

- `caderno_fazenda`
- `caderno_touros`
- `caderno_animais`
- `caderno_eventos`

Elas usam `security_barrier = true` e `security_invoker = false`, e recebem SELECT de `anon` e `authenticated`. Portanto, a leitura pública é intencional no modelo atual. As views omitem algumas colunas administrativas, mas expõem dados operacionais do rebanho.

O README confirma que o site é destinado a clientes e visitas e pode ser publicado no GitHub Pages. O arquivo `data/animais.json` está no repositório e contém nome do responsável, localização, informações individuais dos animais e histórico. O README também referencia uma planilha pública de lançamentos.

**Ação necessária:** antes de tornar o produto particular, decidir e executar a retirada dos dados operacionais do conteúdo público. Apenas colocar login na interface não protege JSON, imagens, planilhas ou views públicas.

### 3.4 Fotos em bucket público

O SQL cria o bucket `fotos` como público e concede leitura de objetos a `anon` e `authenticated`. A aplicação monta URLs públicas em `js/app.js`.

Para o modo particular, será necessário decidir entre bucket privado com URLs assinadas ou outra estratégia explicitamente aprovada. As políticas de Storage deverão validar organização e caminho; não basta usar pastas com UUIDs.

### 3.5 Autenticação e fallback

O frontend usa Supabase Auth com magic link/OTP e verifica se o usuário aparece em `editores`. O login atual não seleciona uma organização nem carrega papel/permissões.

Em `js/api.js`, `carregarCaderno()` usa o JSON local como fallback quando as views falham ou quando não há animais no resultado. Em um sistema privado, esse comportamento deve ser revisto: falha de autenticação ou de autorização não pode resultar silenciosamente na exibição de uma cópia local potencialmente desatualizada ou pública.

### 3.6 Chave no frontend

`js/config.js` contém a URL do projeto Supabase e uma chave publishable/anon usada no navegador. Esse tipo de chave é esperado em aplicações Supabase client-side e não equivale à service_role. A segurança depende de RLS, grants, views e Storage Policies corretas.

O script de migração usa `SUPABASE_SERVICE_ROLE_KEY` por variável de ambiente, conforme o README. Não foi encontrada evidência, nesta inspeção, de service_role versionada no arquivo de configuração. Ainda assim, a configuração do ambiente e o histórico completo do Git precisam ser verificados antes de qualquer lançamento privado.

### 3.7 Integridade referencial e auditoria

- `eventos.animal_id` referencia `animais.id`, mas não há escopo de organização.
- Campos de genealogia também usam FKs sem escopo de organização.
- `auditoria` registra tabela, registro, ação, data e usuário, mas não tem organização associada.
- A função de auditoria é SECURITY DEFINER; sua interação com as futuras políticas e com a identidade do tenant precisa ser redesenhada e testada.

## 4. Riscos prioritários

| Prioridade | Risco | Tratamento necessário |
|---|---|---|
| Crítica antes de uso privado | JSON e conteúdo público ainda expõem dados operacionais | Definir política de privacidade e remover/neutralizar dados públicos antes da publicação privada |
| Alta | Views e bucket permitem leitura pública | Migrar para acesso autenticado e políticas por organização |
| Alta | Não existe isolamento multi-tenant | Criar organizações, membros, papéis, RLS e FKs compostas |
| Alta | Qualquer editor tem autorização ampla no modelo atual | Substituir por papéis e políticas por organização |
| Alta | Fallback para JSON após falha de backend | Diferenciar modo demonstração de aplicação privada; falha deve ser explícita |
| Média | Auditoria não tem tenant | Associar eventos de auditoria à organização e validar autoria |
| Média | Script de migração é voltado à carga do caderno atual | Criar migração de schema separada, idempotente, com backup e rollback |

## 5. Arquitetura-alvo proposta

### Identidade e acesso

- `organizations`: cada propriedade/conta de dados.
- `profiles`: dados básicos do usuário, vinculados a `auth.users`.
- `organization_members`: associação entre usuário e organização, com papel.
- Papéis iniciais: Owner, Admin, Editor e Viewer.
- A organização ativa deve ser resolvida e validada no backend/RLS; não confiar em `organization_id` enviado pelo navegador.
- Usuário pode futuramente pertencer a mais de uma organização, embora a primeira implantação tenha apenas uma.

### Dados pecuários

Adicionar `organization_id` às tabelas de domínio e às tabelas auxiliares que armazenam dados de cada propriedade. Definir FKs/constraints compostas para garantir que animal, evento, touro e relações genealógicas pertençam à mesma organização.

Avaliar se `fazenda` deve ser renomeada/convertida em `organizations` ou permanecer como perfil da propriedade ligado a `organizations`. Não fazer essa escolha por migração automática sem revisar os usos no adaptador e frontend.

### Segurança

- RLS habilitada e políticas explícitas em todas as tabelas tenant-scoped.
- Policies de SELECT, INSERT, UPDATE e DELETE separadas conforme papel.
- Funções auxiliares SECURITY DEFINER com `search_path` fixo, privilégios mínimos e testes de recursão/elevação.
- Views privadas usando comportamento compatível com RLS (revisar `security_invoker` e grants).
- Storage privado ou acesso controlado, com validação de organização.
- Auditoria com `organization_id` e usuário autenticado.

### Produto

Manter o escopo pecuário existente. Não adicionar cobrança, assinaturas ou planos nesta fase. Não reescrever o frontend antes de estabilizar o contrato de dados e permissões.

## 6. Plano de execução seguro

1. **Completar inventário:** mapear todas as tabelas, views, funções, triggers, policies, grants, buckets, relações, fluxos de autenticação e usos de dados no frontend.
2. **Confirmar ambiente:** identificar projeto Supabase correto, ambiente de produção, estado das tabelas, quantidade de registros, buckets e usuários/editores.
3. **Backup:** exportar schema e dados, preservar fotos/objetos e validar que o backup pode ser restaurado.
4. **Desenhar migração:** preparar SQL versionado e idempotente, sem executar em produção; incluir plano de rollback.
5. **Testar em ambiente separado:** migrar cópia dos dados, validar contagens, relações, login e permissões.
6. **Testar isolamento:** criar duas organizações e usuários de papéis diferentes; provar que nenhuma operação lê, altera ou relaciona dados de outra organização.
7. **Aprovar implantação:** só depois de revisão explícita executar em produção.
8. **Adaptar frontend:** organização ativa, permissões de interface, tratamento de sessão e remoção do fallback público.
9. **Privacidade/publicação:** revisar GitHub Pages, repositório, JSON, imagens, planilha, metadados e histórico do Git.

## 7. Acessos e ações que dependem do proprietário

Não foram executadas porque exigem acesso ao painel/ambiente externo ou decisão do proprietário:

- Confirmar se o projeto Supabase apontado por `js/config.js` é o ambiente ativo e se contém os dados atuais.
- Consultar o estado real do banco, Storage, usuários Auth e políticas aplicadas.
- Criar e validar backup/restauração do banco e dos objetos.
- Definir se o site público atual deve ser retirado do ar imediatamente ou mantido até a substituição.
- Decidir se o repositório deve se tornar privado. A visibilidade do repositório não foi alterada.
- Confirmar a política de acesso dos usuários que hoje constam como editores.

## 8. Critérios para considerar a fundação SaaS-ready

- Nenhuma tabela operacional fica sem escopo de organização.
- RLS impede leitura e escrita cross-tenant mesmo chamando Supabase diretamente, fora da interface.
- FKs e constraints impedem relações entre registros de organizações diferentes.
- Papéis são validados no banco, não apenas escondidos na interface.
- Storage não permite leitura ou escrita entre organizações.
- Falhas de autenticação/autorização não recorrem a dados públicos locais.
- Migração é repetível, auditável e testada em cópia.
- Dados de produção preservados e contagens reconciliadas.
- Nenhuma cobrança/assinatura implementada nesta fase.

---

## Anexo — arquivos consultados nesta primeira passada

- `README.md`
- `.gitignore`
- `index.html`
- `js/app.js` (fluxos de autenticação, leitura, auditoria e upload)
- `js/api.js`
- `js/config.js`
- `data/animais.json` (estrutura e amostra)
- `supabase/schema.sql`
- `scripts/migrar.js`
- `test/etapa0.js`
- `package.json`

A auditoria deve continuar com leitura integral dos módulos restantes, análise do histórico e validação no Supabase. Este documento registra os achados comprovados no código consultado, não certifica o estado do banco remoto.
