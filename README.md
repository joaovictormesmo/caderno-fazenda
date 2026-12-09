# Rebanho Santa Terezinha

Caderno do rebanho de Alexandre de Souza Martins em Jacareí, SP. O site é uma página estática, em português, para mostrar vacas, novilhas e os outros animais a clientes e visitas. Não precisa de servidor: os arquivos abrem no GitHub Pages ou em qualquer hospedagem de arquivos.

Os números vêm só do cadastro. O que ainda não foi lançado fica em branco de propósito. A mãe só aparece quando o nome foi informado; os ancestrais dessas mães continuam como “não informado”.

## Ver no computador

Na pasta do projeto:

```bash
python3 -m http.server 8765
```

Abra `http://127.0.0.1:8765/`. Abrir o `index.html` direto no navegador não carrega o JSON.

## Onde editar

Tudo que muda no dia a dia está em [`data/animais.json`](data/animais.json). Não é preciso mexer no HTML, no CSS ou no JavaScript para incluir um animal, corrigir um peso ou preencher a genealogia.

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
