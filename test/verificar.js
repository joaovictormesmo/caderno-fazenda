const fs = require("fs");
const path = require("path");
const calc = require("../js/calculos.js");

const raiz = path.join(__dirname, "..");
const dados = JSON.parse(fs.readFileSync(path.join(raiz, "test/fixtures/animais.json"), "utf8"));
const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const app = fs.readFileSync(path.join(raiz, "js/app.js"), "utf8");
const css = fs.readFileSync(path.join(raiz, "css/estilos.css"), "utf8");
const jsonBruto = fs.readFileSync(path.join(raiz, "test/fixtures/animais.json"), "utf8");

let ok = 0;
let falhas = 0;

function assert(cond, msg) {
  if (!cond) {
    falhas += 1;
    console.error("FALHOU:", msg);
  } else {
    ok += 1;
  }
}

function utcAdd(iso, dias) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

function utcDiff(de, ate) {
  const [ay, am, ad] = de.split("-").map(Number);
  const [by, bm, bd] = ate.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

const porId = Object.fromEntries(dados.animais.map((animal) => [animal.id, animal]));
const hoje = new Date(2026, 11, 5);

assert(dados.animais.length === 10, "10 animais");
assert(
  JSON.stringify(dados.animais.map((a) => a.nome).sort()) ===
    JSON.stringify(
      [
        "Bezerro (sem nome)",
        "Boi (sem nome)",
        "Camponesa",
        "Discreta",
        "Evidência",
        "Harmonia",
        "Honesta",
        "Legítima",
        "Receita",
        "Solução",
      ].sort()
    ),
  "nomes"
);

assert(dados.fazenda.nome === "Rebanho Santa Terezinha", "nome da fazenda");
assert(dados.fazenda.local === "Jacareí, SP", "local");
assert(
  JSON.stringify(dados.fazenda.responsaveis) ===
    JSON.stringify(["Alexandre de Souza Martins"]),
  "proprietário"
);
assert(dados.fazenda.contato === "", "contato em branco");
assert(app.includes(">Proprietário</p>") && !app.includes("Proprietário" + "s"), "rótulo no singular");
assert(dados.galinhas === undefined && dados.angolas === undefined && dados.frangosDePeso === undefined, "sem aves");
assert(!/galinha|frango|angola/i.test(jsonBruto + app + css), "sem menção a aves");
assert(css.includes("fundo-pasto.jpg") && css.includes("blur(5px)") && css.includes("scale(1.05)"), "fundo de pasto");
assert(app.includes('class="login-cartao vidro"') && css.includes(".login-cartao .frase { margin: 0; color: var(--tinta);"), "cartão de entrada fosco e frase em tinta");
assert(!/AgroBrasil|Despesa|gestão financeira|financeiro|R\$/.test(jsonBruto), "sem financeiro");

const touroPorAnimal = {
  discreta: "lipe",
  camponesa: "feriado",
  legitima: "feriado",
  receita: "feron",
  evidencia: "feron",
  honesta: "scotch",
  solucao: "scotch",
};
const maes = {
  discreta: ["Beleza", "img/animais/beleza.jpg"],
  solucao: ["Vitrine", "img/animais/vitrine.jpg"],
  receita: ["Vitrine", "img/animais/vitrine.jpg"],
  evidencia: ["Resenha", "img/animais/resenha.jpg"],
};
const fotosProprias = {
  discreta: "img/animais/discreta.jpg",
  solucao: "img/animais/solucao.jpg",
  honesta: "img/animais/honesta.jpg",
  legitima: "img/animais/legitima.jpg",
};
const posicoes = {
  solucao: "center 70%",
  honesta: "center 70%",
};
for (const animal of dados.animais) {
  const mae = maes[animal.id];
  if (mae) {
    assert(animal.genealogia.mae && animal.genealogia.mae.nome === mae[0], "mãe " + animal.id);
    assert(animal.genealogia.mae.foto === mae[1], "foto da mãe " + animal.id);
    assert(animal.genealogia.mae.ancestraisInformados === false, "ancestrais da mãe " + animal.id);
  } else {
    assert(animal.genealogia.mae === "", "mãe em branco " + animal.id);
  }
  assert(animal.genealogia.avoMaterno === "" && animal.genealogia.avoMaterna === "", "avós maternos sem nome " + animal.id);
  assert(animal.genealogia.touro === (touroPorAnimal[animal.id] || ""), "touro " + animal.id);
  assert(animal.foto === (fotosProprias[animal.id] || ""), "foto " + animal.id);
  assert((animal.fotoPosicao || "") === (posicoes[animal.id] || ""), "enquadramento " + animal.id);
}
assert(dados.touros.lipe.mae.foto === "img/animais/fecula-fiv-mutum.jpg", "foto da Fécula no registro existente");
assert(!jsonBruto.includes("fabrica") && !jsonBruto.includes("Fábrica") && !jsonBruto.includes("Discreto FIV"), "Fábrica e Discreto fora das árvores");
for (const arquivo of [
  "img/animais/honesta.jpg",
  "img/animais/solucao.jpg",
  "img/animais/discreta.jpg",
  "img/animais/legitima.jpg",
  "img/animais/beleza.jpg",
  "img/animais/vitrine.jpg",
  "img/animais/resenha.jpg",
  "img/animais/fecula-fiv-mutum.jpg",
  "img/animais/fabrica-fiv-de-brasilia.jpg",
  "img/touros/feriado-fiv-da-jgva.jpg",
  "img/touros/feron-da-estiva.jpg",
  "img/touros/lipe-fiv-f-mutum.jpg",
  "img/touros/rivendell-mfu-scotch.jpg",
]) {
  assert(!fs.existsSync(path.join(raiz, arquivo)), "foto de rebanho fora do site " + arquivo);
}
assert(fs.existsSync(path.join(raiz, "img/fundo-pasto.jpg")), "fundo da entrada");
assert(!/img\/animais|img\/touros/.test(app + css + html), "site sem jpg publico do rebanho");
const copias = require("../scripts/copiar-fotos-org.js");
assert(copias.MAPA.length === 13 && !copias.MAPA.some((par) => /fundo-pasto/.test(par.join(" "))), "treze copias, sem o fundo");
assert(copias.caminhoEstavel(copias.ORG, "https://ufybfrfliuvvgxbdropf.supabase.co/storage/v1/object/public/fotos/touros/rivendell-mfu-scotch.webp").endsWith("/bulls/scotch/scotch.webp"), "scotch vai para o touro");
assert(copias.caminhoEstavel(copias.ORG, "img/animais/discreta.jpg") === "", "jpg local nao e caminho do bucket");
assert(dados.touros.lipe.nome === "Lipe FIV F. Mutum", "nome Lipe");
assert(dados.touros.lipe.pai.nome === "Fardo FIV F. Mutum", "pai do Lipe");
assert(dados.touros.feriado.raca === "Gir Leiteiro", "raça Feriado");
assert(dados.touros.feron.raca === "Sindi" && dados.touros.feron.registro === "AJCF 597", "Feron Sindi");
assert(dados.touros.scotch.raca === "Holandês NZ", "raça Scotch");
assert(dados.touros.scotch.ancestraisInformados === false, "Scotch sem ancestrais");
assert(dados.touros.scotch.pai.nome === "" && dados.touros.scotch.avos.paterno.nome === "", "Scotch em branco");
for (const proibido of ["Maire Mint", "Rivendell Justice", "Fairmont Mint", "Aronamee", "O-Bee Manfred"]) {
  assert(!jsonBruto.includes(proibido), "sem pedigree não confirmado: " + proibido);
}
for (const id of ["lipe", "feriado", "feron", "scotch"]) {
  assert(dados.touros[id].foto.startsWith("img/touros/"), "foto " + id);
}

const pesos = {
  discreta: [460, null],
  solucao: [459, "2026-12-03"],
  camponesa: [460, null],
  receita: [460, null],
  legitima: [460, null],
  evidencia: [460, null],
  honesta: [222, "2026-12-03"],
  harmonia: [100, "2026-12-03"],
  boi: [180, "2026-12-03"],
  bezerro: [95, "2026-12-03"],
};
for (const [id, [peso, data]] of Object.entries(pesos)) {
  assert(porId[id].pesoKg === peso, "peso " + id);
  assert(porId[id].dataPesagem === data, "data pesagem " + id);
}

assert(porId.honesta.raca === "", "raça em branco");
assert(porId.honesta.dataIA === null, "IA em branco");
assert(porId.boi.numero === null && porId.bezerro.numero === null, "sem número");
assert(porId.boi.grupo === "bois" && porId.bezerro.grupo === "bezerros", "grupos jovens");

const gestacoes = {
  discreta: { ia: "2026-05-14", parto: "2027-02-22", secagem: "2026-12-20", touro: "Discreto", rotulo: "IA" },
  solucao: { ia: "2026-07-19", parto: "2027-04-29", secagem: "2027-02-24", touro: "Discreto", rotulo: "IA" },
  camponesa: { ia: "2026-08-10", parto: "2027-05-21", secagem: "2027-03-18", touro: "Discreto", rotulo: "2° IA" },
  legitima: { ia: "2026-10-14", parto: "2027-07-25", secagem: "2027-05-22", touro: "Clarity", rotulo: "IA" },
  evidencia: { ia: "2026-09-28", parto: "2027-07-09", secagem: "2027-05-06", touro: "Noé", rotulo: "IA" },
};

for (const [id, esperado] of Object.entries(gestacoes)) {
  const animal = porId[id];
  const datas = calc.datasReprodutivas(animal, hoje);
  assert(calc.emGestacao(animal), "gestação " + id);
  assert(calc.paraISO(datas.parto) === esperado.parto, "parto " + id + " " + calc.paraISO(datas.parto));
  assert(calc.paraISO(datas.secagem) === esperado.secagem, "secagem " + id);
  assert(calc.paraISO(datas.retorno) === utcAdd(esperado.ia, 21), "retorno " + id);
  assert(calc.paraISO(datas.parto) === utcAdd(esperado.ia, 284), "formula parto " + id);
  assert(calc.paraISO(datas.secagem) === utcAdd(esperado.parto, -64), "formula secagem " + id);
  assert(datas.dias === utcDiff("2026-12-05", esperado.parto), "dias " + id + " " + datas.dias);
  assert(datas.dias > 64, "ainda em gestação " + id);
  assert(calc.statusReprodutivo(animal, hoje) === "Gestação", "status " + id);
  const touro = calc.touroDaGestacao(animal);
  assert(touro && touro.nome === esperado.touro && touro.data === esperado.ia, "touro " + id);
  assert(touro.rotulo === esperado.rotulo, "rótulo touro " + id);
}

assert(
  porId.camponesa.historico.some((e) => e.rotulo === "1° serviço" && e.data === "2026-07-19" && e.touro === "Discreto"),
  "serviço anterior da Camponesa"
);
assert(
  porId.legitima.historico.some((e) => e.data === "2026-09-24" && e.touro === "Clarity"),
  "IA anterior da Legítima"
);

assert(porId.receita.gestacaoAtual === false, "receita sem gestação");
assert(calc.datasReprodutivas(porId.receita, hoje) === null, "receita sem datas");
assert(calc.touroDaGestacao(porId.receita) === null, "receita sem pai de cria");
assert(calc.statusReprodutivo(porId.receita, hoje) === "Vazia", "receita vazia");
assert(utcAdd("2026-09-24", 284) === "2027-07-05", "data que não pode aparecer como parto da Receita");
assert(/Absorveu feto/.test(porId.receita.observacoes), "observação da Receita");
assert(calc.statusReprodutivo(porId.honesta, hoje) === "", "honesta sem status");
assert(calc.statusReprodutivo(porId.boi, hoje) === "", "boi sem status");

const leites = {
  discreta: [18, 18, 17, 16, 15, 14, 12, 11, 10],
  camponesa: [22, 20, 18, 16, 15, 14, 12],
  legitima: [18, 14, 15, 14],
  evidencia: [12, 8, 6, 5],
  receita: [12, 8, 6, 3, 3],
};
for (const [id, serie] of Object.entries(leites)) {
  const pesagens = porId[id].leite.pesagens;
  assert(JSON.stringify(pesagens.map((p) => p.kgDia)) === JSON.stringify(serie), "leite " + id);
  const resumo = calc.resumoLeite(pesagens);
  const media = serie.reduce((a, b) => a + b, 0) / serie.length;
  assert(resumo.pico === Math.max(...serie), "pico " + id);
  assert(Math.abs(resumo.media - media) < 1e-9, "média " + id);
}
const diaDl = new Date(2026, 11, 7);
const dlEsperado = {
  discreta: [262, 3814],
  camponesa: [192, 3209],
  receita: [131, 838],
  legitima: [125, 1906],
  evidencia: [108, 837],
};
let totalAcum = 0;
for (const [id, [dias, kg]] of Object.entries(dlEsperado)) {
  const dl = calc.diasEmLactacao(porId[id], diaDl);
  const acum = calc.producaoAcumulada(porId[id], diaDl);
  assert(dl && dl.tipo === "lactacao" && dl.dias === dias, "D.L " + id + " " + (dl && dl.dias));
  assert(acum && acum.kg === kg, "acumulada " + id + " " + (acum && acum.kg));
  totalAcum += kg;
}
assert(calc.producaoRebanho(dados.animais, diaDl).kg === totalAcum, "total do rebanho");
assert(calc.diasEmLactacao(porId.solucao, diaDl) === null, "novilha sem D.L");
assert(calc.diasEmLactacao(porId.honesta, diaDl) === null, "honesta sem D.L");
assert(calc.diasEmLactacao({ grupo: "vacas", categoria: "Vaca seca", leite: { dataParto: "2026-01-01", pesagens: [{ mes: 1, kgDia: 10 }] } }, diaDl).tipo === "seca", "seca");
assert(calc.diasEmLactacao({ grupo: "vacas", categoria: "Vaca prenhe", historico: [], leite: null }, diaDl).tipo === "sem-data", "sem parto");

const diaInd = new Date(2026, 11, 9);
const indicadores = {
  discreta: { dias: 264, inicio: "2026-05-04", fim: "2026-06-09", estado: "prenhe", diaIa: 55, meta: "dentro", iep: "previsto", iepDias: 339, meses: 11.1, dif: -26 },
  camponesa: { dias: 194, inicio: "2026-07-13", fim: "2026-08-18", estado: "prenhe", diaIa: 73, meta: "dentro", iep: "previsto", iepDias: 357, meses: 11.7, dif: -8 },
  receita: { dias: 133, inicio: "2026-09-12", fim: "2026-10-18", estado: "passou", iep: "sem-prenhez" },
  legitima: { dias: 127, inicio: "2026-09-18", fim: "2026-10-24", estado: "prenhe", diaIa: 71, meta: "dentro", iep: "previsto", iepDias: 355, meses: 11.7, dif: -10 },
  evidencia: { dias: 110, inicio: "2026-10-05", fim: "2026-11-10", estado: "prenhe", diaIa: 38, meta: "dentro", iep: "previsto", iepDias: 322, meses: 10.6, dif: -43 },
};
for (const [id, esp] of Object.entries(indicadores)) {
  const item = calc.indicadoresRepro(porId[id], diaInd);
  assert(item && item.tipo === "vaca" && item.diasPosParto === esp.dias, "dias pós-parto " + id + " " + (item && item.diasPosParto));
  assert(item.janelaInicio === esp.inicio && item.janelaFim === esp.fim, "janela " + id);
  assert(item.janela.estado === esp.estado, "estado " + id + " " + item.janela.estado);
  assert(item.iep.tipo === esp.iep, "IEP " + id + " " + item.iep.tipo);
  if (esp.estado === "prenhe") {
    assert(item.janela.diaIa === esp.diaIa && item.janela.meta === esp.meta, "meta " + id);
  }
  if (esp.iep === "previsto") {
    assert(item.iep.dias === esp.iepDias && item.iep.meses === esp.meses && item.iep.diferenca === esp.dif, "IEP previsto " + id);
  }
}
assert(calc.indicadoresRepro(porId.receita, diaInd).janela.estado !== "prenhe", "receita não está prenhe");
assert(calc.indicadoresRepro(porId.solucao, diaInd).tipo === "sem-parto", "solução sem parto");
assert(calc.indicadoresRepro(porId.honesta, diaInd).tipo === "sem-parto", "honesta sem parto");
assert(calc.indicadoresRepro(porId.honesta, diaInd).tipo === "sem-parto", "honesta sem parto");
assert(calc.indicadoresRepro(porId.boi, diaInd) === null && calc.indicadoresRepro(porId.bezerro, diaInd) === null, "boi e bezerro sem indicador");
const resumoInd = calc.resumoIndicadores(dados.animais, diaInd);
assert(resumoInd.vacas === 5 && resumoInd.prenheDentro === 4 && resumoInd.passou === 1 && resumoInd.iepReal === 0 && resumoInd.prenheFora === 0, "resumo da meta");
const baseJanela = { grupo: "vacas", categoria: "Vaca vazia", dataIA: null, gestacaoAtual: false, historico: [{ tipo: "parto", data: "2026-10-01" }] };
assert(calc.indicadoresRepro(baseJanela, new Date(2026, 10, 14)).janela.estado === "aguardando", "dia 44 aguardando");
assert(calc.indicadoresRepro(baseJanela, new Date(2026, 10, 15)).janela.estado === "na-janela", "dia 45 na janela");
assert(calc.indicadoresRepro(baseJanela, new Date(2026, 11, 21)).janela.estado === "na-janela", "dia 81 na janela");
assert(calc.indicadoresRepro(baseJanela, new Date(2026, 11, 22)).janela.estado === "passou", "dia 82 passou");
const prenheLimite = { grupo: "vacas", categoria: "Vaca prenhe", gestacaoAtual: true, dataIA: "2026-12-21", historico: [{ tipo: "parto", data: "2026-10-01" }] };
const dentro81 = calc.indicadoresRepro(prenheLimite, diaInd);
assert(dentro81.janela.meta === "dentro" && dentro81.janela.diaIa === 81, "IA no dia 81");
prenheLimite.dataIA = "2026-12-22";
const fora82 = calc.indicadoresRepro(prenheLimite, diaInd);
assert(fora82.janela.meta === "fora" && fora82.janela.diaIa === 82 && fora82.janela.diasAlem === 1, "IA no dia 82");
const doisPartos = {
  grupo: "vacas",
  categoria: "Vaca prenhe",
  gestacaoAtual: true,
  dataIA: "2026-06-01",
  historico: [{ tipo: "parto", data: "2025-04-01" }, { tipo: "parto", data: "2026-04-10" }],
  leite: { dataParto: "2026-04-10" },
};
const iepReal = calc.indicadoresRepro(doisPartos, diaInd).iep;
assert(iepReal.tipo === "real" && iepReal.dias === 374 && iepReal.diferenca === 9, "IEP real " + iepReal.dias);
const secaInd = { grupo: "vacas", categoria: "Vaca seca", gestacaoAtual: false, dataIA: null, leite: { dataParto: "2026-01-01" }, historico: [{ tipo: "parto", data: "2026-01-01" }] };
assert(calc.diasEmLactacao(secaInd, diaInd).tipo === "seca" && calc.indicadoresRepro(secaInd, diaInd).diasPosParto === 342, "seca continua dias pós-parto");
assert(app.includes("Dias pós-parto = hoje") && app.includes("— (sem prenhez)") && app.includes("em aberto"), "textos dos indicadores");
assert(app.includes("Baixar PDF") && app.includes("js/vendor/jspdf.umd.min.js"), "botão de pdf");
assert(app.includes("fonts/outfit-400.ttf") && app.includes("fonts/outfit-500.ttf"), "fonte do pdf");
const api = fs.readFileSync(path.join(raiz, "js/api.js"), "utf8");
const supabaseCdn = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";
assert(api.includes(supabaseCdn), "supabase em versão fixa");
for (const par of copias.MAPA) {
  assert(api.includes(par[1].slice(("organizations/" + copias.ORG + "/").length)), "site conhece " + par[1]);
}
assert(!/jsdelivr|unpkg|cdnjs|googleapis/i.test((app + html + api).split(supabaseCdn).join("")), "sem outro cdn");
assert(fs.existsSync(path.join(raiz, "js/vendor/jspdf.umd.min.js")), "jsPDF no repositório");
assert(!app.includes("Sem parto") && !app.includes("não se aplic"), "sem a frase de não se aplica");
assert(porId.solucao.leite === null && porId.honesta.leite === null, "novilha sem leite");
assert(porId.boi.leite === null && porId.bezerro.leite === null, "jovens sem leite");

assert(!/<(?:script|link)[^>]+(?:src|href)=["']\//.test(html), "HTML com caminhos relativos");
assert(html.includes('href="css/estilos.css"'), "css relativo");
assert(html.includes('src="js/app.js"'), "js relativo");
assert(!api.includes('fetch("data/animais.json"'), "o site não busca o json");
assert(!/src=["']\//.test(app) && !/href=["']\//.test(css), "sem raiz absoluta no js/css");
assert(html.includes('lang="pt-BR"'), "idioma");
assert(html.includes('name="color-scheme" content="light"') && css.includes("color-scheme: light"), "só claro");
assert(css.includes("--espaco-4: 4px") && css.includes("--espaco-8: 8px") && css.includes("--espaco-12: 12px") && css.includes("--espaco-16: 16px") && css.includes("--espaco-24: 24px") && css.includes("--espaco-32: 32px"), "escala de espaço");
assert(css.includes("--raio-controle: 8px") && css.includes("--raio-cartao: 14px"), "raios");
assert(css.includes("--sombra-1:") && css.includes("--sombra-2:"), "duas sombras");
assert(css.includes("--tipo-13: 13px") && css.includes("--tipo-14: 14px") && css.includes("--tipo-16: 16px") && css.includes("--tipo-20: 20px") && css.includes("--tipo-28: 28px"), "escala de tipo");
assert(!/(?<![\w-])color:\s*var\(--terracota\)/.test(css), "terracota não é cor de texto");
assert(css.includes("max-width: 480px") && css.includes("form label") && css.includes("input.toque"), "formulário com rótulo e largura máxima");
assert(css.includes("position: sticky") && css.includes("min-height: 48px") && css.includes("text-align: right") && css.includes("overflow-x: auto"), "tabela com cabeçalho fixo e linha alta");
assert(app.includes('class="num">Peso') && app.includes('class="num">Kg/dia') && app.includes('class="num">Média'), "números alinhados à direita");
assert(app.includes('data-form="peso"') && app.includes("Peso (kg)"), "peso com rótulo acima do campo");
assert(css.includes("a.botao") && css.includes("text-decoration: none") && css.includes(".botao:focus-visible") && css.includes(".botao:active") && css.includes(".botao:disabled") && css.includes(".botao.alerta"), "botões com foco, pressionado e desativado");
assert(app.includes('class="botao" href="#lancar"') && app.includes('class="botao secundario" href="#novo"') && app.includes('class="botao secundario" href="#animal/'), "lançar, novo e editar são botões");
const topo = app.slice(app.indexOf("function htmlTopo"), app.indexOf("function htmlMenu"));
assert(topo.includes("data-busca") && topo.includes('data-acao="avisos"') && topo.includes('href="#lancar"') && topo.includes('class="menu-usuario"'), "cabeçalho com busca, avisos e lançar");
assert(topo.includes('class="topo vidro"') && css.includes(".conexao {") && css.includes(".conexao.off { color: var(--alerta); background: var(--branco); }"), "cabeçalho fosco e chip opaco na conexão");
assert(topo.indexOf("data-sair") > topo.indexOf("menu-usuario") && topo.includes("nomePapel(papel)"), "conta fica no menu da pessoa");
const menuLateral = app.slice(app.indexOf("function icone"), app.indexOf("function cartaoNumero"));
assert(menuLateral.includes('["Rebanho"') && menuLateral.includes('["Produção"') && menuLateral.includes('["Gestão"') && menuLateral.includes("<svg"), "menu com grupos e ícones");
const regrasIcone = css.match(/[^{}]*\.icone[^{}]*\{[^}]*\}/g) || [];
assert(regrasIcone.length > 0 && regrasIcone.every(function (regra) {
  return !/display:\s*none|visibility:\s*hidden|opacity:\s*0|width:\s*0|height:\s*0|font-size:\s*0/.test(regra);
}) && !/\.menu[^{}]*svg[^{}]*\{[^}]*display:\s*none/.test(css), "o css do menu não esconde .icone");
assert(menuLateral.includes('class="icone"') && menuLateral.includes('width="20"') && menuLateral.includes('height="20"') && menuLateral.includes('stroke="currentColor"') && /\.menu a\s*\{[^}]*color:\s*white[^}]*display:\s*flex[^}]*align-items:\s*center/.test(css), "ícone de 20px, claro e alinhado ao rótulo");
assert(/\.menu a\s*\{[^}]*min-height:\s*44px/.test(css) && /\.abas a\s*\{[^}]*min-height:\s*44px/.test(css) && /\.calendario-lista \.dia > button \{[^}]*min-height:\s*44px/.test(css) && /\.calendario \.dia > button\[data-acao="cal-dia"\] \{[^}]*min-height:\s*44px/.test(css), "abas, dias e links com 44px");
assert(/\.login \{[^}]*overflow:\s*hidden/.test(css), "entrada sem rolagem lateral");
assert(menuLateral.indexOf('["calendario"') > menuLateral.indexOf('["Produção"') && menuLateral.indexOf('["calendario"') < menuLateral.indexOf('["Gestão"'), "calendário fica em produção");
assert(app.includes('aria-controls="menu-lateral"') && app.includes('class="vela"') && css.includes(".casca.menu-aberto .menu"), "gaveta no telefone");
assert(/@media \(min-width: 801px\)[\s\S]*?\.menu \{[\s\S]*?position: sticky;[\s\S]*?height: 100dvh;[\s\S]*?align-self: start;[\s\S]*?overflow-y: auto;/.test(css), "menu fixo no desktop");
assert(css.includes("body:has(.menu-aberto)") && app.includes("menuAberto = false") && app.includes('evento.key !== "Escape"'), "gaveta trava o fundo e fecha com Esc");
const menuBase = css.slice(css.indexOf(".menu {"), css.indexOf(".marca-menu"));
assert(menuBase.includes("background: var(--verde)") && menuBase.includes("backdrop-filter: none"), "menu de mesa continua verde");
const gaveta = css.slice(css.indexOf("@media (max-width: 800px)"), css.indexOf("@media (hover: hover)"));
assert(gaveta.includes("background: var(--vidro)") && gaveta.includes("color: var(--tinta)") && gaveta.includes("color: white"), "gaveta fosca com tinta escura e ativo branco");
assert(app.includes('class="menu vidro"') && app.includes('class="menu-usuario-painel vidro"') && app.includes('class="dialogo vidro"'), "conta e diálogo usam vidro");
assert(fs.readFileSync(path.join(raiz, "js/editor/cadastro.js"), "utf8").includes('class="duplicata vidro"') && fs.readFileSync(path.join(raiz, "js/editor/lancamento.js"), "utf8").includes('class="duplicata vidro"'), "confirmação de duplicata usa vidro");
const painel = app.slice(app.indexOf("function htmlPainel"), app.indexOf("function listaAvisos"));
assert(painel.indexOf("O que fazer agora") < painel.indexOf("Em lactação") && painel.includes("Conferência IA+21") && painel.includes("avisos.retornos"), "painel começa pelo que fazer agora");
const curvaFonte = app.slice(app.indexOf("function linhaCurva"), app.indexOf("function lerRota"));
assert(curvaFonte.includes(">kg<") && curvaFonte.includes(" d</text>") && css.includes(".curvas"), "curva com eixos e grade");
const ficha = app.slice(app.indexOf("function htmlAnimal"), app.indexOf("function htmlFotoAnimal"));
assert(ficha.includes("ficha-topo") && ficha.includes('data-testid="detalhe"') && ficha.includes("statusDe(animal)"), "ficha com cabeçalho");
assert(app.includes('"foto-lista"') && app.includes('"foto-ficha"') && css.includes("width: 96px") && css.includes("height: 72px") && css.includes("width: 240px") && css.includes("height: 180px") && css.includes("object-fit: contain"), "fotos em 4:3 sem corte");
assert(app.includes("evento-secagem") && app.includes("evento-conferencia") && app.includes("calendario-lista"), "calendário com tipo escrito");
assert(css.includes(".calendario { display: none; }") && css.includes(".calendario-lista { display: block; }"), "mês vira lista no telefone");
const mover = new Function(app.slice(app.indexOf("function isoHoje"), app.indexOf("function podeLancar")) + "\nreturn moverCursor;")();
assert(mover("2026-01-31", "mes", 1) === "2026-02-28" && mover("2026-03-31", "mes", -1) === "2026-02-28", "mês do calendário não pula fevereiro");
assert(mover("2026-12-17", "mes", 1) === "2027-01-17" && mover("2026-12-17", "dia", 1) === "2026-12-18" && mover("2026-12-17", "semana", 1) === "2026-12-24", "dia e semana andam um passo");
assert(app.includes('calendario-lista') && app.slice(app.indexOf("lista.push"), app.indexOf("return '<div class=\"calendario\"")).includes('data-acao="cal-dia"'), "dia da lista abre no telefone");
assert(app.includes("ficha-grade") && css.includes(".ficha-grade"), "dados da ficha em grade");
assert(painel.includes("Produção do dia") && painel.includes("class=\"composicao\""), "quatro números e composição em linha");
assert(!/prefers-color-scheme:\s*dark|data-tema|caderno-tema|color-scheme:\s*dark/.test(app + css + html), "sem modo escuro");
assert(html.includes("Rebanho Santa Terezinha") && html.includes('id="entrada"'), "entrada com a marca");
assert(!html.includes('id="splash"'), "sem abertura antiga");
assert(css.includes("pointer: coarse") && css.includes("fundo-pasto.jpg"), "entrada no pasto e toque largo");
assert(css.includes("prefers-reduced-motion: reduce"), "reduced motion");
assert(css.includes("--vidro: rgb(255 255 255 / .72)") && css.includes("--vidro-borda: rgb(255 255 255 / .5)") && css.includes("--vidro-blur: blur(14px) saturate(140%)") && css.includes("--vidro-opaco: rgb(255 255 255 / .94)"), "tokens de vidro");
assert(css.includes("backdrop-filter: var(--vidro-blur)") && css.includes("-webkit-backdrop-filter: var(--vidro-blur)"), "vidro com os dois prefixos");
assert(css.includes("@supports not (backdrop-filter: blur(1px))") && css.includes("prefers-reduced-transparency: reduce"), "fallbacks do vidro");
assert(/@media \(prefers-reduced-motion: no-preference\)[\s\S]*transition: background-color 160ms, backdrop-filter 160ms/.test(css), "transição de 160ms");
assert(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition:\s*none/.test(css), "vidro parado quando o movimento reduz");
assert(css.includes("--motion-hover: 150ms") && css.includes("--motion-abrir: 220ms") && css.includes("transition: transform var(--motion-hover) ease-out") && css.includes("scale(0.97)") && css.includes("translateX(-16px)") && css.includes("scale(1.03)") && app.includes("rotaVista") && app.includes("miolo"), "motion só em transform e opacity");
assert(/prefers-reduced-motion: reduce[\s\S]*animation: none/.test(css), "motion desliga com redução");
assert(!css.slice(css.indexOf("\nform {"), css.indexOf("form label")).includes("vidro") && !css.slice(css.indexOf(".cartao {"), css.indexOf(".cartao h2")).includes("backdrop-filter") && !css.slice(css.indexOf("\ntable {"), css.indexOf("thead th")).includes("vidro"), "sem vidro em formulário, cartão ou tabela");
assert(css.includes("@media (hover: hover)"), "hover só com ponteiro");
assert(!css.includes("transition: box-shadow") && !css.includes("transition: border-color"), "sem transitar sombra ou borda");
assert(app.includes("formula-leite") && !api.includes('fetch("data/animais.json"'), "leite visível e sem json público");
assert(!app.includes("14hqpoQ9RzOnXZsyOqts3vtstP7asGeHsGT99L6MEMGE") && !api.includes("googleapis"), "sem a planilha no site");
const telaLancamento = fs.readFileSync(path.join(raiz, "js/editor/lancamento.js"), "utf8");
assert(app.includes("data-entrar") && app.includes("data-sair") && telaLancamento.includes('data-testid="lancamento"'), "entrar e lançar");
const ouvinteMudanca = app.slice(app.indexOf('addEventListener("change"'), app.indexOf('addEventListener("input"'));
assert(ouvinteMudanca.includes('alvo.closest("#entrada")') && ouvinteMudanca.indexOf("#entrada") < ouvinteMudanca.indexOf("render()"), "entrada não redesenha antes do link");
assert(ouvinteMudanca.includes("data-grupo") && ouvinteMudanca.includes("data-ordem") && ouvinteMudanca.includes("data-periodo"), "filtros internos continuam no ouvinte");
assert(!app.includes("confirm("), "substituição sem confirm");
assert(!app.includes("Quem lançou"), "coluna de autor fora do site");

const csvLancamentos = [
  "Data,Animal,Tipo de lançamento,Valor (kg),Touro / produto / dose,Observação,Quem lançou",
  '09/12/2026,Discreta,Leite (kg),"10,00",,,LANCADOR_X',
  '09/12/2026,Camponesa,Leite (kg),"12,00",,,LANCADOR_X',
  '09/12/2026,Receita,Leite (kg),"3,00",,,LANCADOR_X',
  '09/12/2026,Legítima,Leite (kg),"14,00",,,LANCADOR_X',
  '09/12/2026,Evidência,Leite (kg),"5,00",,,LANCADOR_X',
  '09/12/2026,Fantasma,Leite (kg),"99,00",,,LANCADOR_X',
  '01/12/2026,Honesta,Peso (kg),"230,50",,,LANCADOR_X',
  '10/12/2026,Solução,Peso (kg),"470,00",,,LANCADOR_X',
  "02/12/2026,Honesta,IA,,Touro Novo,sex,LANCADOR_X",
  "03/12/2026,Honesta,Parto,,,,LANCADOR_X",
  "03/12/2026,Honesta,Parto,,,,LANCADOR_X",
].join("\n");
const contagem = (base, id) => base.animais.find((a) => a.id === id).leite.pesagens.length;
const mesclado = calc.mesclarLancamentos(dados, csvLancamentos);
assert(contagem(mesclado, "discreta") === contagem(dados, "discreta"), "leite da planilha não duplica o JSON");
assert(mesclado.animais.length === dados.animais.length, "animal desconhecido ignorado");
assert(!JSON.stringify(mesclado).includes("LANCADOR_X"), "autor do lançamento descartado");
const honestaPlanilha = mesclado.animais.find((a) => a.id === "honesta");
assert(honestaPlanilha.pesoKg === 222 && honestaPlanilha.dataPesagem === "2026-12-03", "peso antigo não substitui o mais novo");
assert(honestaPlanilha.historico.filter((e) => e.tipo === "ia" && e.touro === "Touro Novo" && e.data === "2026-12-02").length === 1, "IA da planilha");
assert(honestaPlanilha.historico.filter((e) => e.tipo === "parto" && e.data === "2026-12-03").length === 1, "parto da planilha sem duplicar");
const solucaoPlanilha = mesclado.animais.find((a) => a.id === "solucao");
assert(solucaoPlanilha.pesoKg === 470 && solucaoPlanilha.dataPesagem === "2026-12-10", "peso mais novo da planilha");
const semFallback = JSON.parse(JSON.stringify(dados));
for (const id of ["discreta", "camponesa", "receita", "legitima", "evidencia"]) {
  const animal = semFallback.animais.find((a) => a.id === id);
  animal.leite.pesagens = animal.leite.pesagens.filter((p) => p.data !== "2026-12-09");
}
const incluido = calc.mesclarLancamentos(semFallback, csvLancamentos);
for (const [id, kg] of [["discreta", 10], ["camponesa", 12], ["receita", 3], ["legitima", 14], ["evidencia", 5]]) {
  const pesos = incluido.animais.find((a) => a.id === id).leite.pesagens;
  const ultima = pesos[pesos.length - 1];
  assert(ultima.kgDia === kg && ultima.data === "2026-12-09", "última da planilha " + id);
}
assert(calc.mesclarLancamentos(incluido, csvLancamentos).animais.find((a) => a.id === "discreta").leite.pesagens.length === incluido.animais.find((a) => a.id === "discreta").leite.pesagens.length, "segunda leitura não duplica");
const marcada = mesclado.animais.find((a) => a.id === "discreta").leite.pesagens.find((p) => p.data === "2026-12-09");
assert(marcada && marcada.fonte === "planilha" && marcada.kgDia === 10, "pesagem confirmada pela planilha");
const csvAtualizada = [
  "Data,Animal,Tipo de lançamento,Valor (kg),Touro / produto / dose,Observação,Quem lançou",
  '09/12/2026,Discreta,Leite (kg),"11,00",,,LANCADOR_X',
  '10/12/2026,Discreta,Leite (kg),"9,00",,,LANCADOR_X',
].join("\n");
const revisada = calc.mesclarLancamentos(dados, csvAtualizada);
const det = calc.detalheLeite(revisada.animais.find((a) => a.id === "discreta"), new Date(2026, 11, 9));
assert(det.pesagens.filter((p) => p.data === "2026-12-09").length === 1 && det.pesagens.find((p) => p.data === "2026-12-09").kgDia === 11, "mesma data substitui o kg");
assert(det.ultima.data === "2026-12-10" && det.ultima.kgDia === 9 && det.ultima.fonte === "planilha", "pesagem nova vira a última");
assert(det.n === 10 && det.soma === 141 && det.acum.kg === Math.round(det.media * det.dl.dias), "média e acumulada usam a soma real");
assert(revisada.planilha.estado === "ok" && revisada.planilha.lidos === 2, "lançamentos lidos");
const curvaReal = calc.pontosCurva(porId.discreta);
assert(curvaReal.tipo === "aberto" && curvaReal.semData === 8 && curvaReal.pontos.length === 1, "Discreta ainda sem curva");
const vacaCurva = {
  grupo: "vacas",
  leite: {
    dataParto: "2026-03-20",
    pesagens: [
      { mes: 1, kgDia: 18 },
      { mes: 2, kgDia: 12, data: "2026-06-18" },
      { mes: 3, kgDia: 16, data: "2026-05-19" },
      { mes: 4, kgDia: 10, data: "2026-12-09" },
    ],
  },
};
const curva = calc.pontosCurva(vacaCurva);
assert(curva.tipo === "curva" && curva.semData === 1 && curva.pontos.length === 3, "curva só com data");
assert(curva.pontos[0].data === "2026-05-19" && curva.pontos[0].dl === 60 && curva.pontos[0].kg === 16, "D.L da primeira data");
assert(curva.pontos[curva.pico].kg === 16 && curva.pontos[curva.ultima].kg === 10 && curva.pontos[curva.ultima].dl === 264, "pico e última");
assert(calc.pontosCurva({ grupo: "vacas", leite: { pesagens: [{ kgDia: 10, data: "2026-12-09" }] } }).tipo === "aberto", "sem parto não desenha");
assert(app.includes("formula-leite"), "conta do leite visível");

const adaptador = require("../js/adaptador.js");
const migrar = require("../scripts/migrar.js");
const voltou = adaptador.linhasParaCaderno(adaptador.cadernoParaLinhas(dados));
assert(JSON.stringify(voltou) === JSON.stringify(dados), "json, linhas e de volta");
for (const animal of dados.animais) {
  const outro = voltou.animais.find((item) => item.id === animal.id);
  assert(JSON.stringify(calc.diasEmLactacao(animal, diaDl)) === JSON.stringify(calc.diasEmLactacao(outro, diaDl)), "D.L ida e volta " + animal.id);
  assert(JSON.stringify(calc.indicadoresRepro(animal, diaInd)) === JSON.stringify(calc.indicadoresRepro(outro, diaInd)), "indicadores ida e volta " + animal.id);
  assert(JSON.stringify(calc.statusReprodutivo(animal, hoje)) === JSON.stringify(calc.statusReprodutivo(outro, hoje)), "status ida e volta " + animal.id);
  assert(JSON.stringify(calc.datasReprodutivas(animal, hoje)) === JSON.stringify(calc.datasReprodutivas(outro, hoje)), "datas ida e volta " + animal.id);
  assert(JSON.stringify(calc.resumoLeite(animal.leite && animal.leite.pesagens)) === JSON.stringify(calc.resumoLeite(outro.leite && outro.leite.pesagens)), "leite ida e volta " + animal.id);
}
assert(calc.producaoRebanho(dados.animais, diaDl).kg === calc.producaoRebanho(voltou.animais, diaDl).kg, "rebanho ida e volta");
function semPlanilha(caderno) {
  const copia = JSON.parse(JSON.stringify(caderno));
  delete copia.planilha;
  return copia;
}
function ordenar(valor) {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor && typeof valor === "object") {
    return Object.keys(valor).sort().reduce((saida, chave) => {
      saida[chave] = ordenar(valor[chave]);
      return saida;
    }, {});
  }
  return valor;
}
assert(JSON.stringify(ordenar(semPlanilha(adaptador.linhasParaCaderno(adaptador.cadernoParaLinhas(mesclado))))) === JSON.stringify(ordenar(semPlanilha(mesclado))), "mescla ida e volta");
const semData = adaptador.cadernoParaLinhas(dados).eventos.filter((evento) => evento.animal_id === "discreta" && evento.tipo === "pesagem_leite" && evento.mes === 1)[0];
assert(semData && semData.data === null && semData.kg === 18, "pesagem sem data continua sem data");
assert(migrar.dataIso("09/12/2026") === "2026-12-09" && migrar.dataIso("09-12-2026") === "2026-12-09" && migrar.dataIso("09.12.2026") === "2026-12-09", "datas da planilha");
assert(migrar.dataIso("9/12/2026") === "2026-12-09" && migrar.dataIso("09/12/26") === "2026-12-09" && migrar.dataIso("  09 - 12 - 2026 ") === "2026-12-09", "data curta e com espaço");
assert(migrar.dataIso("31/02/2026") === "" && migrar.dataIso("29/02/2024") === "2024-02-29", "data impossível e bissexto");
const csvTraco = [
  "Data,Animal,Tipo de lançamento,Valor (kg),Touro / produto / dose,Observação,Quem lançou",
  '"09-12-2026","Honesta","Leite (kg)","17,00",,,LANCADOR_X',
].join("\n");
const comTraco = migrar.prepararCaderno(dados, csvTraco);
const honestaTraco = comTraco.animais.find((animal) => animal.id === "honesta");
assert(honestaTraco.grupo === "novilhas" && honestaTraco.leite.dataParto == null, "honesta continua sem parto");
assert(honestaTraco.leite.pesagens.length === 1 && honestaTraco.leite.pesagens[0].kgDia === 17 && honestaTraco.leite.pesagens[0].data === "2026-12-09", "leite com data em traço");
assert(calc.diasEmLactacao(honestaTraco, diaInd) === null, "D.L da honesta segue em aberto");
assert(!JSON.stringify(comTraco).includes("LANCADOR_X"), "autor fora da migração");
const linhasTraco = adaptador.cadernoParaLinhas(comTraco);
assert(JSON.stringify(semPlanilha(adaptador.linhasParaCaderno(linhasTraco))) === JSON.stringify(semPlanilha(comTraco)), "honesta ida e volta");
assert(JSON.stringify(linhasTraco.eventos.map((evento) => evento.id)) === JSON.stringify(adaptador.cadernoParaLinhas(migrar.prepararCaderno(dados, csvTraco)).eventos.map((evento) => evento.id)), "segunda leitura sem id novo");
const schema = fs.readFileSync(path.join(raiz, "supabase/schema.sql"), "utf8");
const vistaEventos = schema.slice(schema.indexOf("view public.caderno_eventos"), schema.indexOf("grant usage on schema public"));
assert(schema.includes("enable row level security") && schema.includes("editores") && schema.includes("fotos"), "schema com rls, editores e fotos");
assert(schema.includes("lancado_por") && !vistaEventos.includes("lancado_por") && !vistaEventos.includes("updated_by"), "quem lançou fora da leitura pública");
assert(!/senha|password|banco/i.test(schema), "schema sem segredo financeiro");
const Hoje = require("../js/render/hoje.js");
const Rotas = require("../js/rotas.js");
const Foto = require("../js/editor/foto.js");
const Cadastro = require("../js/editor/cadastro.js");
const diaHoje = new Date(2026, 11, 10);
const painelPartos = Hoje.partos(calc, dados.animais, diaHoje);
assert(painelPartos.length > 0 && painelPartos[0].dias >= 0, "partos previstos usam o cálculo");
assert(Hoje.secagens(calc, [], diaHoje).length === 0, "secagem sem dados");
const diaSeca = new Date(2026, 11, 17);
const secaDiscreta = Hoje.secagens(calc, dados.animais, diaSeca).find((item) => item.id === "discreta");
assert(secaDiscreta && secaDiscreta.dias === 3 && secaDiscreta.data === "20/12/2026", "Discreta seca em 3 dias");
assert(secaDiscreta.dias <= 14 && secaDiscreta.dias <= 30, "Discreta passa no aviso de 14 e no painel de 30");
const atrasada = Hoje.secagens(calc, [{
  id: "teste-seca",
  nome: "Teste",
  grupo: "vacas",
  categoria: "Vaca prenhe",
  gestacaoAtual: true,
  dataIA: "2026-04-25",
}], diaSeca)[0];
assert(atrasada && atrasada.atrasada && atrasada.dias === 0 && atrasada.data === "01/12/2026", "secagem vencida continua sem dia negativo");
assert(String(atrasada.dias).indexOf("-") === -1 && !JSON.stringify(atrasada).includes("-16"), "sem contagem negativa");
assert(Hoje.htmlHoje(calc, [{
  id: "teste-seca",
  nome: "Teste",
  grupo: "vacas",
  categoria: "Vaca prenhe",
  gestacaoAtual: true,
  dataIA: "2026-04-25",
}], diaSeca).includes("secar 01/12/2026"), "rótulo secar na data");
assert(!Hoje.secagens(calc, dados.animais, new Date(2027, 1, 23)).some((item) => item.id === "discreta"), "sem secagem depois do parto");
assert(app.includes("item.atrasada || item.dias <= limite") && app.includes('"secar " + item.data'), "avisos tratam a secagem vencida");
const fonteBarras = app.slice(app.indexOf("function barras"), app.indexOf("function linhaCurva"));
const barras = new Function("esc", fonteBarras + "\nreturn barras;")(function (valor) {
  return String(valor == null ? "" : valor).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
});
const htmlBarras = barras([["Vacas", 2], ["Bois", 9]]);
assert(!fonteBarras.includes("<svg") && !fonteBarras.includes("viewBox") && !htmlBarras.includes("<svg") && !htmlBarras.includes("viewBox"), "barras sem svg");
assert(htmlBarras.includes('role="img"') && htmlBarras.includes("aria-label") && htmlBarras.includes("Bois") && htmlBarras.includes(">9<"), "maior valor da barra fica visível");
assert(css.includes(".barras") && css.includes(".barra-trilho") && css.includes("height: 14px") && css.includes("font-size: 14px") && css.includes("font-size: 13px"), "tamanho das barras");
assert(css.includes(".grafico"), "curva continua com a classe grafico");
assert(Hoje.htmlHoje(calc, [], diaHoje).includes("em aberto"), "hoje em aberto");
assert(Hoje.mesAnoBr("2026-12") === "dez/2026" && Hoje.mesAnoBr("2026-01") === "jan/2026" && Hoje.mesAnoBr("") === "", "mês em português");
const trechoAtividade = app.slice(app.indexOf("var meses = {}"), app.indexOf("var persistencias"));
assert(trechoAtividade.includes("mesAnoBr(chave)") && !trechoAtividade.includes("return [chave, meses[chave]]"), "histórico não usa aaaa-mm como rótulo");
const trechoRelatorio = app.slice(app.indexOf("function linhasRelatorio"), app.indexOf("function htmlRelatorios"));
assert(trechoRelatorio.includes("formatarData(C.paraISO(datas.parto))") && trechoRelatorio.includes("formatarData(C.paraISO(datas.secagem))") && trechoRelatorio.includes("formatarData(C.paraISO(datas.retorno))"), "relatório de reprodução em dd/mm/aaaa");
assert(trechoRelatorio.includes("formatarData(item.data)"), "pesagem e histórico formatam a data");
assert(!/\d{4}-\d{2}-\d{2}/.test(trechoRelatorio), "linhas do relatório sem data iso");
assert(app.includes('type="date"'), "campos de data continuam nativos");
assert(Rotas.rota("#animal/discreta/editar").tipo === "editar" && Rotas.rota("#novo").tipo === "novo", "rotas de edição");
const linkConsulta = Rotas.lerLinkEntrada("?error_code=otp_expired", "");
const linkHash = Rotas.lerLinkEntrada("", "#error=access_denied");
const linkLimpo = Rotas.lerLinkEntrada("", "");
const linkCalendario = Rotas.lerLinkEntrada("", "#calendario");
const linkComRota = Rotas.lerLinkEntrada("?error_code=otp_expired", "#calendario");
assert(linkConsulta.expirado && linkConsulta.hash === "", "erro na consulta");
assert(linkHash.expirado && linkHash.hash === "", "erro no hash");
assert(!linkLimpo.expirado, "sem erro de link");
assert(!linkCalendario.expirado && linkCalendario.hash === "#calendario", "calendário não é erro");
assert(linkComRota.expirado && linkComRota.hash === "#calendario", "rota real sobrevive ao link expirado");
assert(app.includes("history.replaceState") && app.includes('role="alert"'), "entrada limpa o link expirado");
const entrada = app.slice(app.indexOf("function htmlLogin"), app.indexOf("function htmlTopo"));
assert(entrada.includes(">Usuário</label>") && entrada.includes(">Senha</label>") && entrada.includes('type="password"') && entrada.includes('autocomplete="current-password"') && entrada.includes(">Entrar</button>") && entrada.includes('placeholder="administrador"'), "entrada pede usuário e senha");
assert(!entrada.includes("Enviar link") && !entrada.includes('type="email"'), "entrada não pede o link por e-mail");
const emailDeUsuario = new Function(app.slice(app.indexOf("function emailDeUsuario"), app.indexOf("function htmlLogin")) + "\nreturn emailDeUsuario;")();
assert(emailDeUsuario("Administrador") === "administrador@caderno-fazenda.local" && emailDeUsuario("  administrador  ") === "administrador@caderno-fazenda.local", "usuário vira e-mail local");
assert(emailDeUsuario("  Admin@Exemplo.com ") === "Admin@Exemplo.com", "e-mail informado segue como está");
assert(app.includes("Usuário ou senha incorretos.") && api.includes("signInWithPassword"), "senha incorreta tem aviso e usa a sessão");
assert(app.includes('alvo.closest && alvo.closest("#entrada")'), "entrada continua sem redesenhar no envio");
assert(Rotas.rota("#visao").grupo === "visao" && Rotas.rota("#lancar").tipo === "lancar", "rotas conhecidas");
assert(Cadastro.idDeNome("Solução") === "solucao" && Cadastro.idDeNome("") === "", "identificador do nome");
let fotoPasso = Foto.proximaTentativa(200 * 1024, 0.8, 1200);
assert(fotoPasso.qualidade === 0.7 && fotoPasso.pronto === false, "foto reduz a qualidade");
fotoPasso = Foto.proximaTentativa(200 * 1024, 0.45, 1200);
assert(fotoPasso.largura < 1200, "foto reduz a largura");
assert(Foto.proximaTentativa(100 * 1024, 0.8, 1200).pronto === true, "foto dentro do limite");
assert(Foto.posicaoCss(70) === "center 70%", "enquadramento");
assert(Foto.lerEnquadramento("center 30%").y === 30 && Foto.lerEnquadramento("center 30%").x === 50 && Foto.lerEnquadramento("center 30%").z === 1, "enquadramento antigo continua válido");
assert(Foto.textoEnquadramento(50, 30, 1.2) === "50% 30% 1.2" && Foto.lerEnquadramento("50% 30% 1.2").z === 1.2, "enquadramento com zoom");
assert(app.includes('data-acao="ampliar"') && app.includes("foto-ampliada") && app.includes('data-acao="fechar-foto"') && css.includes("aspect-ratio: 4 / 3"), "foto abre ampliada");
assert(app.includes("foto-lista") && app.includes("function htmlRebanho") && app.slice(app.indexOf("function htmlRebanho"), app.indexOf("function htmlLancamento")).includes("htmlMoldura"), "rebanho reserva a miniatura");
assert(!app.includes("data-enviar-foto") && !fs.readFileSync(path.join(raiz, "js/editor/cadastro.js"), "utf8").includes("data-enviar-foto"), "sem botão de foto morto");
assert(fs.readFileSync(path.join(raiz, "supabase/migrations/091_touros_foto_posicao.sql"), "utf8").includes('"fotoPosicao"') && api.includes("caminhoFotoTouro") && api.includes("/animals/touros/"), "touro guarda posição e usa caminho permitido");
const config = fs.readFileSync(path.join(raiz, "js/config.js"), "utf8");
assert(config.includes("https://ufybfrfliuvvgxbdropf.supabase.co"), "url publica");
assert(config.includes("sb_publishable_QWyysKJS2JZlnMTlcIVkIA__Sm4AlJX"), "chave anon publica");
assert(!/service_role/i.test(config + app + api + html), "sem chave de serviço no site");
assert(!fs.readFileSync(path.join(raiz, ".gitignore"), "utf8").includes("js/config.js"), "config.js pode ir no git");
const Vld = require("../js/editor/validacoes.js");
const Fila = require("../js/editor/fila.js");
assert(Vld.dataValida("2026-12-09") && !Vld.dataValida("2026-02-31") && !Vld.dataValida(""), "data do lançamento");
assert(!Vld.validarLancamento({ animalId: "discreta", tipo: "leite", data: "2026-12-10", kg: "0" }, [], []).ok, "kg zero");
assert(!Vld.validarLancamento({ animalId: "discreta", tipo: "leite", data: "2026-12-10", kg: "-2" }, [], []).ok, "kg negativo");
const leiteOk = Vld.validarLancamento({ animalId: "discreta", tipo: "leite", data: "2026-12-10", kg: "17,5" }, [], []);
assert(leiteOk.ok && leiteOk.kg === 17.5 && leiteOk.duplicado === null, "kg com vírgula");
const partosDiscreta = [{ id: "p", animal_id: "discreta", tipo: "parto", data: "2026-03-20" }];
assert(!Vld.validarLancamento({ animalId: "discreta", tipo: "ia", data: "2026-03-19" }, partosDiscreta, []).ok, "ia antes do parto");
assert(Vld.validarLancamento({ animalId: "discreta", tipo: "ia", data: "2026-03-20" }, partosDiscreta, []).ok, "ia no dia do parto");
assert(Vld.validarLancamento({ animalId: "honesta", tipo: "ia", data: "2026-12-01" }, [], []).ok, "ia sem parto anterior");
assert(Vld.validarLancamento({ animalId: "receita", tipo: "cio", data: "2026-11-10" }, [], []).ok, "cio sem kg");
const duplicado = Vld.validarLancamento(
  { animalId: "discreta", tipo: "leite", data: "2026-12-09", kg: "10" },
  [{ id: "x", animal_id: "discreta", tipo: "pesagem_leite", data: "2026-12-09" }],
  []
);
assert(duplicado.ok && duplicado.duplicado && duplicado.duplicado.id === "x", "duplicado no caderno");
const caixa = Fila.memoria();
Fila.enfileirar(caixa, { id: "a", animalId: "discreta", tipo: "leite", data: "2026-12-11", kg: 4 });
Fila.enfileirar(caixa, { id: "a", animalId: "outra", tipo: "leite", data: "2026-12-11", kg: 9 });
assert(Fila.contar(caixa) === 1, "fila não duplica o mesmo id");
Fila.enfileirar(caixa, { animalId: "camponesa", tipo: "peso", data: "2026-12-11", kg: 2 });
assert(Fila.contar(caixa) === 2, "fila guarda outro lançamento");
const idFila = Fila.pendentes(caixa).find((item) => item.animalId === "camponesa").id;
const duplicadoFila = Vld.validarLancamento({ animalId: "camponesa", tipo: "peso", data: "2026-12-11", kg: "3" }, [], Fila.pendentes(caixa));
assert(duplicadoFila.duplicado && duplicadoFila.duplicado.origem === "fila", "duplicado na fila");
Fila.retirar(caixa, "a");
assert(Fila.contar(caixa) === 1 && Fila.pendentes(caixa)[0].id === idFila, "fila tira o que já foi enviado");
assert(schema.includes("to_jsonb(new) - 'updated_at'") && schema.includes("revoke all on function public.registrar_auditoria()"), "auditoria ignora atualização vazia");
const Persistencia = require("../js/persistencia.js");
assert(Persistencia.persistenciaUltimaPico(null).tipo === "aberto", "persistência sem lista");
assert(Persistencia.persistenciaUltimaPico([]).tipo === "aberto", "persistência sem pesagem");
assert(Persistencia.persistenciaUltimaPico([{ kgDia: 18, mes: 1 }]).tipo === "aberto", "persistência ignora pesagem sem data");
assert(Persistencia.persistenciaUltimaPico([{ data: "2026-01-01", kgDia: 0 }]).tipo === "aberto", "persistência sem pico");
const meio = Persistencia.persistenciaUltimaPico([
  { data: "2026-03-01", kgDia: 20 },
  { data: "2026-06-01", kgDia: 10 },
]);
assert(meio.tipo === "percentual" && meio.percentual === 50 && meio.texto === "50,0%", "persistência última/pico");
const igual = Persistencia.persistenciaUltimaPico([
  { data: "2026-03-01", kgDia: 16 },
  { data: "2026-04-01", kgDia: 16 },
]);
assert(igual.percentual === 100 && igual.texto === "100,0%", "persistência 100% quando última = pico");
const umDia = Persistencia.persistenciaUltimaPico([{ data: "2026-12-09", kgDia: 17 }]);
assert(umDia.percentual === 100, "uma pesagem real é o próprio pico");
const umaNaTela = Persistencia.textoExibido([{ data: "2026-12-09", kgDia: 17 }]);
assert(umaNaTela.texto === "em aberto" && umaNaTela.nota.indexOf("Falta outra pesagem") === 0, "uma pesagem não destaca 100%");
assert(Persistencia.textoExibido([{ data: "2026-03-01", kgDia: 16 }, { data: "2026-04-01", kgDia: 16 }]).texto === "100,0%", "duas pesagens iguais mostram 100%");
assert(Persistencia.textoExibido([]).texto === "em aberto" && Persistencia.textoExibido([]).nota === "", "sem pesagem continua em aberto");
assert(app.includes("Persistência (última/pico)"), "rótulo da persistência");

console.log(falhas ? `Falhas: ${falhas}. Ok: ${ok}.` : `Ok: ${ok}.`);
process.exit(falhas ? 1 : 0);
