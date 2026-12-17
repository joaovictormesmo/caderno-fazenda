# Rebanho Santa Terezinha

Caderno do rebanho de Alexandre de Souza Martins em Jacareí, SP. O site é uma página estática, em português, no GitHub Pages. A visita vê só a tela de entrada. O rebanho abre depois do link enviado ao e-mail, e cada um só alcança a organização em que é membro.

Os números vêm só do cadastro. O que ainda não foi lançado fica em branco de propósito. A mãe só aparece quando o nome foi informado; os ancestrais dessas mães continuam como “não informado”.

## Ver no computador

Na pasta do projeto:

```bash
python3 -m http.server 8765
```

Abra `http://127.0.0.1:8765/`. Abrir o `index.html` direto no navegador não carrega o JSON.

## Onde editar

O rebanho mora no Supabase. Animal, pesagem, reprodução, foto, membros e preferências são gravados pela tela, com o papel de quem entrou (`owner`, `admin`, `editor` ou `viewer`). O arquivo de teste ficou em `test/fixtures/animais.json`. O site não o busca, e o endereço antigo `data/animais.json` saiu do ar.

O nome da fazenda e o contato também ficam nesse arquivo:

```json
"fazenda": {
  "nome": "Rebanho Santa Terezinha",
  "local": "Jacareí, SP",
  "responsaveis": [
    "Alexandre de Souza Martins"
  ],
  "contato": ""
}
```

`contato` vazio aparece como “Contato a definir”. Pode ser telefone, e-mail ou endereço. O nome da fazenda é o título do site. `responsaveis` é a lista de proprietários, na ordem em que devem aparecer.

### Animal

Cada animal do rebanho é um objeto na lista `animais`. Campos:

| Campo | O que é |
| --- | --- |
| `id` | Identificador curto, sem espaço nem acento, usado no link. Exemplo: `discreta`. |
| `numero` | Número do cadastro, ou `null`. |
| `nome` | Nome que aparece no cartão. |
| `grupo` | `vacas`, `novilhas`, `bezerros` ou `bois`. Define a aba. |
| `categoria` | Texto do cadastro, por exemplo `Vaca prenhe` ou `Novilha`. |
| `raca` | Raça, ou `""` se ainda não foi lançada. |
| `dataCadastro` | Data `aaaa-mm-dd`, ou `null`. |
| `dataIA` | Data da inseminação que vale para o cálculo, ou `null`. |
| `gestacaoAtual` | `true` se essa IA é uma gestação em andamento. `false` cancela a previsão de parto mesmo que `dataIA` esteja preenchida. É o caso da Receita, que absorveu o feto. |
| `ordemCria` | Texto do cadastro, como `1° cria`, ou `""`. |
| `pesoKg` | Peso em kg, ou `null`. |
| `dataPesagem` | Data da pesagem `aaaa-mm-dd`, ou `null` quando o peso só está no cadastro, sem data. |
| `observacoes` | Texto original do cadastro. |
| `historico` | Partos, cios e inseminações, um por um. |
| `leite` | Pesagens de leite, ou `null`. |
| `genealogia` | `touro` aponta para um item de `touros`. `mae` fica `""`, ou um objeto `{ "nome", "foto", "ancestraisInformados": false }` quando só o nome e a foto da mãe são conhecidos. Avós maternos ficam `""`. |
| `foto` | Caminho relativo, por exemplo `img/animais/discreta.jpg`, ou `""`. |

Modelo para um animal novo:

```json
{
  "id": "nova",
  "numero": 9,
  "nome": "Nome",
  "grupo": "vacas",
  "categoria": "Vaca prenhe",
  "raca": "",
  "dataCadastro": null,
  "dataIA": null,
  "gestacaoAtual": false,
  "ordemCria": "",
  "pesoKg": null,
  "dataPesagem": null,
  "observacoes": "",
  "historico": [],
  "leite": null,
  "genealogia": {
    "touro": "",
    "mae": "",
    "avoMaterno": "",
    "avoMaterna": ""
  },
  "foto": ""
}
```

Depois de salvar o JSON, atualize a página. Não precisa gerar outro arquivo.

### Datas de reprodução

O navegador calcula, no dia em que a página é aberta:

- 21 dias pós IA = data de IA + 21
- previsão de parto = data de IA + 284
- data da secagem = previsão de parto − 64
- dias até o parto = previsão − hoje

O status segue a mesma regra do cadastro: **Vazia** quando a categoria contém “vazia” ou `gestacaoAtual` é `false`; **Parto realizado** se a previsão já passou; **Secagem / Próximo parto** quando faltam 64 dias ou menos; **Gestação** no restante. Sem data de IA, o status fica em branco.

O touro escrito na inseminação é o pai da cria em gestação, não o pai da vaca. Ele só entra nessa legenda quando `gestacaoAtual` é `true` e a data do evento é a mesma de `dataIA`. Na genealogia, pai e mãe continuam sendo os pais do próprio animal.

### Leite

`leite` guarda o parto da lactação e a pesagem de cada mês, em kg/dia:

```json
"leite": {
  "dataParto": "2026-03-20",
  "pesagens": [
    { "mes": 1, "kgDia": 18 },
    { "mes": 2, "kgDia": 18 }
  ]
}
```

O pico e a média são calculados só com as pesagens lançadas. Sem pesagem, use `null`. Uma pesagem nova entra no fim da lista, com `mes` seguinte e, quando houver, `data` em `aaaa-mm-dd`.

Ao abrir, o navegador lê a aba Lançamentos da planilha pública, com um parâmetro novo a cada visita para não guardar uma cópia velha. Uma pesagem da mesma data substitui a do caderno; uma data nova entra na lista e passa a ser a última. O site mostra quantos lançamentos leu, a hora, e a conta da média, da acumulada e do total do rebanho. Se a planilha não responder, fica o que está em `data/animais.json` e aparece o aviso. O nome de quem fez o lançamento não entra no site.

O tempo de lactação não usa meses. O navegador calcula **D.L** = hoje − data do último parto (`leite.dataParto`, ou o parto do histórico se essa data não existir). Vaca do grupo `vacas` sem essa data mostra “informar data do parto”. Categoria com “seca” não mostra D.L. A produção acumulada é uma estimativa: média das pesagens em kg/dia × D.L, arredondada. Novilha, bezerro e boi ficam de fora.

Os indicadores de parto também usam a data de hoje. **Dias pós-parto** = hoje − último parto, e continua depois da secagem. A **janela ideal** vai do 45º ao 81º dia (gestação de 284 dias: concepção até o dia 81 fecha 365 dias). Vaca prenhe mostra se a IA caiu dentro ou fora dessa meta. O **IEP** real só aparece com duas datas de parto no caderno. Sem a segunda, o site mostra o IEP previsto (previsão de parto − último parto) ou “— (sem prenhez)”. Sem data de parto, os três campos ficam em aberto.

### Ficha em PDF

Na ficha de cada animal, **Baixar PDF** gera um arquivo neste aparelho, com o nome `ficha-` e o identificador, por exemplo `ficha-discreta.pdf`. A biblioteca fica em `js/vendor/` e só é carregada nesse clique. Os números são os mesmos da página, na data de hoje. O que não foi lançado sai como “em aberto”; na genealogia, o que não foi informado sai como “não informado”.

### Fotos

As fotos dos animais ficam em `img/animais/`. Preencha `foto` com o caminho relativo, por exemplo `img/animais/discreta.jpg`. Vazio mostra o espaço “Sem foto”.

O arquivo `img/animais/fabrica-fiv-de-brasilia.jpg` é a Fábrica FIV de Brasília, mãe do touro Discreto FIV Cabo Verde. Esse touro ainda não entra em nenhuma árvore: falta saber de qual animal ele é pai. A foto da Fécula TE F. Mutum fica no registro que já existia, em `touros.lipe.mae`, e não num animal novo.

### O que este site não mostra

A aba de gestão financeira da planilha não entra aqui. Não coloque senha, dado bancário ou outra informação particular no JSON: o arquivo vai para o site público.

## Publicar no GitHub Pages

Os caminhos de CSS, JavaScript e dados são relativos, então o site funciona no GitHub Pages, no endereço do repositório com `/caderno-fazenda/`.

1. Envie a pasta para o branch `main`.
2. No GitHub, abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**.
4. Branch `main`, pasta **/ (root)**, e salve.

O endereço é o do GitHub Pages desse repositório. A primeira publicação pode levar um ou dois minutos. Repositório privado às vezes não publica no plano gratuito; o repositório precisa estar público, ou em um plano que libere Pages em repositório privado.

Não é preciso alterar a visibilidade por este arquivo. Quem administra o repositório faz isso em **Settings → General → Danger zone**, se ainda não estiver público.

## Conferir os cálculos

```bash
node test/verificar.js
```

O teste confere os 10 animais, os pesos, as datas da planilha e os touros confirmados.

## Passo 1: guardar o caderno no Supabase

O site continua igual: ainda abre o `data/animais.json` e a planilha. Este passo só cria o banco e copia o que já existe. Não há login no site ainda.

O Supabase é o banco (Postgres), o login e o lugar das fotos. A página continua estática no GitHub Pages. Nada disso pede um servidor seu nem um passo de build.

### 1. Criar o projeto

1. Entre em [https://supabase.com](https://supabase.com) e abra o painel.
2. **New project**. Escolha um nome, uma senha do banco e uma região perto de você.
3. Espere o projeto ficar pronto. A senha do banco fica só no Supabase. Não cole essa senha no site nem neste repositório.

### 2. Criar as tabelas

1. No menu do projeto, abra **SQL Editor**.
2. **New query**.
3. Abra o arquivo `supabase/schema.sql` deste repositório, copie o conteúdo inteiro e cole na consulta.
4. **Run**. Se aparecer “Success”, as tabelas, as regras de leitura e o espaço `fotos` foram criados.

Quem visita o site, sem login, só consegue ler o caderno. A coluna de quem lançou existe no banco e não sai nessa leitura. Gravar, alterar e apagar só funciona para quem estiver na tabela `editores`.

### 3. Cadastrar um editor

1. No menu, abra **Authentication** → **Users**.
2. **Add user** → **Create new user**. Use o e-mail e uma senha dessa pessoa.
3. Na lista de usuários, copie o **UID** (é um código longo, com traços).
4. Volte ao **SQL Editor** e rode, trocando o código pelo UID copiado:

```sql
insert into public.editores (user_id)
values ('00000000-0000-0000-0000-000000000000');
```

O primeiro editor entra por aqui, porque a tabela ainda está vazia. O site ainda não tem tela de login: este cadastro só deixa a migração e os passos seguintes saberem quem pode escrever.

### 4. Onde ficam as duas chaves

1. Abra **Project Settings** (o ícone de engrenagem) → **API Keys** ou **API**.
2. Copie o **Project URL**. É o `SUPABASE_URL`.
3. A chave **anon** (também chamada `anon` / `public`) pode ir no site. Ela só lê o que a regra pública deixa ler.
4. A chave **service_role** lê e grava tudo, ignorando essas regras. Ela serve só para o script de migração, no seu computador.

Não cole a `service_role` no site, no `js/config.js`, no GitHub, nem numa mensagem. Se ela vazar, outra pessoa pode alterar o banco inteiro.

A URL e a chave anon, que é pública, ficam em `js/config.js` e podem ir no Git. A chave service_role continua só no seu computador, na hora de rodar a migração, e nunca entra no site nem no Git.

## Passo 2: entrar e lançar

O caderno lê as views do Supabase só com sessão. Se o banco não responder, a tela mostra o erro. Não há fallback no JSON. A planilha do Google não é consultada.

No rodapé, **Entrar** pede o e-mail e manda um link mágico. **Sair** aparece depois do login. Só quem está na tabela `editores` vê **Lançar** e, na ficha, o histórico de mudanças: a data e que foi uma conta de editor, sem o nome de quem lançou.

O lançamento pede animal, tipo, data, kg quando for leite ou peso, e touro só na IA. Se já existir o mesmo animal, tipo e data, a página pergunta se substitui. Sem rede, o lançamento fica neste aparelho e aparece como pendente até a conexão voltar.

No Supabase, em **Authentication → URL Configuration**, inclua o endereço em que o site abre (no computador e, se já estiver publicado, o do GitHub Pages). Sem isso o link do e-mail não volta para o caderno.

## Passo 3: usar o caderno

A abertura some sozinha em um segundo. A visão geral mostra, com os cálculos do próprio caderno, os partos previstos, quem está na janela de secagem, a conferência da IA no 21º dia e o leite do rebanho. O que não tiver data aparece como “em aberto”.

O caderno fica sempre claro, no computador e no telefone. O texto escuro sobre o cartão claro é para ler no sol.

Sem login, a única página é a entrada, com o nome da propriedade, a frase, o proprietário mostrado (Alexandre de Souza Martins) e a foto de fundo. Depois do link, o papel vem de `organization_members`. Titular e administração alteram a marca e os membros. Edição lança animal, evento e foto. Leitura só consulta. O `organization_id` de cada gravação sai de `organizacao_ativa()` no banco.

A foto é convertida neste aparelho para WebP, com no máximo 1200 pixels de largura e cerca de 150 KB, e vai para o espaço `fotos`. O controle de enquadramento guarda a posição na ficha. Excluir pede confirmação na própria página.

A barra de ícones continua fixa no alto, no centro. No telefone, o bloco com a hora rola junto com a página. As curvas de lactação continuam nos cartões e na ficha.

### 5. Copiar os dados

Na pasta do projeto, uma vez:

```bash
npm install
```

Isso instala só o que o script de cópia precisa (`sharp` e o cliente do Supabase). O site não passa a depender disso.

Para ver o que seria gravado, sem conectar:

```bash
node scripts/migrar.js --dry-run
```

O comando lê o `data/animais.json` e a aba Lançamentos da planilha, e imprime a contagem de fazenda, touros, animais, eventos e fotos. Pode rodar de novo: não grava nada.

Quando o resumo estiver certo, no mesmo terminal:

```bash
export SUPABASE_URL="https://SEU-PROJETO.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="cole-a-chave-service-role"
node scripts/migrar.js
```

No Windows PowerShell, use `$env:SUPABASE_URL="..."` e `$env:SUPABASE_SERVICE_ROLE_KEY="..."` no lugar do `export`.

O script sobe as fotos de `img/` para o espaço `fotos`, em WebP, com no máximo 1200 pixels de largura e cerca de 150 KB. Ele não apaga nem sobrescreve o que já está no banco. Se o banco já tem animais, o comando para sem enviar nada. Para inserir só o que falta, use `node scripts/migrar.js --completar`. Isso recria o que foi excluído pelo app e ainda está no JSON ou na planilha.

## Publicar esta versão

Já estão no banco: `etapa3_000_backup_tabelas`, `001`, `002`, `003` (gatilhos pausados no preenchimento e as 8 auditorias órfãs ligadas à organização, sem mexer em `quem`), `003b` e `006`. Organização `f967ca99-e6b9-41e9-98fa-f51b7cd6be0b`. Contagens desta etapa: 1 fazenda, 4 touros, 10 animais, 55 eventos, 1 editor, 288 auditorias, 14 fotos.

No mesmo lançamento do site novo, nesta ordem:

1. `supabase/migrations/003c_auditoria_organizacao.sql` — o gatilho passa a gravar `organization_id`. Preenche as linhas nulas. Registro que ainda existe copia a organização da linha. Registro apagado liga à única organização. `quem` não muda. Fazer isto antes de novos lançamentos, senão cada edição nasce com auditoria sem organização.
2. `004_chaves_compostas.sql` — repete o preenchimento e só então torna `organization_id` obrigatório, com as chaves compostas.
3. `005_rls.sql` — a permissão das tabelas passa a ser o papel na organização. As views ainda são lidas pelo anônimo.
4. Copiar os 14 arquivos `animais/*.webp` para `organizations/f967ca99-e6b9-41e9-98fa-f51b7cd6be0b/animals/{id}/`, pela API de Storage, sem apagar os originais.
5. Publicar este frontend no GitHub Pages.
6. `090_corte_privado.sql` — só depois que o Pages estiver servindo esta versão. Tira a leitura anônima e fecha o bucket. Antes disso o site antigo fica em branco.

Não aplicar `090` antes do passo 5. Não rodar de novo `000`, `001`, `002`, `003`, `003b` nem `006`.
