import * as Api from "./api.js";

var C = window.CadernoCalculos;
var P = window.CadernoPersistencia;
var V = window.CadernoValidacoes;
var F = window.CadernoFila;
var Foto = window.CadernoFoto;
var Adaptador = window.CadernoAdaptador;

var NAV = [
  ["painel", "Dashboard"],
  ["rebanho", "Rebanho"],
  ["reproducao", "Reprodução"],
  ["leite", "Produção leiteira"],
  ["genealogia", "Genealogia"],
  ["touros", "Touros"],
  ["calendario", "Calendário"],
  ["relatorios", "Relatórios"],
  ["admin", "Administração"],
  ["configuracoes", "Configurações"],
];

var NOTA_INDICADORES = "Dias pós-parto = hoje − último parto, e continua depois da secagem. A janela ideal vai do 45º ao 81º dia. IEP real só quando há duas datas de parto; senão, IEP previsto = previsão de parto − último parto. — (sem prenhez) quando não há prenhez para prever. O que falta fica em aberto.";

var supabase = null;
var sessao = null;
var papel = "";
var orgId = "";
var caderno = null;
var organizacao = null;
var membros = [];
var auditoria = [];
var erro = "";
var aviso = "";
var linkExpirado = false;
var online = navigator.onLine;
var menuAberto = false;
var ui = {
  pagina: 1,
  ordem: "nome",
  grupo: "",
  busca: "",
  de: "",
  ate: "",
  calModo: "mes",
  cursor: "",
  relatorio: "rebanho",
  animalRel: "",
  confirmar: "",
  ampliar: null,
  pesoId: "",
  comparar: {},
};

function marca() {
  return (window.CADERNO_CONFIG && window.CADERNO_CONFIG.MARCA) || {};
}

function esc(valor) {
  return String(valor == null ? "" : valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function numeroPt(valor) {
  var n = Number(valor);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

function isoHoje(data) {
  var d = data || new Date();
  var m = d.getMonth() + 1;
  var dia = d.getDate();
  return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (dia < 10 ? "0" : "") + dia;
}

function moverCursor(iso, modo, delta) {
  var base = new Date(String(iso) + "T12:00:00");
  var passo = Number(delta) || 0;
  if (modo === "dia") base.setDate(base.getDate() + passo);
  else if (modo === "semana") base.setDate(base.getDate() + passo * 7);
  else {
    var dia = base.getDate();
    base.setDate(1);
    base.setMonth(base.getMonth() + passo);
    var ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(dia, ultimo));
  }
  return isoHoje(base);
}

function podeLancar() {
  return papel === "owner" || papel === "admin" || papel === "editor";
}

function podeMarca() {
  return papel === "owner" || papel === "admin";
}

function nomePapel(valor) {
  if (valor === "owner") return "Titular";
  if (valor === "admin") return "Administração";
  if (valor === "editor") return "Edição";
  if (valor === "viewer") return "Leitura";
  return "em aberto";
}

function animais() {
  return (caderno && caderno.animais) || [];
}

function eventos() {
  return (caderno && caderno._eventos) || [];
}

function acharAnimal(id) {
  return animais().filter(function (animal) { return animal.id === id; })[0] || null;
}

function nomeAnimal(id) {
  var animal = acharAnimal(id);
  return animal ? animal.nome : id;
}

function donos() {
  var lista = caderno && caderno.fazenda && caderno.fazenda.responsaveis;
  if (!Array.isArray(lista)) return [];
  return lista.filter(function (nome) { return String(nome || "").trim(); });
}

function noPeriodo(iso) {
  if (!iso) return !ui.de && !ui.ate;
  if (ui.de && iso < ui.de) return false;
  if (ui.ate && iso > ui.ate) return false;
  return true;
}

function pesagensReais(animal) {
  var lista = animal && animal.leite && animal.leite.pesagens ? animal.leite.pesagens : [];
  return lista.filter(function (item) { return item && item.data && Number(item.kgDia) > 0; });
}

function leituraPersistencia(animal) {
  return P.textoExibido(animal && animal.leite && animal.leite.pesagens);
}

function textoPersistencia(animal) {
  return leituraPersistencia(animal).texto;
}

function statusDe(animal) {
  return C.statusReprodutivo(animal, new Date()) || "em aberto";
}

function emLactacao(animal) {
  var dl = C.diasEmLactacao(animal, new Date());
  return !!(dl && dl.tipo === "lactacao");
}

function contarGrupo(grupo) {
  return animais().filter(function (animal) { return animal.grupo === grupo; }).length;
}

function producaoDoDia() {
  var hoje = isoHoje(new Date());
  var total = 0;
  var n = 0;
  animais().forEach(function (animal) {
    pesagensReais(animal).forEach(function (item) {
      if (item.data === hoje) {
        total += Number(item.kgDia);
        n += 1;
      }
    });
  });
  if (!n) return null;
  return { total: total, n: n };
}

function mediaUltimas() {
  var soma = 0;
  var n = 0;
  animais().forEach(function (animal) {
    var item = P.persistenciaUltimaPico(animal.leite && animal.leite.pesagens);
    if (item.tipo !== "percentual") return;
    soma += item.ultima;
    n += 1;
  });
  if (!n) return null;
  return { media: soma / n, n: n };
}

function proximos(limite) {
  var hoje = new Date();
  var partos = window.CadernoHoje.partos(C, animais(), hoje).filter(function (item) { return item.dias <= limite; });
  var secagens = window.CadernoHoje.secagens(C, animais(), hoje).filter(function (item) {
    return item.atrasada || item.dias <= limite;
  });
  var retornos = window.CadernoHoje.retornos(C, animais(), hoje).filter(function (item) { return item.falta <= limite; });
  return { partos: partos, secagens: secagens, retornos: retornos };
}

function barras(pares) {
  var maximo = 1;
  pares.forEach(function (par) { if (Number(par[1]) > maximo) maximo = Number(par[1]); });
  var linhas = pares.map(function (par) {
    var valor = Number(par[1]) || 0;
    var pct = Math.max(0, Math.round((valor / maximo) * 1000) / 10);
    return '<div class="barra-linha">' +
      '<span class="barra-nome">' + esc(par[0]) + "</span>" +
      '<span class="barra-trilho"><span class="barra-preenchimento" style="width:' + pct + '%"></span></span>' +
      '<span class="barra-numero">' + esc(String(par[1])) + "</span></div>";
  }).join("");
  var rotulo = pares.map(function (par) { return par[0] + " " + par[1]; }).join(", ");
  return '<div class="barras" role="img" aria-label="' + esc(rotulo) + '">' + linhas + "</div>";
}

function linhaCurva(animal) {
  var curva = C.pontosCurva(animal);
  if (!curva || curva.tipo !== "curva" || !curva.pontos.length) return "";
  var pontos = curva.pontos;
  var maxKg = 1;
  var maxDl = 1;
  pontos.forEach(function (ponto) {
    if (ponto.kg > maxKg) maxKg = ponto.kg;
    if (ponto.dl > maxDl) maxDl = ponto.dl;
  });
  var x0 = 40;
  var y0 = 100;
  var d = pontos.map(function (ponto) {
    var x = x0 + (ponto.dl / maxDl) * 250;
    var y = y0 - (ponto.kg / maxKg) * 80;
    return x + "," + y;
  }).join(" ");
  return '<svg class="grafico" viewBox="0 0 320 130" role="img" aria-label="Curva de ' + esc(animal.nome) + ', dias e kg">' +
    '<line x1="' + x0 + '" y1="16" x2="' + x0 + '" y2="' + y0 + '" stroke="#5c6560"></line>' +
    '<line x1="' + x0 + '" y1="' + y0 + '" x2="300" y2="' + y0 + '" stroke="#5c6560"></line>' +
    '<text x="6" y="18" fill="#1c2420" font-size="11">kg</text>' +
    '<text x="46" y="18" fill="#1c2420" font-size="11">' + esc(String(Math.round(maxKg))) + "</text>" +
    '<text x="46" y="114" fill="#1c2420" font-size="11">0</text>' +
    '<text x="250" y="118" fill="#1c2420" font-size="11">' + esc(String(Math.round(maxDl))) + " d</text>" +
    '<polyline fill="none" stroke="#1f3d32" stroke-width="2" points="' + d + '"></polyline></svg>';
}

function lerRota() {
  var bruto = decodeURIComponent(String(location.hash || "#painel").replace(/^#/, ""));
  if (!bruto || bruto === "visao") return { nome: "painel" };
  if (bruto === "novo") return { nome: "rebanho", novo: true };
  if (bruto === "lancar") return { nome: "rebanho", lancar: true };
  if (bruto.indexOf("animal/") === 0) {
    var partes = bruto.split("/");
    return { nome: "animal", id: partes[1], aba: partes[2] || "resumo" };
  }
  if (bruto.indexOf("touro/") === 0) return { nome: "touros", id: bruto.slice(6) };
  var ok = NAV.some(function (item) { return item[0] === bruto; });
  return { nome: ok ? bruto : "painel" };
}

function emailDeUsuario(usuario) {
  var texto = String(usuario || "").trim();
  if (texto.indexOf("@") >= 0) return texto;
  return texto.toLowerCase() + "@caderno-fazenda.local";
}

function htmlLogin() {
  var m = marca();
  return '<main class="login" id="entrada" data-testid="entrada">' +
    '<section class="login-cartao vidro">' +
    "<h1>" + esc(m.nome || "Caderno") + "</h1>" +
    '<p class="frase">' + esc(m.frase || "") + "</p>" +
    "<p>Proprietário</p><p class=\"dono\">" + esc(m.proprietario || "em aberto") + "</p>" +
    (linkExpirado ? '<p role="alert">Este link de entrada expirou ou já foi usado. Entre com usuário e senha.</p>' : "") +
    '<form data-form="entrar">' +
    '<label for="entrar-usuario">Usuário</label>' +
    '<input id="entrar-usuario" class="campo" name="usuario" autocomplete="username" placeholder="administrador" required>' +
    '<label for="entrar-senha">Senha</label>' +
    '<input id="entrar-senha" class="campo" type="password" name="senha" autocomplete="current-password" required>' +
    '<button class="botao" type="submit" data-entrar>Entrar</button>' +
    (aviso ? '<p role="status">' + esc(aviso) + "</p>" : "") +
    "</form></section></main>";
}

function htmlTopo(rota) {
  var nome = (caderno && caderno.fazenda && caderno.fazenda.nome) || marca().nome || "Caderno";
  var avisos = proximos(14);
  var nAvisos = avisos.partos.length + avisos.secagens.length + avisos.retornos.length;
  var email = sessao && sessao.user ? sessao.user.email : "";
  return '<header class="topo vidro">' +
    '<button type="button" class="botao secundario menu-botao" data-acao="menu" aria-expanded="' + (menuAberto ? "true" : "false") + '" aria-controls="menu-lateral">Menu</button>' +
    "<h1>" + esc(nome) + "</h1>" +
    '<input class="campo busca" type="search" placeholder="Buscar animal" value="' + esc(ui.busca) + '" data-busca aria-label="Buscar animal">' +
    '<button type="button" class="botao secundario" data-acao="avisos">Avisos (' + nAvisos + ")</button>" +
    '<span class="conexao' + (online ? "" : " off") + '">' + (online ? "Conectado" : "Sem conexão") + "</span>" +
    (podeLancar() ? '<a class="botao" href="#lancar">Lançar</a><a class="botao secundario" href="#novo">Novo animal</a>' : "") +
    '<details class="menu-usuario">' +
    '<summary class="botao secundario">Conta</summary>' +
    '<div class="menu-usuario-painel vidro">' +
    "<p>" + esc(email || "em aberto") + "</p>" +
    "<p>" + esc(nomePapel(papel)) + "</p>" +
    '<button type="button" class="botao secundario" data-sair>Sair</button>' +
    "</div></details></header>";
}

function icone(id) {
  var formas = {
    painel: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    rebanho: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="9" r="3"/><path d="M4 19c1-3 3-4 4-4s3 1 4 4M13 19c1-3 2-4 3-4s2 1 4 4"/>',
    genealogia: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M12 7v4M12 11H6v5M12 11h6v5"/>',
    touros: '<path d="M5 10c0-4 3-6 7-6s7 2 7 6"/><path d="M8 19v-5h8v5"/><path d="M4 8L2 4M20 8l2-4"/>',
    reproducao: '<circle cx="12" cy="12" r="7"/><path d="M12 8v5l3 2"/>',
    leite: '<path d="M8 4h8l-1 14a3 3 0 0 1-6 0L8 4z"/>',
    calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
    relatorios: '<path d="M6 20V10M12 20V4M18 20v-7"/>',
    admin: '<circle cx="12" cy="8" r="3"/><path d="M5 20c1-4 3-6 7-6s6 2 7 6"/>',
    configuracoes: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>'
  };
  return '<svg class="icone" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    (formas[id] || "") + "</svg>";
}

function htmlMenu(rota) {
  var nome = (caderno && caderno.fazenda && caderno.fazenda.nome) || marca().nome || "";
  var local = (caderno && caderno.fazenda && caderno.fazenda.local) || marca().frase || "";
  function link(id, rotulo) {
    var ativo = rota.nome === id || (id === "rebanho" && rota.nome === "animal");
    return '<a href="#' + id + '"' + (ativo ? ' class="ativo"' : "") + ">" + icone(id) + "<span>" + esc(rotulo) + "</span></a>";
  }
  var grupos = [
    ["Rebanho", [["rebanho", "Rebanho"], ["genealogia", "Genealogia"], ["touros", "Touros"]]],
    ["Produção", [["reproducao", "Reprodução"], ["leite", "Produção leiteira"], ["calendario", "Calendário"]]],
    ["Gestão", [["relatorios", "Relatórios"], ["admin", "Administração"], ["configuracoes", "Configurações"]]]
  ];
  return '<nav class="menu vidro" id="menu-lateral" aria-label="Seções">' +
    '<div class="marca-menu"><strong>' + esc(nome) + "</strong><span>" + esc(local) + "</span></div>" +
    link("painel", "Dashboard") +
    grupos.map(function (grupo) {
      return '<p class="menu-grupo">' + esc(grupo[0]) + "</p>" + grupo[1].map(function (item) {
        return link(item[0], item[1]);
      }).join("");
    }).join("") + "</nav>";
}

function cartaoNumero(titulo, valor) {
  var texto = valor == null || valor === "" ? "em aberto" : String(valor);
  return '<article class="cartao"><h3>' + esc(titulo) + '</h3><p class="numero">' + esc(texto) + "</p></article>";
}

function htmlPainel() {
  var dia = producaoDoDia();
  var media = mediaUltimas();
  var prenhes = animais().filter(function (animal) { return C.emGestacao(animal); }).length;
  var vazias = animais().filter(function (animal) { return C.statusReprodutivo(animal, new Date()) === "Vazia"; }).length;
  var lactacao = animais().filter(emLactacao).length;
  var avisos = proximos(30);
  var resumo = C.resumoIndicadores(animais(), new Date());
  var porData = {};
  eventos().forEach(function (evento) {
    if (evento.tipo !== "pesagem_leite" || !evento.data || !noPeriodo(evento.data)) return;
    porData[evento.data] = (porData[evento.data] || 0) + Number(evento.kg || 0);
  });
  var serie = Object.keys(porData).sort().map(function (data) {
    return [C.formatarData(data), Math.round(porData[data] * 10) / 10];
  });
  var meses = {};
  eventos().forEach(function (evento) {
    if (!evento.data || !noPeriodo(evento.data)) return;
    var chave = evento.data.slice(0, 7);
    meses[chave] = (meses[chave] || 0) + 1;
  });
  var atividade = Object.keys(meses).sort().map(function (chave) {
    return [window.CadernoHoje.mesAnoBr(chave), meses[chave]];
  });
  var persistencias = animais().map(function (animal) {
    return [animal.nome, textoPersistencia(animal), animal.id];
  }).filter(function (item) { return item[1] !== "em aberto"; });
  return '<section data-testid="painel">' +
    '<div class="ferramentas"><label>De <input class="campo" type="date" data-periodo="de" value="' + esc(ui.de) + '"></label>' +
    '<label>Até <input class="campo" type="date" data-periodo="ate" value="' + esc(ui.ate) + '"></label></div>' +
    '<article class="cartao"><h2>O que fazer agora</h2>' +
    "<h3>Secagens</h3>" + listaAvisos(avisos.secagens, "dias") +
    "<h3>Partos</h3>" + listaAvisos(avisos.partos, "dias") +
    "<h3>Conferência IA+21</h3>" + listaAvisos(avisos.retornos, "falta") +
    "</article>" +
    '<div class="metricas">' +
    cartaoNumero("Em lactação", lactacao) +
    cartaoNumero("Prenhes", prenhes) +
    cartaoNumero("Vazias", vazias) +
    cartaoNumero("Produção do dia", dia ? numeroPt(dia.total) + " kg" : "em aberto") +
    "</div>" +
    '<p class="composicao">Vacas ' + contarGrupo("vacas") + " · Novilhas " + contarGrupo("novilhas") +
    " · Bezerros " + contarGrupo("bezerros") + " · Bois " + contarGrupo("bois") +
    '. <span class="nota">Série histórica de cabeças: em aberto.</span></p>' +
    '<p class="nota">Média das últimas pesagens: ' + (media ? numeroPt(media.media) + " kg" : "em aberto") + ".</p>" +
    '<div class="grade-2">' +
    '<article class="cartao"><h2>Produção leiteira</h2>' + (serie.length ? barras(serie.slice(-12)) : '<p class="em-aberto">em aberto</p>') +
    '<p class="nota">Soma, por data, das pesagens de leite que têm data. O filtro acima vale para este gráfico.</p></article>' +
    '<article class="cartao"><h2>Reprodução</h2>' +
    barras([["Aguardando", resumo.aguardando], ["Na janela", resumo.naJanela], ["Passou", resumo.passou], ["Prenhe na meta", resumo.prenheDentro], ["Prenhe fora", resumo.prenheFora]]) +
    "</article></div>" +
    '<article class="cartao"><h2>Curvas de lactação</h2>' + htmlCurvas() + "</article>" +
    '<article class="cartao"><h2>Histórico de atividades</h2>' + (atividade.length ? barras(atividade) : '<p class="em-aberto">em aberto</p>') + "</article>" +
    '<article class="cartao"><h2>Persistência (última/pico)</h2>' +
    (persistencias.length ? "<ul>" + persistencias.map(function (item) {
      return '<li><a href="#animal/' + esc(item[2]) + '/producao">' + esc(item[0]) + "</a> " + esc(item[1]) + "</li>";
    }).join("") + "</ul>" : '<p class="em-aberto">em aberto</p>') +
    "</article></section>";
}

function listaAvisos(lista, campo) {
  if (!lista.length) return '<p class="em-aberto">em aberto</p>';
  return "<ul>" + lista.map(function (item) {
    var texto = item.atrasada
      ? "secar " + item.data
      : item.falta != null
        ? "IA+21 em " + item.falta + " dias · " + item.data
        : item.data + " · " + item[campo] + " dias";
    return '<li><a href="#animal/' + esc(item.id) + '">' + esc(item.nome) + "</a> " + esc(texto) + "</li>";
  }).join("") + "</ul>";
}

function htmlCurvas() {
  var blocos = animais().map(function (animal) {
    var svg = linhaCurva(animal);
    if (!svg) return "";
    return "<h3>" + esc(animal.nome) + "</h3>" + svg;
  }).join("");
  if (!blocos) return '<p class="em-aberto">em aberto</p>';
  return '<div class="curvas">' + blocos.replace(/<h3>/g, '<article class="curva-item"><h3>').replace(/<\/svg>/g, "</svg></article>") + "</div>";
}

function animaisVisiveis() {
  var termo = ui.busca.trim().toLocaleLowerCase("pt-BR");
  var lista = animais().filter(function (animal) {
    if (ui.grupo && animal.grupo !== ui.grupo) return false;
    if (!termo) return true;
    return (animal.nome || "").toLocaleLowerCase("pt-BR").indexOf(termo) >= 0 ||
      String(animal.numero == null ? "" : animal.numero).indexOf(termo) >= 0;
  });
  lista.sort(function (a, b) {
    var va = ui.ordem === "numero" ? (a.numero || 0) : ui.ordem === "grupo" ? a.grupo : a.nome;
    var vb = ui.ordem === "numero" ? (b.numero || 0) : ui.ordem === "grupo" ? b.grupo : b.nome;
    if (va < vb) return -1;
    if (va > vb) return 1;
    return 0;
  });
  return lista;
}

function htmlRebanho(rota) {
  if (rota && rota.novo) return htmlFormAnimal(null);
  if (rota && rota.lancar) return htmlLancamento();
  var lista = animaisVisiveis();
  var tamanho = 12;
  var paginas = Math.max(1, Math.ceil(lista.length / tamanho));
  if (ui.pagina > paginas) ui.pagina = paginas;
  var fatia = lista.slice((ui.pagina - 1) * tamanho, ui.pagina * tamanho);
  var linhas = fatia.map(function (animal) {
    var peso = ui.pesoId === animal.id
      ? '<form data-form="peso" data-id="' + esc(animal.id) + '"><label>Peso (kg)<input class="campo" name="kg" inputmode="decimal" required></label><label>Data<input class="campo" type="date" name="data" value="' + isoHoje(new Date()) + '" required></label><button class="botao" type="submit">Salvar peso</button></form>'
      : esc(animal.pesoKg == null ? "em aberto" : numeroPt(animal.pesoKg) + " kg") +
        (podeLancar() ? ' <button type="button" class="botao secundario" data-acao="editar-peso" data-id="' + esc(animal.id) + '">Peso</button>' : "");
    return "<tr><td>" + htmlMoldura(animal.foto, "foto-lista", animal.fotoPosicao) + '<a href="#animal/' + esc(animal.id) + '">' + esc(animal.nome) + "</a></td><td>" +
      esc(animal.grupo) + "</td><td>" + esc(statusDe(animal)) + '</td><td class="num">' + peso + '</td><td class="num">' +
      esc(textoPersistencia(animal)) + "</td></tr>";
  }).join("");
  return '<section data-testid="rebanho">' +
    '<div class="ferramentas">' +
    '<select class="campo" data-grupo><option value="">Todos</option>' +
    ["vacas", "novilhas", "bezerros", "bois"].map(function (grupo) {
      return '<option value="' + grupo + '"' + (ui.grupo === grupo ? " selected" : "") + ">" + grupo + "</option>";
    }).join("") + "</select>" +
    '<select class="campo" data-ordem><option value="nome">Nome</option><option value="numero"' + (ui.ordem === "numero" ? " selected" : "") + '>Número</option><option value="grupo"' + (ui.ordem === "grupo" ? " selected" : "") + ">Grupo</option></select>" +
    "</div>" +
    '<div class="tabela-wrap"><table><thead><tr><th>Animal</th><th>Grupo</th><th>Situação</th><th class="num">Peso</th><th class="num">Persistência (última/pico)</th></tr></thead><tbody>' +
    (linhas || '<tr><td colspan="5">em aberto</td></tr>') +
    "</tbody></table></div>" +
    '<div class="paginas"><button type="button" class="botao secundario" data-acao="pagina" data-delta="-1">Anterior</button><span>' +
    ui.pagina + " / " + paginas + '</span><button type="button" class="botao secundario" data-acao="pagina" data-delta="1">Próxima</button></div>' +
    "</section>";
}

function htmlLancamento() {
  return window.CadernoLancamento.htmlLancamento({
    editor: podeLancar(),
    animais: animais(),
    ui: ui.lancamento || { data: isoHoje(new Date()) },
    pendente: F.contar(localStorage) ? F.contar(localStorage) + " lançamento(s) neste aparelho" : "",
  });
}

function htmlFormAnimal(animal) {
  if (!podeLancar()) return '<p>A leitura não altera o cadastro.</p>';
  return window.CadernoCadastro.htmlFormulario(animal, {
    aviso: aviso,
    confirmar: ui.confirmar === (animal && animal.id),
  }) + (animal ? htmlFotoForm(animal) : "");
}

function htmlFotoForm(animal) {
  return htmlFormularioFoto("foto", animal.id, animal.foto, animal.fotoPosicao);
}

function htmlFormularioFoto(nome, id, caminho, posicao) {
  var e = Foto.lerEnquadramento(posicao);
  return '<form data-form="' + nome + '" data-id="' + esc(id) + '">' +
    '<p class="nota">Se você só mudar o enquadramento, o arquivo já salvo continua o mesmo.</p>' +
    htmlMoldura(caminho, "foto-lista", posicao, true) +
    '<label>Foto nova <input class="campo" type="file" name="arquivo" accept="image/*" data-previa-arquivo></label>' +
    '<label>Horizontal <input class="campo" type="range" name="x" min="0" max="100" value="' + e.x + '"></label>' +
    '<label>Vertical <input class="campo" type="range" name="y" min="0" max="100" value="' + e.y + '"></label>' +
    '<label>Zoom <input class="campo" type="range" name="z" min="1" max="2" step="0.1" value="' + e.z + '"></label>' +
    '<button class="botao" type="submit">Enviar foto</button></form>';
}

function htmlAnimal(rota) {
  var animal = acharAnimal(rota.id);
  if (!animal) return "<p>Animal não encontrado.</p>";
  var abas = ["resumo", "cadastro", "reproducao", "producao", "pesagens", "genealogia", "historico", "observacoes"];
  var nomes = {
    resumo: "Resumo", cadastro: "Cadastro", reproducao: "Reprodução", producao: "Produção",
    pesagens: "Pesagens", genealogia: "Genealogia", historico: "Histórico", observacoes: "Observações",
  };
  var nav = abas.map(function (aba) {
    return '<a href="#animal/' + esc(animal.id) + "/" + aba + '"' + (rota.aba === aba ? ' class="ativo"' : "") + ">" + nomes[aba] + "</a>";
  }).join("");
  return '<article data-testid="detalhe">' +
    '<header class="ficha-topo">' +
    htmlFotoAnimal(animal) +
    "<div><h2>" + esc(animal.nome) + "</h2><p>" + esc(statusDe(animal)) + "</p></div>" +
    '<div class="acoes"><a class="botao secundario" href="#rebanho">Rebanho</a>' +
    '<button type="button" class="botao" data-acao="pdf" data-id="' + esc(animal.id) + '">Baixar PDF</button>' +
    (podeLancar() ? '<a class="botao secundario" href="#animal/' + esc(animal.id) + '/cadastro">Editar</a>' : "") +
    "</div></header>" +
    '<nav class="abas">' + nav + "</nav>" + mioloAnimal(animal, rota.aba) + "</article>";
}

function htmlMoldura(caminho, classe, posicao, previa) {
  var estilo = Foto.estiloEnquadramento(posicao);
  var espera = '<span class="foto-espera"' + (caminho ? " hidden" : "") + ">Sem foto</span>";
  var img = '<span class="foto-quadro"><img alt="" hidden ' +
    (previa ? "data-previa " : "") +
    (caminho ? 'data-foto-caminho="' + esc(caminho) + '" ' : "") +
    'data-foto-estilo="' + esc(estilo) + '"></span>';
  if (!caminho && !previa) return '<span class="moldura ' + classe + '">' + espera + "</span>";
  if (!caminho) return '<span class="moldura ' + classe + '">' + img + espera + "</span>";
  return '<button type="button" class="moldura ' + classe + '" data-acao="ampliar" data-foto-caminho="' + esc(caminho) + '" data-foto-posicao="' + esc(posicao || "") + '" aria-label="Ampliar foto">' +
    img + espera + "</button>";
}

function htmlFotoAnimal(animal) {
  return htmlMoldura(animal.foto, "foto-ficha", animal.fotoPosicao);
}

function htmlAmpliada() {
  if (!ui.ampliar) return "";
  return '<div class="foto-ampliada" data-acao="fechar-foto" role="dialog" aria-modal="true" aria-label="Foto ampliada">' +
    '<div class="foto-ampliada-caixa" data-acao="segurar">' +
    '<button type="button" class="botao secundario" data-acao="fechar-foto">Fechar</button>' +
    htmlMoldura(ui.ampliar.caminho, "foto-luz", ui.ampliar.posicao) +
    "</div></div>";
}

function mioloAnimal(animal, aba) {
  if (aba === "cadastro") return htmlFormAnimal(animal) + (ui.confirmar === animal.id ? htmlConfirma(animal) : "");
  if (aba === "reproducao") return htmlBlocoRepro(animal) + (podeLancar() ? htmlFormRepro(animal.id) : "");
  if (aba === "producao") return htmlBlocoLeite(animal);
  if (aba === "pesagens") return htmlPesagens(animal);
  if (aba === "genealogia") return htmlArvore(animal);
  if (aba === "historico") return htmlHistorico(animal) + htmlAuditoriaAnimal(animal.id);
  if (aba === "observacoes") return "<p>" + esc(animal.observacoes || "em aberto") + "</p>" + (podeLancar() ? htmlFormObs(animal.id) : "");
  var dl = C.diasEmLactacao(animal, new Date());
  function celula(rotulo, valor) {
    return "<div><span>" + esc(rotulo) + "</span><strong>" + esc(valor || "em aberto") + "</strong></div>";
  }
  return '<div class="ficha-grade">' +
    celula("Categoria", animal.categoria) +
    celula("Situação", statusDe(animal)) +
    celula("Persistência (última/pico)", textoPersistencia(animal)) +
    celula("Dias em lactação", dl && dl.tipo === "lactacao" ? String(dl.dias) : "") +
    "</div>" +
    '<p class="nota">' + esc(NOTA_INDICADORES) + "</p>";
}

function htmlConfirma(animal) {
  return '<div class="dialogo vidro"><p>Excluir ' + esc(animal.nome) + '?</p>' +
    '<button type="button" class="botao alerta" data-acao="excluir" data-id="' + esc(animal.id) + '">Excluir</button> ' +
    '<button type="button" class="botao secundario" data-acao="cancelar-excluir">Cancelar</button></div>';
}

function htmlBlocoRepro(animal) {
  var datas = C.datasReprodutivas(animal, new Date());
  var ind = C.indicadoresRepro(animal, new Date());
  var iep = "em aberto";
  if (ind && ind.iep && ind.iep.tipo === "sem-prenhez") iep = "— (sem prenhez)";
  else if (ind && ind.iep && ind.iep.dias != null) iep = ind.iep.dias + " dias";
  if (!datas) {
    return "<p>Previsão de parto: em aberto.</p><p>Secagem: em aberto.</p><p>Conferência IA+21: em aberto.</p><p>IEP: " + esc(iep) + "</p>";
  }
  return "<dl><dt>IA</dt><dd>" + esc(C.formatarData(animal.dataIA) || "em aberto") + "</dd>" +
    "<dt>Conferência IA+21</dt><dd>" + esc(C.formatarData(C.paraISO(datas.retorno))) + "</dd>" +
    "<dt>Previsão de parto</dt><dd>" + esc(C.formatarData(C.paraISO(datas.parto))) + "</dd>" +
    "<dt>Secagem</dt><dd>" + esc(C.formatarData(C.paraISO(datas.secagem))) + "</dd>" +
    "<dt>IEP</dt><dd>" + esc(iep) + "</dd></dl>" + htmlHistorico(animal);
}

function htmlFormRepro(animalId) {
  return '<form data-form="repro" data-id="' + esc(animalId || "") + '">' +
    (animalId ? "" : '<label>Animal <select class="campo" name="animal" required>' + opcoesAnimais() + "</select></label>") +
    '<label>Tipo <select class="campo" name="tipo"><option value="ia">IA</option><option value="cio">Cio</option><option value="servico">Serviço</option><option value="diagnostico">Diagnóstico</option><option value="parto">Parto</option></select></label>' +
    '<label>Data <input class="campo" type="date" name="data" required value="' + isoHoje(new Date()) + '"></label>' +
    '<label>Touro ou texto <input class="campo" name="touro"></label>' +
    '<label>Anotação <input class="campo" name="anotacao"></label>' +
    '<button class="botao" type="submit">Salvar reprodução</button></form>';
}

function htmlBlocoLeite(animal) {
  var detalhe = C.detalheLeite(animal, new Date());
  var acum = C.producaoAcumulada(animal, new Date());
  var formula = "";
  if (detalhe) {
    var lista = detalhe.pesagens.map(function (item) { return numeroPt(item.kgDia); }).join(" + ");
    formula = '<p class="nota" data-testid="formula-leite">Média = soma das pesagens ÷ nº de pesagens = (' +
      esc(lista) + ") ÷ " + detalhe.n + " = " + esc(numeroPt(detalhe.media)) + " kg/dia</p>";
  }
  var leitura = leituraPersistencia(animal);
  return "<dl><dt>Última pesagem com data</dt><dd>" + esc(leitura.tipo === "aberto" && !pesagensReais(animal).length ? "em aberto" : ultimaReal(animal)) + "</dd>" +
    "<dt>Pico com data</dt><dd>" + esc(picoReal(animal)) + "</dd>" +
    "<dt>Persistência (última/pico)</dt><dd>" + esc(leitura.texto) + "</dd></dl>" +
    (leitura.nota ? '<p class="nota">' + esc(leitura.nota) + "</p>" : "") +
    "<dl><dt>Média</dt><dd>" + (detalhe ? esc(numeroPt(detalhe.media) + " kg/dia") : "em aberto") + "</dd>" +
    "<dt>Produção acumulada estimada</dt><dd>" + (acum ? esc(numeroPt(acum.kg) + " kg, estimada") : "em aberto") + "</dd></dl>" +
    formula + '<p class="nota">Pesagem com data entra na persistência. Valor sem data permanece no histórico e não vira pico. A acumulada é estimada: média × dias em lactação.</p>' +
    linhaCurva(animal) + htmlPesagens(animal);
}

function ultimaReal(animal) {
  var item = P.persistenciaUltimaPico(animal.leite && animal.leite.pesagens);
  if (item.tipo !== "percentual") return "em aberto";
  return numeroPt(item.ultima) + " kg em " + C.formatarData(item.dataUltima);
}

function picoReal(animal) {
  var item = P.persistenciaUltimaPico(animal.leite && animal.leite.pesagens);
  if (item.tipo !== "percentual") return "em aberto";
  return numeroPt(item.pico) + " kg";
}

function htmlPesagens(animal) {
  var lista = (animal.leite && animal.leite.pesagens) || [];
  var pesos = eventos().filter(function (evento) {
    return evento.animal_id === animal.id && (evento.tipo === "pesagem_peso" || evento.tipo === "pesagem_leite");
  });
  var linhas = lista.map(function (item) {
    var real = item.data ? "Pesagem" : "Sem data";
    return "<tr><td>" + esc(item.data ? C.formatarData(item.data) : "mês " + (item.mes || "")) + '</td><td class="num">' +
      esc(numeroPt(item.kgDia)) + "</td><td>" + real + "</td></tr>";
  }).join("");
  var form = podeLancar()
    ? '<form data-form="leite" data-id="' + esc(animal.id) + '"><label>Data <input class="campo" type="date" name="data" required value="' + isoHoje(new Date()) + '"></label><label>Kg <input class="campo" name="kg" inputmode="decimal" required></label><button class="botao" type="submit">Lançar leite</button></form>'
    : "";
  return form + '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th class="num">Kg/dia</th><th>Origem</th></tr></thead><tbody>' +
    (linhas || '<tr><td colspan="3">em aberto</td></tr>') + "</tbody></table></div>" +
    (pesos.length ? "<p class=\"nota\">" + pesos.length + " lançamentos de peso ou leite no banco.</p>" : "");
}

function pessoa(valor) {
  if (!valor) return "não informado";
  if (typeof valor === "string") return valor.trim() || "não informado";
  var nome = valor.nome || valor.registro || "";
  return String(nome).trim() || "não informado";
}

function htmlArvore(animal) {
  var g = animal.genealogia || {};
  var touros = (caderno && caderno.touros) || {};
  var touro = g.touro && touros[g.touro] ? touros[g.touro] : null;
  var bisavos = touro && touro.bisavos ? touro.bisavos : {};
  function fotoDe(valor) {
    if (!valor || typeof valor !== "object" || !valor.foto) return "";
    return htmlMoldura(valor.foto, "foto-lista", valor.fotoPosicao || "");
  }
  function no(titulo, texto, extra, foto) {
    return '<div class="no">' + fotoDe(foto) + '<strong>' + esc(titulo) + "</strong><span>" + esc(texto || "não informado") + "</span>" +
      (extra ? "<small>" + esc(extra) + "</small>" : "") + "</div>";
  }
  var pai = touro ? [touro.nome, touro.raca, touro.registro, touro.central].filter(Boolean).join(" · ") : "não informado";
  var mae = pessoa(g.mae);
  return '<div class="arvore"><div class="nivel">' + no("Animal", animal.nome, animal.raca || "raça não informada") + "</div>" +
    '<div class="nivel">' + no("Pai", pai, touro && touro.central, touro) + no("Mãe", mae, "", g.mae) + "</div>" +
    '<div class="nivel">' +
    no("Avô paterno", pessoa(touro && touro.pai), "", touro && touro.pai) +
    no("Avó paterna", pessoa(touro && touro.mae), "", touro && touro.mae) +
    no("Avô materno", pessoa(g.avoMaterno), "", { foto: g.avoMaternoFoto }) +
    no("Avó materna", pessoa(g.avoMaterna), "", { foto: g.avoMaternaFoto }) +
    "</div><div class=\"nivel\">" +
    [
      ["paternoPai", "Bisavô paterno"],
      ["paternoMae", "Bisavó paterna"],
      ["paternaPai", "Bisavô da avó paterna"],
      ["paternaMae", "Bisavó da avó paterna"],
      ["maternoPai", "Bisavô materno"],
      ["maternoMae", "Bisavó materna"],
      ["maternaPai", "Bisavô da avó materna"],
      ["maternaMae", "Bisavó da avó materna"],
    ].map(function (par) {
      return no(par[1], pessoa(bisavos[par[0]]), "", bisavos[par[0]]);
    }).join("") +
    "</div></div>";
}

function htmlHistorico(animal) {
  var itens = (animal.historico || []).map(function (item) {
    return "<li>" + esc(item.rotulo || item.tipo) + " · " + esc(item.data ? C.formatarData(item.data) : "em aberto") +
      (item.touro ? " · " + esc(item.touro) : "") + "</li>";
  }).join("");
  return itens ? "<ul>" + itens + "</ul>" : '<p class="em-aberto">em aberto</p>';
}

function htmlFormObs(animalId) {
  return '<form data-form="obs" data-id="' + esc(animalId) + '"><label>Observação <textarea class="campo" name="texto" required></textarea></label><button class="botao" type="submit">Salvar observação</button></form>';
}

function htmlAuditoriaAnimal(animalId) {
  return '<p class="nota" data-auditoria="' + esc(animalId) + '">Histórico de mudanças: carregando…</p>';
}

function htmlReproducao() {
  var linhas = animais().map(function (animal) {
    var datas = C.datasReprodutivas(animal, new Date());
    return "<tr><td><a href=\"#animal/" + esc(animal.id) + "/reproducao\">" + esc(animal.nome) + "</a></td><td>" +
      esc(statusDe(animal)) + "</td><td>" + esc(datas ? C.formatarData(C.paraISO(datas.parto)) : "em aberto") + "</td><td>" +
      esc(datas ? C.formatarData(C.paraISO(datas.secagem)) : "em aberto") + "</td><td>" +
      esc(datas ? C.formatarData(C.paraISO(datas.retorno)) : "em aberto") + "</td></tr>";
  }).join("");
  return "<section><h2>Reprodução</h2>" + (podeLancar() ? htmlFormRepro("") : "") +
    '<div class="tabela-wrap"><table><thead><tr><th>Animal</th><th>Situação</th><th>Parto previsto</th><th>Secagem</th><th>IA+21</th></tr></thead><tbody>' +
    linhas + "</tbody></table></div><p class=\"nota\">" + esc(NOTA_INDICADORES) + "</p></section>";
}

function htmlLeite() {
  var linhas = animais().map(function (animal) {
    var detalhe = C.detalheLeite(animal, new Date());
    var acum = C.producaoAcumulada(animal, new Date());
    var marcado = ui.comparar[animal.id] ? " checked" : "";
    return "<tr><td><input type=\"checkbox\" data-comparar=\"" + esc(animal.id) + "\"" + marcado + "></td><td><a href=\"#animal/" +
      esc(animal.id) + "/producao\">" + esc(animal.nome) + '</a></td><td class="num">' + esc(ultimaReal(animal)) + '</td><td class="num">' +
      esc(picoReal(animal)) + '</td><td class="num">' + esc(textoPersistencia(animal)) + '</td><td class="num">' +
      (detalhe ? esc(numeroPt(detalhe.media)) : "em aberto") + '</td><td class="num">' +
      (acum ? esc(numeroPt(acum.kg) + " estimada") : "em aberto") + "</td></tr>";
  }).join("");
  var escolhidos = animais().filter(function (animal) { return ui.comparar[animal.id]; });
  var comparacao = escolhidos.length
    ? escolhidos.map(function (animal) {
      return "<h3>" + esc(animal.nome) + " · " + esc(textoPersistencia(animal)) + "</h3>" + (linhaCurva(animal) || '<p class="em-aberto">em aberto</p>');
    }).join("")
    : '<p class="nota">Marque animais para comparar as curvas com data.</p>';
  return '<section><h2>Produção leiteira</h2><div class="tabela-wrap"><table><thead><tr><th></th><th>Animal</th><th class="num">Última com data</th><th class="num">Pico com data</th><th class="num">Persistência (última/pico)</th><th class="num">Média</th><th class="num">Acumulada</th></tr></thead><tbody>' +
    linhas + "</tbody></table></div>" + comparacao + "</section>";
}

function htmlGenealogia() {
  var id = ui.animalRel || (animais()[0] && animais()[0].id) || "";
  var animal = acharAnimal(id);
  return "<section><h2>Genealogia</h2><label>Animal <select class=\"campo\" data-arvore>" + opcoesAnimais(id) + "</select></label>" +
    (animal ? htmlArvore(animal) : '<p class="em-aberto">em aberto</p>') + "</section>";
}

function usoTouro(touro) {
  var n = 0;
  eventos().forEach(function (evento) {
    if (evento.tipo !== "ia" || !evento.touro) return;
    if (evento.touro === touro.id || evento.touro === touro.nome) n += 1;
  });
  animais().forEach(function (animal) {
    if (animal.genealogia && animal.genealogia.touro === touro.id) n += 0;
  });
  return n ? n + " inseminações lançadas" : "nenhuma IA lançada";
}

function htmlTouros(rota) {
  var mapa = (caderno && caderno.touros) || {};
  var linhas = Object.keys(mapa).map(function (id) {
    var touro = mapa[id];
    var fotoTouro = htmlMoldura(touro.foto, "foto-lista", touro.fotoPosicao);
    return "<tr><td>" + fotoTouro + '<a href="#touro/' + esc(id) + '">' + esc(touro.nome) + "</a></td><td>" +
      esc(touro.raca || "não informado") + "</td><td>" + esc(touro.registro || "não informado") + "</td><td>" +
      esc(touro.central || "não informado") + "</td><td>" + esc(usoTouro(Object.assign({ id: id }, touro))) + "</td></tr>";
  }).join("");
  var atual = rota && rota.id ? mapa[rota.id] : null;
  var form = "";
  if (podeLancar()) {
    form = '<form data-form="touro"><label>Nome <input class="campo" name="nome" required value="' + esc(atual ? atual.nome : "") + '"></label>' +
      '<input type="hidden" name="id" value="' + esc(rota && rota.id ? rota.id : "") + '">' +
      '<label>Raça <input class="campo" name="raca" value="' + esc(atual ? atual.raca : "") + '"></label>' +
      '<label>Identificação <input class="campo" name="registro" value="' + esc(atual ? atual.registro : "") + '"></label>' +
      '<label>Central <input class="campo" name="central" value="' + esc(atual ? atual.central : "") + '"></label>' +
      '<button class="botao" type="submit">Salvar touro</button></form>' +
      (atual ? htmlFormularioFoto("touro-foto", rota.id, atual.foto, atual.fotoPosicao) : "");
  }
  return "<section><h2>Touros</h2>" + form +
    '<div class="tabela-wrap"><table><thead><tr><th>Nome</th><th>Raça</th><th>Identificação</th><th>Central</th><th>Uso</th></tr></thead><tbody>' +
    (linhas || '<tr><td colspan="5">em aberto</td></tr>') + "</tbody></table></div></section>";
}

function htmlCalendario() {
  if (!ui.cursor) ui.cursor = isoHoje(new Date());
  var base = new Date(ui.cursor + "T12:00:00");
  var titulo = base.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  var corpo = "";
  if (ui.calModo === "dia") corpo = htmlDia(ui.cursor);
  else if (ui.calModo === "semana") corpo = htmlSemana(base);
  else corpo = htmlMes(base);
  return '<section><div class="ferramentas"><button type="button" class="botao secundario" data-acao="cal" data-delta="-1">Anterior</button><strong>' +
    esc(titulo) + '</strong><button type="button" class="botao secundario" data-acao="cal" data-delta="1">Próximo</button>' +
    '<button type="button" class="botao secundario" data-acao="cal-modo" data-modo="mes">Mês</button>' +
    '<button type="button" class="botao secundario" data-acao="cal-modo" data-modo="semana">Semana</button>' +
    '<button type="button" class="botao secundario" data-acao="cal-modo" data-modo="dia">Dia</button></div>' + corpo + "</section>";
}

function itemCalendario(classe, texto) {
  return { classe: classe, texto: texto };
}

function itensDoDia(iso) {
  var lista = [];
  eventos().forEach(function (evento) {
    if (evento.data !== iso) return;
    var classe = "evento-nota";
    var nome = "observação";
    if (evento.tipo === "parto") { classe = "evento-parto"; nome = "parto"; }
    else if (evento.tipo === "cio") { classe = "evento-cio"; nome = "cio"; }
    else if (evento.tipo === "ia" && evento.subtipo === "servico") { classe = "evento-servico"; nome = "serviço"; }
    else if (evento.tipo === "ia") { classe = "evento-ia"; nome = "IA"; }
    else if (evento.tipo === "observacao" && evento.rotulo && evento.rotulo.indexOf("Diagnóstico") === 0) { classe = "evento-diagnostico"; nome = "diagnóstico"; }
    else if (evento.tipo === "pesagem_leite" || evento.tipo === "pesagem_peso") { classe = "evento-pesagem"; nome = "pesagem"; }
    lista.push(itemCalendario(classe, nome + " · " + nomeAnimal(evento.animal_id)));
  });
  animais().forEach(function (animal) {
    var datas = C.datasReprodutivas(animal, new Date());
    if (!datas) return;
    if (C.paraISO(datas.parto) === iso) lista.push(itemCalendario("evento-parto", "parto previsto · " + animal.nome));
    if (C.paraISO(datas.secagem) === iso) lista.push(itemCalendario("evento-secagem", "secagem · " + animal.nome));
    if (C.paraISO(datas.retorno) === iso) lista.push(itemCalendario("evento-conferencia", "conferência IA+21 · " + animal.nome));
  });
  return lista;
}

function htmlEvento(item) {
  return '<div class="evento ' + item.classe + '">' + esc(item.texto) + "</div>";
}

function htmlDia(iso) {
  var itens = itensDoDia(iso);
  return "<h2>" + esc(C.formatarData(iso)) + "</h2>" + (itens.length ? itens.map(htmlEvento).join("") : '<p class="em-aberto">em aberto</p>');
}

function htmlSemana(base) {
  var inicio = new Date(base);
  inicio.setDate(base.getDate() - base.getDay());
  var dias = [];
  for (var i = 0; i < 7; i += 1) {
    var data = new Date(inicio);
    data.setDate(inicio.getDate() + i);
    dias.push(isoHoje(data));
  }
  return dias.map(htmlDia).join("");
}

function htmlMes(base) {
  var ano = base.getFullYear();
  var mes = base.getMonth();
  var primeiro = new Date(ano, mes, 1);
  var grade = [];
  var lista = [];
  var cursor = new Date(primeiro);
  cursor.setDate(1 - primeiro.getDay());
  for (var i = 0; i < 42; i += 1) {
    var iso = isoHoje(cursor);
    var itens = itensDoDia(iso);
    var noMes = cursor.getMonth() === mes;
    grade.push('<div class="dia' + (noMes ? "" : " fora") + (iso === isoHoje(new Date()) ? " hoje" : "") + '">' +
      '<button type="button" data-acao="cal-dia" data-dia="' + iso + '" aria-label="' + esc(C.formatarData(iso)) + '"></button>' +
      '<span class="dia-num">' + cursor.getDate() + "</span>" +
      itens.slice(0, 3).map(htmlEvento).join("") +
      "</div>");
    if (noMes) {
      lista.push('<article class="dia"><button type="button" data-acao="cal-dia" data-dia="' + iso + '">' + esc(C.formatarData(iso)) + "</button>" +
        (itens.length ? itens.map(htmlEvento).join("") : '<p class="em-aberto">em aberto</p>') + "</article>");
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return '<div class="calendario">' + grade.join("") + '</div><div class="calendario-lista">' +
    (lista.length ? lista.join("") : '<p class="em-aberto">em aberto</p>') + "</div>";
}

function linhasRelatorio() {
  var tipo = ui.relatorio;
  var lista = animais().filter(function (animal) {
    if (ui.animalRel && animal.id !== ui.animalRel && tipo === "historico") return false;
    if (ui.grupo && animal.grupo !== ui.grupo && tipo === "rebanho") return false;
    return true;
  });
  if (tipo === "rebanho") {
    return { titulo: "Rebanho", colunas: ["Nome", "Grupo", "Categoria", "Raça"], linhas: lista.map(function (animal) {
      return [animal.nome, animal.grupo, animal.categoria || "em aberto", animal.raca || "em aberto"];
    }) };
  }
  if (tipo === "reproducao") {
    return { titulo: "Reprodução", colunas: ["Nome", "Situação", "Parto", "Secagem", "IA+21"], linhas: lista.map(function (animal) {
      var datas = C.datasReprodutivas(animal, new Date());
      return [animal.nome, statusDe(animal), datas ? C.formatarData(C.paraISO(datas.parto)) : "em aberto", datas ? C.formatarData(C.paraISO(datas.secagem)) : "em aberto", datas ? C.formatarData(C.paraISO(datas.retorno)) : "em aberto"];
    }) };
  }
  if (tipo === "producao") {
    return { titulo: "Produção", colunas: ["Nome", "Última", "Pico", "Persistência (última/pico)", "Acumulada"], linhas: lista.map(function (animal) {
      var acum = C.producaoAcumulada(animal, new Date());
      return [animal.nome, ultimaReal(animal), picoReal(animal), textoPersistencia(animal), acum ? numeroPt(acum.kg) + " estimada" : "em aberto"];
    }) };
  }
  if (tipo === "genealogia") {
    return { titulo: "Genealogia", colunas: ["Nome", "Pai", "Mãe"], linhas: lista.map(function (animal) {
      var g = animal.genealogia || {};
      var touro = g.touro && caderno.touros[g.touro];
      return [animal.nome, touro ? touro.nome : "não informado", pessoa(g.mae)];
    }) };
  }
  if (tipo === "pesagens") {
    var linhas = [];
    lista.forEach(function (animal) {
      ((animal.leite && animal.leite.pesagens) || []).forEach(function (item) {
        if (item.data && !noPeriodo(item.data)) return;
        linhas.push([animal.nome, item.data ? C.formatarData(item.data) : "sem data", numeroPt(item.kgDia), item.data ? "pesagem" : "sem data"]);
      });
    });
    return { titulo: "Pesagens", colunas: ["Animal", "Data", "Kg", "Origem"], linhas: linhas };
  }
  var historico = [];
  lista.forEach(function (animal) {
    (animal.historico || []).forEach(function (item) {
      historico.push([animal.nome, item.tipo, item.data ? C.formatarData(item.data) : "em aberto", item.touro || ""]);
    });
  });
  return { titulo: "Histórico", colunas: ["Animal", "Tipo", "Data", "Touro"], linhas: historico };
}

function htmlRelatorios() {
  var tipos = ["rebanho", "reproducao", "producao", "genealogia", "pesagens", "historico"];
  var nomes = { rebanho: "Rebanho", reproducao: "Reprodução", producao: "Produção", genealogia: "Genealogia", pesagens: "Pesagens", historico: "Histórico individual" };
  return '<section><h2>Relatórios</h2><div class="ferramentas">' +
    '<select class="campo" data-relatorio>' + tipos.map(function (tipo) {
      return '<option value="' + tipo + '"' + (ui.relatorio === tipo ? " selected" : "") + ">" + nomes[tipo] + "</option>";
    }).join("") + "</select>" +
    '<select class="campo" data-animal-rel><option value="">Todos</option>' + opcoesAnimais(ui.animalRel) + "</select>" +
    '<button type="button" class="botao" data-acao="csv">Exportar CSV</button>' +
    '<button type="button" class="botao secundario" data-acao="pdf-relatorio">Exportar PDF</button></div>' +
    '<p class="nota">O PDF de um animal continua em Baixar PDF, na ficha.</p></section>';
}

function htmlAdmin() {
  var fazenda = (caderno && caderno.fazenda) || {};
  var dono = donos().join(", ") || "em aberto";
  var form = podeMarca()
    ? '<form data-form="fazenda"><label>Nome <input class="campo" name="nome" value="' + esc(fazenda.nome || "") + '"></label>' +
      '<label>Local <input class="campo" name="local" value="' + esc(fazenda.local || "") + '"></label>' +
      '<label>Proprietário <input class="campo" name="responsavel" value="' + esc(dono === "em aberto" ? "" : dono) + '"></label>' +
      '<label>Contato <input class="campo" name="contato" value="' + esc(fazenda.contato || "") + '"></label>' +
      '<button class="botao" type="submit">Salvar propriedade</button></form>'
    : "<dl><dt><p>Proprietário</p></dt><dd>" + esc(dono) + "</dd><dt>Local</dt><dd>" + esc(fazenda.local || "em aberto") + "</dd></dl>";
  var papeis = podeDonoPapel();
  var membrosHtml = membros.map(function (membro) {
    var tirar = podeMarca() && (papel === "owner" || membro.role === "editor" || membro.role === "viewer")
      ? '<button type="button" class="botao secundario" data-acao="remover-membro" data-id="' + esc(membro.id) + '">Remover</button>'
      : "";
    return "<tr><td>" + esc(membro.user_id) + "</td><td>" + esc(nomePapel(membro.role)) + "</td><td>" + tirar + "</td></tr>";
  }).join("");
  var incluir = podeMarca()
    ? '<form data-form="membro"><label>user_id <input class="campo" name="user_id" required></label><label>Papel <select class="campo" name="role">' +
      papeis.map(function (item) { return '<option value="' + item + '">' + nomePapel(item) + "</option>"; }).join("") +
      '</select></label><button class="botao" type="submit">Incluir membro</button></form>'
    : "";
  var audit = auditoria.map(function (linha) {
    var acao = linha.acao === "insert" ? "inclusão" : linha.acao === "delete" ? "exclusão" : "alteração";
    return "<tr><td>" + esc(linha.quando ? new Date(linha.quando).toLocaleString("pt-BR") : "") + "</td><td>" +
      esc(acao) + "</td><td>" + esc(linha.tabela) + "</td><td>" + esc(linha.registro_id) + "</td><td>conta do editor</td></tr>";
  }).join("");
  return '<section><h2>Administração</h2>' + form +
    '<p class="nota">A pessoa já precisa ter entrado uma vez. O formulário pede o user_id, não um nome.</p>' +
    incluir + '<div class="tabela-wrap"><table><thead><tr><th>user_id</th><th>Papel</th><th></th></tr></thead><tbody>' +
    (membrosHtml || '<tr><td colspan="3">em aberto</td></tr>') + "</tbody></table></div>" +
    "<h3>Histórico</h3><p class=\"nota\">O histórico não mostra quem lançou.</p>" +
    '<div class="tabela-wrap"><table><thead><tr><th>Quando</th><th>Ação</th><th>Tabela</th><th>Registro</th><th>Conta</th></tr></thead><tbody>' +
    (audit || '<tr><td colspan="5">em aberto</td></tr>') + "</tbody></table></div></section>";
}

function podeDonoPapel() {
  if (papel === "owner") return ["viewer", "editor", "admin", "owner"];
  return ["viewer", "editor"];
}

function htmlConfig() {
  var fuso = organizacao && organizacao.settings && organizacao.settings.fuso ? organizacao.settings.fuso : "America/Sao_Paulo";
  var form = podeMarca()
    ? '<form data-form="preferencia"><label>Fuso <input class="campo" name="fuso" value="' + esc(fuso) + '"></label><button class="botao" type="submit">Salvar preferência</button></form>'
    : "<p>Fuso: " + esc(fuso) + "</p>";
  return "<section><h2>Configurações</h2>" + form +
    '<p class="nota">A tela de entrada usa o nome, a frase, o proprietário e a foto publicados com o site. Aqui fica a preferência da propriedade.</p></section>';
}

function opcoesAnimais(atual) {
  return animais().map(function (animal) {
    return '<option value="' + esc(animal.id) + '"' + (animal.id === atual ? " selected" : "") + ">" + esc(animal.nome) + "</option>";
  }).join("");
}

function pagina(rota) {
  if (rota.nome === "painel") return htmlPainel();
  if (rota.nome === "rebanho") return htmlRebanho(rota);
  if (rota.nome === "animal") return htmlAnimal(rota);
  if (rota.nome === "reproducao") return htmlReproducao();
  if (rota.nome === "leite") return htmlLeite();
  if (rota.nome === "genealogia") return htmlGenealogia();
  if (rota.nome === "touros") return htmlTouros(rota);
  if (rota.nome === "calendario") return htmlCalendario();
  if (rota.nome === "relatorios") return htmlRelatorios();
  if (rota.nome === "admin") return htmlAdmin();
  if (rota.nome === "configuracoes") return htmlConfig();
  return htmlPainel();
}

function render() {
  var raiz = document.getElementById("app");
  if (!sessao) {
    raiz.innerHTML = htmlLogin();
    return;
  }
  if (erro) {
    raiz.innerHTML = '<main class="miolo"><p class="aviso-pagina">' + esc(erro) + '</p><button type="button" class="botao" data-sair>Sair</button></main>';
    return;
  }
  if (!caderno) {
    raiz.innerHTML = '<main class="miolo"><p>Carregando o caderno…</p></main>';
    return;
  }
  var rota = lerRota();
  var chaveRota = [rota.nome, rota.id || "", rota.aba || "", rota.novo ? "novo" : "", rota.lancar ? "lancar" : ""].join("/");
  var troca = ui.rotaVista && ui.rotaVista !== chaveRota;
  ui.rotaVista = chaveRota;
  raiz.innerHTML = '<div class="casca' + (menuAberto ? " menu-aberto" : "") + '">' +
    '<button type="button" class="vela" data-acao="menu" aria-label="Fechar menu"></button>' + htmlMenu(rota) + htmlTopo(rota) +
    '<main class="miolo' + (troca ? " troca" : "") + '">' + (aviso ? '<p class="aviso-pagina" role="status">' + esc(aviso) + "</p>" : "") + pagina(rota) + "</main></div>" + htmlAmpliada();
  resolverFotos();
  preencherAuditoria();
}

function falhaFoto(img) {
  img.removeAttribute("src");
  img.hidden = true;
  var espera = img.closest(".moldura") && img.closest(".moldura").querySelector(".foto-espera");
  if (espera) {
    espera.hidden = false;
    espera.textContent = "Sem foto";
  }
}

function resolverFotos() {
  document.querySelectorAll("img[data-foto-caminho]").forEach(function (img) {
    var estilo = img.getAttribute("data-foto-estilo");
    if (estilo) img.setAttribute("style", estilo);
    Api.urlFoto(supabase, img.getAttribute("data-foto-caminho"), orgId).then(function (url) {
      if (!url) { falhaFoto(img); return; }
      img.onload = function () {
        img.hidden = false;
        var espera = img.closest(".moldura") && img.closest(".moldura").querySelector(".foto-espera");
        if (espera) espera.hidden = true;
      };
      img.onerror = function () { falhaFoto(img); };
      img.src = url;
    }).catch(function () { falhaFoto(img); });
  });
}

function preencherAuditoria() {
  var caixa = document.querySelector("[data-auditoria]");
  if (!caixa || !podeLancar()) {
    if (caixa) caixa.textContent = "";
    return;
  }
  Api.lerAuditoria(supabase, caixa.getAttribute("data-auditoria")).then(function (linhas) {
    caixa.innerHTML = (linhas || []).map(function (linha) {
      var acao = linha.acao === "insert" ? "inclusão" : linha.acao === "delete" ? "exclusão" : "alteração";
      return "<li>" + esc(linha.quando ? new Date(linha.quando).toLocaleString("pt-BR") : "") + " · " + esc(acao) + " · conta do editor</li>";
    }).join("") || "Nenhuma mudança registrada.";
  }).catch(function () {
    caixa.textContent = "Histórico indisponível.";
  });
}

function proximaOrdem(animalId) {
  var maximo = 0;
  eventos().forEach(function (evento) {
    if (evento.animal_id === animalId && evento.ordem > maximo) maximo = evento.ordem;
  });
  return maximo + 1;
}

function linhaEvento(entrada) {
  var tipo = entrada.tipoBanco;
  var linha = {
    animal_id: entrada.animalId,
    tipo: tipo,
    data: entrada.data || null,
    mes: entrada.mes || null,
    kg: entrada.kg == null ? null : entrada.kg,
    touro: entrada.touro || null,
    sexoCria: entrada.sexoCria || null,
    anotacao: entrada.anotacao || null,
    rotulo: entrada.rotulo || null,
    subtipo: entrada.subtipo || null,
    fonte: null,
    ordem: entrada.ordem || proximaOrdem(entrada.animalId),
  };
  linha.id = entrada.id || Adaptador.idEvento(linha);
  return linha;
}

function aplicarLocal(linha) {
  var animal = acharAnimal(linha.animal_id);
  if (!animal) return;
  var idx = -1;
  eventos().forEach(function (evento, indice) { if (evento.id === linha.id) idx = indice; });
  if (idx >= 0) caderno._eventos[idx] = linha;
  else caderno._eventos.push(linha);
  if (linha.tipo === "pesagem_leite") {
    if (!animal.leite) animal.leite = { dataParto: null, pesagens: [] };
    var achou = false;
    animal.leite.pesagens.forEach(function (pesagem) {
      if (pesagem.data === linha.data) {
        pesagem.kgDia = Number(linha.kg);
        achou = true;
      }
    });
    if (!achou) animal.leite.pesagens.push({ mes: linha.mes, kgDia: Number(linha.kg), data: linha.data });
  } else if (linha.tipo === "pesagem_peso") {
    if (!animal.dataPesagem || (linha.data && linha.data >= animal.dataPesagem)) {
      animal.pesoKg = Number(linha.kg);
      animal.dataPesagem = linha.data;
    }
  } else if (linha.tipo === "parto" || linha.tipo === "ia" || linha.tipo === "cio" || linha.tipo === "observacao") {
    if (!animal.historico) animal.historico = [];
    animal.historico.push({
      tipo: linha.subtipo === "servico" ? "servico" : linha.tipo === "observacao" ? "nota" : linha.tipo,
      data: linha.data,
      touro: linha.touro || "",
      rotulo: linha.rotulo || "",
      anotacao: linha.anotacao || "",
    });
    var mudanca = C.atualizacaoPorIA(animal, linha);
    if (mudanca) Object.assign(animal, mudanca);
  }
}

function gravarLinha(linha) {
  return Api.gravarEvento(supabase, linha, "").then(function () {
    if (linha.tipo === "ia") {
      var animal = acharAnimal(linha.animal_id);
      var mudanca = C.atualizacaoPorIA(animal, linha);
      if (mudanca) return Api.salvarAnimal(supabase, Object.assign({ id: animal.id }, mudanca), false);
    }
  });
}

function mesDoLeite(animalId) {
  var maximo = 0;
  eventos().forEach(function (evento) {
    if (evento.animal_id === animalId && evento.tipo === "pesagem_leite" && evento.mes > maximo) maximo = evento.mes;
  });
  return maximo + 1;
}

async function recarregar() {
  caderno = await Api.carregarCaderno(supabase, Adaptador);
  orgId = caderno.organization_id;
  papel = await Api.papelNa(supabase, orgId);
  if (orgId) organizacao = await Api.carregarOrganizacao(supabase, orgId);
  if (orgId && (lerRota().nome === "admin" || true)) {
    membros = await Api.listarMembros(supabase, orgId).catch(function () { return []; });
    auditoria = await Api.lerAuditoriaRecente(supabase).catch(function () { return []; });
  }
}

function baixarTexto(nome, texto, tipo) {
  var blob = new Blob([texto], { type: tipo });
  var url = URL.createObjectURL(blob);
  var ancora = document.createElement("a");
  ancora.href = url;
  ancora.download = nome;
  document.body.appendChild(ancora);
  ancora.click();
  ancora.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function csvSeguro(valor) {
  var texto = String(valor == null ? "" : valor);
  if (/[",\n]/.test(texto)) return '"' + texto.replace(/"/g, '""') + '"';
  return texto;
}

function exportarCsv() {
  var rel = linhasRelatorio();
  var linhas = [rel.colunas.map(csvSeguro).join(",")].concat(rel.linhas.map(function (linha) {
    return linha.map(csvSeguro).join(",");
  }));
  baixarTexto(rel.titulo.toLowerCase() + ".csv", linhas.join("\n"), "text/csv;charset=utf-8");
}

function carregarScript(src) {
  return new Promise(function (resolve, reject) {
    if (window.jspdf && window.jspdf.jsPDF) return resolve(window.jspdf);
    var s = document.createElement("script");
    s.src = src;
    s.onload = function () { resolve(window.jspdf); };
    s.onerror = function () { reject(new Error("pdf")); };
    document.head.appendChild(s);
  });
}

function paraBase64(buffer) {
  var bytes = new Uint8Array(buffer);
  var partes = [];
  for (var i = 0; i < bytes.length; i += 0x8000) {
    partes.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)));
  }
  return btoa(partes.join(""));
}

function gerarPdfAnimal(animal) {
  Promise.all([
    carregarScript("js/vendor/jspdf.umd.min.js"),
    fetch("fonts/outfit-400.ttf").then(function (r) { if (!r.ok) throw new Error("fonte"); return r.arrayBuffer(); }),
    fetch("fonts/outfit-500.ttf").then(function (r) { if (!r.ok) throw new Error("fonte"); return r.arrayBuffer(); }),
  ]).then(function (partes) {
    var JsPDF = partes[0].jsPDF;
    var doc = new JsPDF({ unit: "pt", format: "a4" });
    doc.addFileToVFS("Outfit-Regular.ttf", paraBase64(partes[1]));
    doc.addFont("Outfit-Regular.ttf", "Outfit", "normal");
    doc.addFileToVFS("Outfit-Medium.ttf", paraBase64(partes[2]));
    doc.addFont("Outfit-Medium.ttf", "Outfit", "bold");
    doc.setFont("Outfit", "bold");
    doc.setFontSize(16);
    doc.text((caderno.fazenda && caderno.fazenda.nome) || "Caderno", 40, 48);
    doc.setFont("Outfit", "normal");
    doc.setFontSize(11);
    var linhas = [
      ["Nome", animal.nome || "em aberto"],
      ["Proprietário", donos().join(", ") || "em aberto"],
      ["Situação", statusDe(animal)],
      ["Persistência (última/pico)", textoPersistencia(animal)],
      ["Última pesagem", ultimaReal(animal)],
      ["Pico", picoReal(animal)],
    ];
    linhas.forEach(function (par, indice) {
      doc.text(par[0] + ": " + par[1], 40, 80 + indice * 18);
    });
    doc.save("ficha-" + animal.id + ".pdf");
  }).catch(function () {
    aviso = "Não foi possível gerar o PDF.";
    render();
  });
}

function gerarPdfRelatorio() {
  var rel = linhasRelatorio();
  carregarScript("js/vendor/jspdf.umd.min.js").then(function (lib) {
    var doc = new lib.jsPDF({ unit: "pt", format: "a4" });
    doc.setFontSize(14);
    doc.text(rel.titulo, 40, 48);
    doc.setFontSize(9);
    var y = 72;
    rel.linhas.forEach(function (linha) {
      if (y > 780) {
        doc.addPage();
        y = 48;
      }
      doc.text(linha.join("  ·  ").slice(0, 140), 40, y);
      y += 14;
    });
    if (!rel.linhas.length) doc.text("em aberto", 40, y);
    doc.save(rel.titulo.toLowerCase() + ".pdf");
  }).catch(function () {
    aviso = "Não foi possível gerar o PDF.";
    render();
  });
}

async function aoEnviar(form) {
  var nome = form.getAttribute("data-form");
  var dados = new FormData(form);
  aviso = "";
  try {
    if (nome === "entrar") {
      try {
        await Api.entrarComSenha(supabase, emailDeUsuario(dados.get("usuario")), String(dados.get("senha") || ""));
      } catch (falhaEntrada) {
        aviso = "Usuário ou senha incorretos.";
        render();
      }
      return;
    }
    if (!podeLancar() && nome !== "fazenda" && nome !== "membro" && nome !== "preferencia") return;
    if (nome === "peso" || nome === "leite") {
      var entrada = {
        animalId: form.getAttribute("data-id"),
        tipo: nome === "peso" ? "peso" : "leite",
        data: String(dados.get("data") || ""),
        kg: String(dados.get("kg") || ""),
      };
      var resultado = V.validarLancamento(entrada, eventos(), F.pendentes(localStorage));
      if (!resultado.ok) throw new Error(resultado.mensagens.join(" "));
      var linha = linhaEvento({
        animalId: entrada.animalId,
        tipoBanco: resultado.tipoBanco,
        data: entrada.data,
        kg: resultado.kg,
        mes: nome === "leite" ? mesDoLeite(entrada.animalId) : 1,
        id: resultado.duplicado ? resultado.duplicado.id : "",
      });
      await gravarLinha(linha);
      aplicarLocal(linha);
      ui.pesoId = "";
      aviso = "Salvo.";
    } else if (nome === "animal" || form.hasAttribute("data-form-animal")) {
      var lido = window.CadernoCadastro.lerFormulario(form);
      if (!lido.nome) throw new Error("Informe o nome.");
      var novo = form.getAttribute("data-novo") === "1";
      await Api.salvarAnimal(supabase, lido, novo);
      aviso = "Animal salvo.";
      location.hash = "#animal/" + lido.id;
      await recarregar();
    } else if (nome === "foto" || nome === "touro-foto") {
      var idFoto = form.getAttribute("data-id");
      var arquivo = dados.get("arquivo");
      var posicao = Foto.textoEnquadramento(dados.get("x"), dados.get("y"), dados.get("z"));
      var mudanca = { id: idFoto, fotoPosicao: posicao };
      var touroAtual = (caderno && caderno.touros && caderno.touros[idFoto]) || null;
      if (nome === "touro-foto" && touroAtual) {
        mudanca.nome = touroAtual.nome;
        mudanca.raca = touroAtual.raca || "";
        mudanca.registro = touroAtual.registro || "";
        mudanca.central = touroAtual.central || "";
        mudanca.foto = touroAtual.foto || "";
      }
      if (arquivo && arquivo.size) {
        var blob = await Foto.arquivoParaWebp(arquivo, dados.get("y"));
        var caminho = nome === "touro-foto" ? Api.caminhoFotoTouro(orgId, idFoto) : Api.caminhoFoto(orgId, idFoto);
        await Api.enviarFoto(supabase, caminho, blob);
        mudanca.foto = caminho;
      } else if (nome === "foto" && !(acharAnimal(idFoto) && acharAnimal(idFoto).foto)) {
        throw new Error("Escolha a foto.");
      } else if (nome === "touro-foto" && (!touroAtual || !touroAtual.foto)) {
        throw new Error("Escolha a foto.");
      }
      if (nome === "touro-foto") await Api.salvarTouro(supabase, mudanca);
      else await Api.salvarAnimal(supabase, mudanca, false);
      aviso = arquivo && arquivo.size ? "Foto enviada." : "Enquadramento salvo.";
      await recarregar();
    } else if (nome === "repro") {
      await salvarRepro(form, dados);
    } else if (nome === "obs") {
      var idObs = form.getAttribute("data-id");
      var texto = String(dados.get("texto") || "").trim();
      var obs = linhaEvento({
        animalId: idObs,
        tipoBanco: "observacao",
        data: isoHoje(new Date()),
        rotulo: "Nota " + isoHoje(new Date()),
        anotacao: texto,
      });
      await gravarLinha(obs);
      aplicarLocal(obs);
      aviso = "Observação salva.";
    } else if (nome === "touro") {
      var idTouro = String(dados.get("id") || "").trim() || window.CadernoCadastro.idDeNome(String(dados.get("nome") || ""));
      await Api.salvarTouro(supabase, {
        id: idTouro,
        nome: String(dados.get("nome") || "").trim(),
        raca: String(dados.get("raca") || ""),
        registro: String(dados.get("registro") || ""),
        central: String(dados.get("central") || ""),
      });
      aviso = "Touro salvo.";
      await recarregar();
    } else if (nome === "fazenda") {
      if (!podeMarca()) return;
      var responsavel = String(dados.get("responsavel") || "").trim();
      await Api.salvarFazenda(supabase, {
        nome: String(dados.get("nome") || "").trim(),
        local: String(dados.get("local") || "").trim(),
        responsaveis: responsavel ? [responsavel] : [],
        contato: String(dados.get("contato") || "").trim(),
      });
      if (orgId) {
        await Api.salvarOrganizacao(supabase, orgId, {
          name: String(dados.get("nome") || "").trim(),
          address: String(dados.get("local") || "").trim(),
        });
      }
      aviso = "Propriedade salva.";
      await recarregar();
    } else if (nome === "membro") {
      if (!podeMarca()) return;
      await Api.salvarMembro(supabase, {
        user_id: String(dados.get("user_id") || "").trim(),
        role: String(dados.get("role") || "viewer"),
      });
      aviso = "Membro salvo.";
      await recarregar();
    } else if (nome === "preferencia") {
      if (!podeMarca() || !orgId) return;
      var settings = Object.assign({}, (organizacao && organizacao.settings) || {}, { fuso: String(dados.get("fuso") || "").trim() });
      await Api.salvarOrganizacao(supabase, orgId, { settings: settings });
      aviso = "Preferência salva.";
      await recarregar();
    }
  } catch (falha) {
    if (nome === "peso" || nome === "leite") {
      F.enfileirar(localStorage, {
        animalId: form.getAttribute("data-id"),
        tipo: nome === "peso" ? "peso" : "leite",
        data: String(dados.get("data") || ""),
        kg: String(dados.get("kg") || ""),
      });
      aviso = "Guardado neste aparelho. Será enviado quando a conexão voltar.";
    } else {
      aviso = falha && falha.message ? falha.message : "Não foi possível salvar.";
    }
  }
  render();
}

async function salvarRepro(form, dados) {
  var animalId = form.getAttribute("data-id") || String(dados.get("animal") || "");
  var tipo = String(dados.get("tipo") || "");
  var data = String(dados.get("data") || "");
  var touro = String(dados.get("touro") || "").trim();
  var anotacao = String(dados.get("anotacao") || "").trim();
  var entrada = { animalId: animalId, tipo: tipo === "servico" || tipo === "diagnostico" ? "cio" : tipo, data: data, kg: "" };
  if (tipo === "diagnostico") {
    var diag = linhaEvento({
      animalId: animalId,
      tipoBanco: "observacao",
      data: data,
      rotulo: "Diagnóstico " + data,
      anotacao: anotacao || touro,
    });
    await gravarLinha(diag);
    aplicarLocal(diag);
    aviso = "Diagnóstico salvo.";
    return;
  }
  if (tipo !== "servico") {
    var checado = V.validarLancamento({ animalId: animalId, tipo: tipo, data: data, kg: "", touro: touro }, eventos(), []);
    if (!checado.ok) throw new Error(checado.mensagens.join(" "));
  }
  var linha = linhaEvento({
    animalId: animalId,
    tipoBanco: tipo === "servico" ? "ia" : tipo,
    data: data,
    touro: touro,
    anotacao: anotacao,
    subtipo: tipo === "servico" ? "servico" : null,
    rotulo: tipo === "servico" ? "Serviço" : tipo === "ia" ? "IA" : tipo === "cio" ? "Cio" : "Parto",
  });
  await gravarLinha(linha);
  aplicarLocal(linha);
  aviso = "Reprodução salva.";
}

document.addEventListener("submit", function (evento) {
  var form = evento.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (form.hasAttribute("data-form") || form.hasAttribute("data-form-animal") || form.hasAttribute("data-form-entrar")) {
    evento.preventDefault();
    if (form.hasAttribute("data-form-animal")) form.setAttribute("data-form", "animal");
    if (form.hasAttribute("data-form-entrar")) form.setAttribute("data-form", "entrar");
    aoEnviar(form);
  }
});

document.addEventListener("click", function (evento) {
  var botao = evento.target.closest("[data-acao], [data-sair], [data-salvar], [data-confirmar-excluir]");
  if (!botao) return;
  if (botao.hasAttribute("data-confirmar-excluir")) {
    var formExc = document.querySelector("[data-form-animal]");
    var idExc = formExc ? formExc.getAttribute("data-id") : "";
    if (idExc && podeLancar()) {
      Api.excluirAnimal(supabase, idExc).then(function () {
        location.hash = "#rebanho";
        return recarregar();
      }).then(render).catch(function (falha) {
        aviso = falha.message || "Não foi possível excluir.";
        render();
      });
    }
    return;
  }
  if (botao.hasAttribute("data-sair")) {
    Api.sair(supabase).then(function () {
      sessao = null;
      caderno = null;
      location.hash = "#painel";
      render();
    });
    return;
  }
  if (botao.hasAttribute("data-salvar")) {
    var secao = botao.closest("[data-testid='lancamento']");
    if (!secao) return;
    var animalBtn = secao.querySelector("[data-lancar-animal][aria-pressed='true']");
    var tipoBtn = secao.querySelector("[data-lancar-tipo][aria-pressed='true']");
    var entrada = {
      animalId: animalBtn ? animalBtn.getAttribute("data-lancar-animal") : "",
      tipo: tipoBtn ? tipoBtn.getAttribute("data-lancar-tipo") : "",
      data: (secao.querySelector("[data-lancar-data]") || {}).value || "",
      kg: (secao.querySelector("[data-lancar-kg]") || {}).value || "",
      touro: (secao.querySelector("[data-lancar-touro]") || {}).value || "",
    };
    var resultado = V.validarLancamento(entrada, eventos(), F.pendentes(localStorage));
    if (!resultado.ok) {
      aviso = resultado.mensagens.join(" ");
      render();
      return;
    }
    var linha = linhaEvento({
      animalId: entrada.animalId,
      tipoBanco: resultado.tipoBanco,
      data: entrada.data,
      kg: resultado.kg,
      touro: entrada.touro,
      mes: resultado.tipoBanco === "pesagem_leite" ? mesDoLeite(entrada.animalId) : 1,
      rotulo: entrada.tipo,
    });
    gravarLinha(linha).then(function () {
      aplicarLocal(linha);
      aviso = "Lançamento salvo.";
      render();
    }).catch(function () {
      F.enfileirar(localStorage, entrada);
      aviso = "Guardado neste aparelho.";
      render();
    });
    return;
  }
  var acao = botao.getAttribute("data-acao");
  if (acao === "segurar") return;
  if (acao === "ampliar") {
    ui.ampliar = {
      caminho: botao.getAttribute("data-foto-caminho") || "",
      posicao: botao.getAttribute("data-foto-posicao") || "",
    };
  }
  if (acao === "fechar-foto") ui.ampliar = null;
  if (acao === "menu") menuAberto = !menuAberto;
  if (acao === "avisos") location.hash = "#calendario";
  if (acao === "editar-peso") ui.pesoId = botao.getAttribute("data-id");
  if (acao === "pagina") ui.pagina += Number(botao.getAttribute("data-delta") || 0);
  if (acao === "cal") {
    ui.cursor = moverCursor(ui.cursor || isoHoje(new Date()), ui.calModo || "mes", botao.getAttribute("data-delta") || 1);
  }
  if (acao === "cal-modo") ui.calModo = botao.getAttribute("data-modo");
  if (acao === "cal-dia") {
    ui.cursor = botao.getAttribute("data-dia");
    ui.calModo = "dia";
  }
  if (acao === "cancelar-excluir") ui.confirmar = "";
  if (acao === "excluir" && podeLancar()) {
    Api.excluirAnimal(supabase, botao.getAttribute("data-id")).then(function () {
      ui.confirmar = "";
      location.hash = "#rebanho";
      return recarregar();
    }).then(render).catch(function (falha) {
      aviso = falha.message || "Não foi possível excluir.";
      render();
    });
    return;
  }
  if (acao === "remover-membro" && podeMarca()) {
    Api.excluirMembro(supabase, botao.getAttribute("data-id")).then(recarregar).then(function () {
      aviso = "Membro removido.";
      render();
    }).catch(function (falha) {
      aviso = falha.message || "Não foi possível remover.";
      render();
    });
    return;
  }
  if (acao === "pdf") {
    var animal = acharAnimal(botao.getAttribute("data-id"));
    if (animal) gerarPdfAnimal(animal);
    return;
  }
  if (acao === "csv") exportarCsv();
  if (acao === "pdf-relatorio") gerarPdfRelatorio();
  if (acao !== "excluir" && acao !== "remover-membro") render();
});

document.addEventListener("change", function (evento) {
  var alvo = evento.target;
  if (alvo.type === "file" || alvo.type === "range") return;
  // A tela de entrada perde o foco antes do envio. Redesenhar aqui apaga o formulário e o navegador cancela a entrada.
  if (alvo.closest && alvo.closest("#entrada")) return;
  if (alvo.closest && alvo.closest("[data-form=foto], [data-form=touro-foto]")) return;
  if (alvo.hasAttribute("data-busca")) return;
  if (alvo.hasAttribute("data-grupo")) {
    ui.grupo = alvo.value;
    ui.pagina = 1;
  }
  if (alvo.hasAttribute("data-ordem")) ui.ordem = alvo.value;
  if (alvo.hasAttribute("data-periodo")) ui[alvo.getAttribute("data-periodo")] = alvo.value;
  if (alvo.hasAttribute("data-relatorio")) ui.relatorio = alvo.value;
  if (alvo.hasAttribute("data-animal-rel") || alvo.hasAttribute("data-arvore")) ui.animalRel = alvo.value;
  if (alvo.hasAttribute("data-comparar")) ui.comparar[alvo.getAttribute("data-comparar")] = alvo.checked;
  if (alvo.hasAttribute("data-lancar-animal") || alvo.hasAttribute("data-lancar-tipo")) return;
  render();
});

function atualizarPrevia(form) {
  var img = form.querySelector("[data-previa]");
  if (!img) return;
  var texto = Foto.textoEnquadramento(form.x.value, form.y.value, form.z.value);
  img.setAttribute("style", Foto.estiloEnquadramento(texto));
}

document.addEventListener("input", function (evento) {
  var formFoto = evento.target.closest && evento.target.closest("[data-form=foto], [data-form=touro-foto]");
  if (formFoto && (evento.target.name === "x" || evento.target.name === "y" || evento.target.name === "z")) {
    atualizarPrevia(formFoto);
    return;
  }
  if (evento.target.hasAttribute("data-busca")) {
    ui.busca = evento.target.value;
    var pos = evento.target.selectionStart;
    if (lerRota().nome !== "rebanho") location.hash = "#rebanho";
    else render();
    var campo = document.querySelector("[data-busca]");
    if (campo) {
      campo.focus();
      campo.selectionStart = campo.selectionEnd = pos;
    }
  }
});

document.addEventListener("click", function (evento) {
  var animal = evento.target.closest("[data-lancar-animal]");
  var tipo = evento.target.closest("[data-lancar-tipo]");
  if (!animal && !tipo) return;
  var grupo = (animal || tipo).parentElement.querySelectorAll("button");
  grupo.forEach(function (botao) { botao.setAttribute("aria-pressed", "false"); botao.classList.remove("ativo"); });
  (animal || tipo).setAttribute("aria-pressed", "true");
  (animal || tipo).classList.add("ativo");
});

document.addEventListener("change", function (evento) {
  var arquivo = evento.target;
  if (!arquivo.hasAttribute || !arquivo.hasAttribute("data-previa-arquivo") || !arquivo.files || !arquivo.files[0]) return;
  var img = arquivo.form && arquivo.form.querySelector("[data-previa]");
  if (!img) return;
  img.hidden = false;
  img.src = URL.createObjectURL(arquivo.files[0]);
  var espera = img.closest(".moldura") && img.closest(".moldura").querySelector(".foto-espera");
  if (espera) espera.hidden = true;
});

document.addEventListener("keydown", function (evento) {
  if (evento.key !== "Escape") return;
  if (ui.ampliar) {
    ui.ampliar = null;
    render();
    return;
  }
  if (menuAberto) {
    menuAberto = false;
    render();
  }
});

window.addEventListener("hashchange", render);
window.addEventListener("online", function () { online = true; render(); });
window.addEventListener("offline", function () { online = false; render(); });

async function iniciar() {
  var entrada = window.CadernoRotas.lerLinkEntrada(location.search, location.hash);
  if (entrada.expirado) {
    linkExpirado = true;
    history.replaceState(null, "", location.pathname + (entrada.hash || ""));
  }
  var config = window.CADERNO_CONFIG || {};
  if (!config.SUPABASE_URL || !config.ANON_KEY) {
    erro = "Falta a configuração do caderno.";
    render();
    return;
  }
  supabase = Api.criarCliente(config.SUPABASE_URL, config.ANON_KEY);
  var atual = await supabase.auth.getSession();
  sessao = atual.data.session;
  supabase.auth.onAuthStateChange(function (_evento, nova) {
    sessao = nova;
    if (nova) recarregar().then(render).catch(function (falha) {
      erro = falha.message || "Não foi possível ler o caderno.";
      render();
    });
    else render();
  });
  if (!sessao) {
    render();
    return;
  }
  try {
    await recarregar();
  } catch (falha) {
    erro = falha.message || "Não foi possível ler o caderno.";
  }
  render();
}

var pedirExcluir = document;
pedirExcluir.addEventListener("click", function (evento) {
  var botao = evento.target.closest("[data-pedir-excluir]");
  if (!botao) return;
  var form = document.querySelector("[data-form-animal]");
  ui.confirmar = form ? form.getAttribute("data-id") : "";
  render();
});

iniciar();
