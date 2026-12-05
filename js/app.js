(function () {
  "use strict";

  var C = window.CadernoCalculos;
  var app = document.getElementById("app");
  var caderno = null;

  var ABAS = [
    { id: "vacas", nome: "Vacas leiteiras" },
    { id: "novilhas", nome: "Novilhas" },
    { id: "bezerros", nome: "Bezerros" },
    { id: "bois", nome: "Bois" },
    { id: "galinhas", nome: "Galinhas" },
    { id: "frangos", nome: "Frangos de peso (à venda)" },
    { id: "angola", nome: "Angola" },
  ];

  var VOLTAR = {
    vacas: "Voltar às vacas leiteiras",
    novilhas: "Voltar às novilhas",
    bezerros: "Voltar aos bezerros",
    bois: "Voltar aos bois",
    galinhas: "Voltar às galinhas",
    angola: "Voltar às angolas",
    frangos: "Voltar aos frangos de peso",
  };

  function esc(valor) {
    return String(valor ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function emBranco(valor) {
    return valor === null || valor === undefined || String(valor).trim() === "";
  }

  function traco() {
    return '<span class="em-branco"><span aria-hidden="true">—</span><span class="sr-only">em branco</span></span>';
  }

  function numeroPt(valor) {
    return Number(valor).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    });
  }

  function srcSegura(src) {
    if (!src) return "";
    var texto = String(src).trim();
    if (/^(javascript|data):/i.test(texto)) return "";
    return texto;
  }

  function classePill(status) {
    if (status === "Gestação") return "pill pill-ok";
    if (status === "Vazia") return "pill pill-vazia";
    if (status === "Secagem / Próximo parto") return "pill pill-seca";
    if (status === "Parto realizado") return "pill pill-feito";
    return "pill";
  }

  function rota() {
    var bruto = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    if (!bruto) return { tipo: "lista", grupo: "vacas" };
    if (bruto.indexOf("animal/") === 0) {
      return { tipo: "animal", id: bruto.slice("animal/".length) };
    }
    if (bruto.indexOf("ave/") === 0) {
      var partes = bruto.split("/");
      return { tipo: "ave", grupo: partes[1] || "", id: partes.slice(2).join("/") };
    }
    var conhecida = ABAS.some(function (aba) { return aba.id === bruto; });
    return { tipo: "lista", grupo: conhecida ? bruto : "vacas" };
  }

  function contatoHtml(contato) {
    if (emBranco(contato)) return '<p class="contato">Contato a definir</p>';
    var texto = String(contato).trim();
    var href = "";
    if (texto.indexOf("@") !== -1 && texto.indexOf(" ") === -1) href = "mailto:" + texto;
    else if (/^https?:\/\//i.test(texto)) href = texto;
    else if (/^[+0-9()\s.-]{8,}$/.test(texto)) href = "tel:" + texto.replace(/\s/g, "");
    if (!href) return '<p class="contato">' + esc(texto) + "</p>";
    return '<p class="contato"><a href="' + esc(href) + '">' + esc(texto) + "</a></p>";
  }

  function iconFoto() {
    return (
      '<div class="foto-vazia">' +
      '<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">' +
      '<rect x="7" y="11" width="32" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<circle cx="17" cy="20" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<path d="M11 31l8-7 6 5 4-3 6 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      "</svg>" +
      "<span>Sem foto</span>" +
      "</div>"
    );
  }

  function htmlFoto(registro, classeExtra) {
    var src = srcSegura(registro && registro.foto);
    var classe = "foto" + (classeExtra ? " " + classeExtra : "");
    if (!src) return '<div class="' + classe + '">' + iconFoto() + "</div>";
    var alt = "Foto de " + ((registro && registro.nome) || "animal");
    return (
      '<div class="' + classe + '">' +
      '<img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy">' +
      "</div>"
    );
  }

  function resumoGrupo(id, quantidade) {
    var nomes = {
      vacas: ["vaca leiteira", "vacas leiteiras"],
      novilhas: ["novilha", "novilhas"],
      bezerros: ["bezerro", "bezerros"],
      bois: ["boi", "bois"],
    };
    var par = nomes[id];
    if (!par || !quantidade) return "";
    return "<strong>" + quantidade + "</strong> " + (quantidade === 1 ? par[0] : par[1]);
  }

  function animaisDoGrupo(grupo) {
    return (caderno.animais || []).filter(function (animal) {
      return animal.grupo === grupo;
    });
  }

  function htmlCartao(animal) {
    var hoje = new Date();
    var status = C.statusReprodutivo(animal, hoje);
    var datas = C.datasReprodutivas(animal, hoje);
    var dias = datas ? C.textoDias(datas.dias) : null;
    var raca = emBranco(animal.raca) ? "" : '<p class="raca">' + esc(animal.raca) + "</p>";
    var pill = status ? '<span class="' + classePill(status) + '">' + esc(status) + "</span>" : "";
    var brinco = animal.numero != null ? '<span class="brinco">' + esc(animal.numero) + "</span>" : "";
    var peso = emBranco(animal.pesoKg) ? "" : esc(numeroPt(animal.pesoKg)) + " kg";
    if (animal.dataPesagem) peso += " · " + esc(C.formatarData(animal.dataPesagem));
    var extra = "";
    if (dias) {
      extra =
        '<p class="dias-card"><strong>' + esc(dias.numero) + "</strong> " + esc(dias.legenda) + "</p>" +
        '<p class="prev">Parto previsto em ' + esc(C.formatarData(C.paraISO(datas.parto))) + "</p>";
    } else if (status === "Vazia") {
      extra = '<p class="prev">Sem previsão de parto</p>';
    }
    return (
      '<a class="cartao" data-animal="' + esc(animal.id) + '" href="#animal/' + encodeURIComponent(animal.id) + '">' +
      '<div class="foto">' + brinco + (srcSegura(animal.foto)
        ? '<img src="' + esc(srcSegura(animal.foto)) + '" alt="" loading="lazy">'
        : iconFoto()) +
      "</div>" +
      '<div class="cartao-corpo">' +
      '<div class="linha-status">' + raca + pill + "</div>" +
      "<h2>" + esc(animal.nome) + "</h2>" +
      '<p class="cat">' + esc(animal.categoria || "") + "</p>" +
      (peso ? '<p class="peso">' + peso + "</p>" : "") +
      extra +
      "</div></a>"
    );
  }

  function htmlCartaoAve(ave, grupo) {
    var nome = emBranco(ave.nome) ? "Sem nome" : ave.nome;
    var meta = [];
    if (!emBranco(ave.raca)) meta.push(esc(ave.raca));
    if (!emBranco(ave.quantidade)) meta.push(esc(ave.quantidade) + " aves");
    return (
      '<a class="cartao" href="#ave/' + encodeURIComponent(grupo) + "/" + encodeURIComponent(ave.id) + '">' +
      htmlFoto(ave, "") +
      '<div class="cartao-corpo"><h2>' + esc(nome) + "</h2>" +
      (meta.length ? '<p class="peso">' + meta.join(" · ") + "</p>" : '<p class="peso">Ficha em branco</p>') +
      "</div></a>"
    );
  }

  function painelVazio(titulo, texto) {
    return (
      '<section class="vazio">' +
      '<div class="marca-vazio" aria-hidden="true">' +
      '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M14 24V10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M14 14c-4-1-6-5-6-8 4 0 7 2 8 5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M14 16c3-1 7-1 9-4-3 0-6 2-7 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' +
      "</div>" +
      "<h2>" + esc(titulo) + "</h2>" +
      "<p>" + esc(texto) + "</p>" +
      "</section>"
    );
  }

  function htmlFrangos(frangos) {
    var f = frangos || {};
    function campo(rotulo, valor) {
      var miolo = emBranco(valor) ? traco() : esc(valor);
      return "<div><dt>" + esc(rotulo) + "</dt><dd>" + miolo + "</dd></div>";
    }
    var peso = emBranco(f.pesoMedioKg)
      ? null
      : (typeof f.pesoMedioKg === "number" ? numeroPt(f.pesoMedioKg) + " kg" : String(f.pesoMedioKg));
    var preco = null;
    if (!emBranco(f.preco)) {
      preco = typeof f.preco === "number"
        ? f.preco.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
        : String(f.preco);
    }
    var quantidade = emBranco(f.quantidade) ? null : String(f.quantidade);
    var idade = emBranco(f.idade) ? null : String(f.idade);
    return (
      '<article class="ficha-venda" data-testid="frangos">' +
      '<p class="selo">À venda</p>' +
      "<h2>Frangos de peso</h2>" +
      "<p>Lote à venda. Quantidade, peso médio, idade e preço ficam nesta ficha — ainda em branco.</p>" +
      '<dl class="grade-ficha">' +
      campo("Quantidade", quantidade) +
      campo("Peso médio", peso) +
      campo("Idade", idade) +
      campo("Preço", preco) +
      "</dl></article>"
    );
  }

  function campoDado(rotulo, valor, sempre) {
    if (!sempre && emBranco(valor)) return "";
    var miolo = emBranco(valor) ? traco() : esc(valor);
    return "<div><dt>" + esc(rotulo) + "</dt><dd>" + miolo + "</dd></div>";
  }

  function htmlGenealogia(animal, temTouro) {
    var base = {
      pai: "",
      mae: "",
      avoPaterno: "",
      avoPaterna: "",
      avoMaterno: "",
      avoMaterna: "",
    };
    var g = Object.assign(base, animal.genealogia || {});
    var ordem = [
      ["avoPaterno", "Avô paterno"],
      ["avoPaterna", "Avó paterna"],
      ["avoMaterno", "Avô materno"],
      ["avoMaterna", "Avó materna"],
      ["pai", "Pai"],
      ["mae", "Mãe"],
    ];
    var vazios = ordem.filter(function (par) { return emBranco(g[par[0]]); }).length;
    var notas = [];
    if (vazios === ordem.length) notas.push("Pai, mãe e avós ainda não estão no caderno.");
    else if (vazios > 0) notas.push("Os espaços em branco ainda não foram lançados.");
    if (temTouro) notas.push("O touro da inseminação é pai da cria em gestação e não entra nesta árvore.");

    function no(papel, valor, extra) {
      var preenchido = !emBranco(valor);
      return (
        '<div class="no' + (preenchido ? " preenchido" : "") + (extra ? " " + extra : "") + '">' +
        '<span class="papel">' + esc(papel) + "</span>" +
        '<span class="valor">' + (preenchido ? esc(valor) : traco()) + "</span>" +
        "</div>"
      );
    }

    return (
      '<section class="arvore-bloco" data-testid="genealogia">' +
      "<h3>Genealogia</h3>" +
      (notas.length ? '<p class="nota">' + esc(notas.join(" ")) + "</p>" : "") +
      '<div class="avos">' +
      no("Avô paterno", g.avoPaterno) +
      no("Avó paterna", g.avoPaterna) +
      no("Avô materno", g.avoMaterno) +
      no("Avó materna", g.avoMaterna) +
      "</div>" +
      '<div class="pais">' + no("Pai", g.pai) + no("Mãe", g.mae) + "</div>" +
      no("Este animal", animal.nome, "individuo") +
      "</section>"
    );
  }

  function fraseTouro(evento, animal, atual) {
    var anotacao = evento.anotacao
      ? " Anotação do cadastro: " + evento.anotacao + "."
      : "";
    if (atual) {
      return evento.touro + " é o pai da cria em gestação (" + (evento.rotulo || "IA") +
        " de " + C.formatarData(evento.data) + ")." + anotacao +
        " Não é ancestral de " + animal.nome + ".";
    }
    var extra = C.emGestacao(animal)
      ? " Esta inseminação não é a data de IA usada na previsão de parto."
      : " Não há cria em gestação.";
    return "Touro desta inseminação: " + evento.touro + "." + anotacao +
      extra + " Não é ancestral de " + animal.nome + ".";
  }

  function htmlHistorico(animal) {
    var historico = animal.historico || [];
    if (!historico.length) return "";
    var itens = historico.map(function (evento) {
      var atual = (evento.tipo === "ia" || evento.tipo === "servico") &&
        C.emGestacao(animal) && evento.data === animal.dataIA && evento.touro;
      var detalhe = "";
      if (evento.tipo === "parto") {
        detalhe = evento.sexoCria ? "<p>Cria " + esc(evento.sexoCria) + "</p>" : "";
      } else if (evento.touro) {
        detalhe = "<p>" + esc(fraseTouro(evento, animal, atual)) + "</p>";
      }
      var quando = evento.data ? '<span class="quando">' + esc(C.formatarData(evento.data)) + "</span>" : "";
      return "<li" + (atual ? ' class="atual"' : "") + ">" + quando +
        "<strong>" + esc(evento.rotulo || "Registro") + "</strong>" + detalhe + "</li>";
    }).join("");
    var temSigla = historico.some(function (evento) { return evento.anotacao; });
    var sigla = temSigla
      ? '<p class="nota">As siglas de sêmen aparecem como estão no cadastro.</p>'
      : "";
    return '<h3>Histórico reprodutivo</h3><ol class="linha-do-tempo">' + itens + "</ol>" + sigla;
  }

  function htmlGrafico(animal) {
    var leite = animal.leite;
    var pesagens = leite && leite.pesagens ? leite.pesagens.slice().sort(function (a, b) {
      return a.mes - b.mes;
    }) : [];
    if (!pesagens.length) {
      if (animal.grupo !== "vacas") return "";
      return (
        '<section class="painel" data-testid="leite-vazio">' +
        "<h3>Produção de leite</h3>" +
        '<p class="nota">Nenhuma pesagem de leite lançada para esta vaca.</p>' +
        "</section>"
      );
    }
    var resumo = C.resumoLeite(pesagens);
    var largura = 520;
    var altura = 260;
    var margem = { esq: 46, dir: 14, topo: 18, baixo: 36 };
    var internoW = largura - margem.esq - margem.dir;
    var internoH = altura - margem.topo - margem.baixo;
    var maxValor = resumo.pico;
    var topo = Math.max(4, Math.ceil((maxValor + 1) / 2) * 2);
    var passo = topo <= 10 ? 2 : topo <= 20 ? 5 : topo % 6 === 0 ? 6 : 5;
    while (topo % passo !== 0) topo += 1;

    function xDe(indice) {
      if (pesagens.length === 1) return margem.esq + internoW / 2;
      return margem.esq + (indice / (pesagens.length - 1)) * internoW;
    }
    function yDe(valor) {
      return margem.topo + internoH - (valor / topo) * internoH;
    }

    var pontos = pesagens.map(function (p, i) {
      return { x: xDe(i), y: yDe(p.kgDia), mes: p.mes, kg: p.kgDia };
    });
    var linha = pontos.map(function (p, i) {
      return (i ? "L" : "M") + p.x.toFixed(1) + "," + p.y.toFixed(1);
    }).join("");
    var area = linha +
      "L" + pontos[pontos.length - 1].x.toFixed(1) + "," + (margem.topo + internoH) +
      "L" + pontos[0].x.toFixed(1) + "," + (margem.topo + internoH) + "Z";
    var yMedia = yDe(resumo.media);

    var grades = "";
    for (var marca = 0; marca <= topo; marca += passo) {
      var y = yDe(marca);
      grades += '<line x1="' + margem.esq + '" y1="' + y + '" x2="' + (largura - margem.dir) + '" y2="' + y + '" stroke="#eadfce" stroke-width="1"/>';
      grades += '<text x="' + (margem.esq - 8) + '" y="' + (y + 5) + '" text-anchor="end" font-size="15" fill="#5e675f">' + marca + "</text>";
    }
    var eixoX = pontos.map(function (p) {
      return '<text x="' + p.x + '" y="' + (altura - 10) + '" text-anchor="middle" font-size="15" fill="#5e675f">' + p.mes + "</text>";
    }).join("");
    var marcasPico = pontos.map(function (p) {
      var pico = p.kg === resumo.pico;
      var raio = pico ? 5.5 : 3.6;
      var cor = pico ? "#8d4a32" : "#1c3d32";
      return '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + raio + '" fill="' + cor + '"/>';
    }).join("");

    var linhasTabela = pesagens.map(function (p) {
      var pico = p.kgDia === resumo.pico;
      return '<tr' + (pico ? ' class="pico"' : "") + "><td>Mês " + esc(p.mes) + "</td><td>" +
        esc(numeroPt(p.kgDia)) + (pico ? " · pico" : "") + "</td></tr>";
    }).join("");

    return (
      '<section class="painel" data-testid="grafico-leite">' +
      "<h3>Produção de leite</h3>" +
      '<p class="nota">Pesagem por mês de lactação, em kg/dia. Parto desta lactação: ' +
      esc(C.formatarData(leite.dataParto)) + ".</p>" +
      '<div class="stats">' +
      "<div><span>Pico</span><strong>" + esc(numeroPt(resumo.pico)) + "</strong> kg/dia</div>" +
      "<div><span>Média</span><strong>" + esc(numeroPt(resumo.media)) + "</strong> kg/dia</div>" +
      "<div><span>Meses</span><strong>" + esc(resumo.n) + "</strong></div>" +
      "</div>" +
      '<div class="grafico-caixa"><svg viewBox="0 0 ' + largura + " " + altura + '" role="img" aria-label="Gráfico de produção de leite de ' + esc(animal.nome) + '">' +
      grades +
      '<path d="' + area + '" fill="rgba(47,107,79,0.12)"></path>' +
      '<path d="' + linha + '" fill="none" stroke="#2f6b4f" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>' +
      '<line x1="' + margem.esq + '" y1="' + yMedia + '" x2="' + (largura - margem.dir) + '" y2="' + yMedia + '" stroke="#a67c3d" stroke-width="1.5" stroke-dasharray="5 4"/>' +
      marcasPico + eixoX +
      "</svg></div>" +
      '<p class="legenda"><span><i class="amostra"></i>Produção</span><span><i class="amostra media"></i>Média das pesagens</span></p>' +
      '<table class="tabela-leite"><caption>Pesagens de ' + esc(animal.nome) + "</caption><thead><tr><th scope=\"col\">Mês de lactação</th><th scope=\"col\">kg/dia</th></tr></thead><tbody>" +
      linhasTabela + "</tbody></table></section>"
    );
  }

  function htmlReproducao(animal) {
    var hoje = new Date();
    var status = C.statusReprodutivo(animal, hoje);
    var datas = C.datasReprodutivas(animal, hoje);
    var touro = C.touroDaGestacao(animal);
    var blocos = [];

    if (datas) {
      var dias = C.textoDias(datas.dias);
      blocos.push(
        '<p class="contador" data-testid="dias-parto"><strong>' + esc(dias.numero) + "</strong><span>" +
        esc(dias.legenda) + "</span></p>"
      );
    }

    var miolo = "";
    if (datas) {
      if (touro) {
        miolo +=
          '<div class="aviso-gestacao" data-testid="pai-da-cria">' +
          "<strong>Pai da cria em gestação: " + esc(touro.nome) + "</strong>" +
          "<p>" + esc(fraseTouro({
            touro: touro.nome,
            anotacao: touro.anotacao,
            data: touro.data,
            rotulo: touro.rotulo,
          }, animal, true)) + "</p></div>";
      }
      miolo += '<dl class="dados">' +
        campoDado("Status", status, true) +
        campoDado("Data de IA", C.formatarData(animal.dataIA), true) +
        campoDado("21 dias pós IA", C.formatarData(C.paraISO(datas.retorno)), true) +
        campoDado("Previsão de parto", C.formatarData(C.paraISO(datas.parto)), true) +
        campoDado("Data da secagem", C.formatarData(C.paraISO(datas.secagem)), true) +
        campoDado("Dias até o parto", String(datas.dias), true) +
        "</dl>" +
        '<p class="nota">Cálculo do caderno, feito neste aparelho: retorno em 21 dias, parto em IA + 284 dias, secagem 64 dias antes do parto. Os dias até o parto usam a data de hoje.</p>';
    } else if (status === "Vazia") {
      miolo +=
        '<div class="aviso-vazia" data-testid="sem-previsao">' +
        "<strong>Sem previsão de parto</strong>" +
        "<p>O cadastro indica que o feto foi absorvido e o status é vazia. A data de IA permanece só no histórico.</p></div>" +
        '<dl class="dados">' +
        campoDado("Status", status, true) +
        campoDado("Última IA no cadastro", animal.dataIA ? C.formatarData(animal.dataIA) : "", true) +
        "</dl>";
    } else {
      miolo +=
        '<p class="nota">Reprodução ainda não lançada. A data de IA fica em branco até entrar no caderno. Com uma gestação em andamento, o parto, a secagem e os dias até o parto são calculados sozinhos.</p>' +
        '<dl class="dados">' + campoDado("Data de IA", "", true) + campoDado("Previsão de parto", "", true) + "</dl>";
    }

    var historico = htmlHistorico(animal);
    return (
      '<section class="painel" data-testid="reproducao">' +
      "<h3>Reprodução</h3>" + miolo +
      (historico ? historico : "") +
      "</section>" + blocos.join("")
    );
  }

  function ultimoParto(animal) {
    var historico = animal.historico || [];
    for (var i = 0; i < historico.length; i += 1) {
      if (historico[i].tipo === "parto") return historico[i];
    }
    return null;
  }

  function htmlDetalhe(animal) {
    var hoje = new Date();
    var status = C.statusReprodutivo(animal, hoje);
    var parto = ultimoParto(animal);
    var partoTexto = parto
      ? C.formatarData(parto.data) + (parto.sexoCria ? " (" + parto.sexoCria + ")" : "")
      : "";
    var peso = emBranco(animal.pesoKg) ? "" : numeroPt(animal.pesoKg) + " kg";
    var obs = String(animal.observacoes || "")
      .split("|")
      .map(function (parte) { return parte.trim(); })
      .filter(Boolean);
    var obsHtml = obs.length
      ? '<section class="observacoes"><h3>Observações do cadastro</h3><ul>' +
        obs.map(function (parte) { return "<li>" + esc(parte) + "</li>"; }).join("") +
        "</ul></section>"
      : "";
    var reproducao = htmlReproducao(animal);
    var contador = "";
    var painelRepro = reproducao;
    var marcador = 'data-testid="dias-parto"';
    if (reproducao.indexOf(marcador) !== -1) {
      var inicio = reproducao.indexOf('<p class="contador"');
      var fim = reproducao.indexOf("</p>", inicio) + 4;
      contador = reproducao.slice(inicio, fim);
      painelRepro = reproducao.slice(0, inicio) + reproducao.slice(fim);
    }

    return (
      '<article class="ficha" data-testid="detalhe" data-animal="' + esc(animal.id) + '">' +
      '<a class="voltar" href="#' + esc(animal.grupo) + '">' + esc(VOLTAR[animal.grupo] || "Voltar") + "</a>" +
      '<header class="cabeca-ficha">' +
      htmlFoto(animal, "foto-grande") +
      "<div>" +
      '<div class="titulo-animal"><h2>' + esc(animal.nome) + "</h2>" +
      (status ? '<span class="' + classePill(status) + '">' + esc(status) + "</span>" : "") +
      "</div>" +
      '<p class="cat-grande">' + esc(animal.categoria || "") + "</p>" +
      contador +
      "</div></header>" +
      '<section class="painel"><h3>Cadastro</h3><dl class="dados">' +
      campoDado("Nº", animal.numero == null ? "" : String(animal.numero), true) +
      campoDado("Raça", animal.raca || "", true) +
      campoDado("Categoria", animal.categoria || "", true) +
      campoDado("Data de cadastro", animal.dataCadastro ? C.formatarData(animal.dataCadastro) : "", true) +
      campoDado("Peso", peso, true) +
      campoDado("Data da pesagem", animal.dataPesagem ? C.formatarData(animal.dataPesagem) : "", true) +
      campoDado("Cria", animal.ordemCria || "", false) +
      campoDado("Último parto", partoTexto, false) +
      "</dl></section>" +
      painelRepro +
      htmlGrafico(animal) +
      htmlGenealogia(animal, !!C.touroDaGestacao(animal)) +
      obsHtml +
      "</article>"
    );
  }

  function htmlDetalheAve(ave, grupo) {
    var nome = emBranco(ave.nome) ? "Sem nome" : ave.nome;
    return (
      '<article class="ficha" data-testid="detalhe-ave">' +
      '<a class="voltar" href="#' + esc(grupo) + '">' + esc(VOLTAR[grupo] || "Voltar") + "</a>" +
      '<header class="cabeca-ficha">' + htmlFoto(ave, "foto-grande") +
      "<div><h2>" + esc(nome) + "</h2></div></header>" +
      '<section class="painel"><h3>Cadastro</h3><dl class="dados">' +
      campoDado("Raça", ave.raca || "", true) +
      campoDado("Quantidade", emBranco(ave.quantidade) ? "" : String(ave.quantidade), true) +
      campoDado("Observações", ave.observacoes || "", true) +
      "</dl></section></article>"
    );
  }

  function htmlLista(grupo) {
    if (grupo === "frangos") return htmlFrangos(caderno.frangosDePeso);
    if (grupo === "galinhas" || grupo === "angola") {
      var lista = grupo === "galinhas" ? (caderno.galinhas || []) : (caderno.angolas || []);
      if (!lista.length) {
        return grupo === "galinhas"
          ? painelVazio("Nenhuma galinha lançada", "Esta seção está reservada. Quando o plantel entrar no caderno, os cartões aparecem aqui.")
          : painelVazio("Nenhuma angola lançada", "Esta seção está reservada para as aves. Quando houver angola no caderno, os cartões aparecem aqui.");
      }
      return '<div class="grade">' + lista.map(function (ave) {
        return htmlCartaoAve(ave, grupo);
      }).join("") + "</div>";
    }
    var animais = animaisDoGrupo(grupo);
    if (!animais.length) {
      var aba = ABAS.filter(function (item) { return item.id === grupo; })[0];
      return painelVazio("Nenhum animal neste grupo", "Quando houver " + (aba ? aba.nome.toLowerCase() : "animais") + " no caderno, os cartões aparecem aqui.");
    }
    return '<div class="grade">' + animais.map(htmlCartao).join("") + "</div>";
  }

  function contagemAba(id) {
    if (id === "frangos") return null;
    if (id === "galinhas") return (caderno.galinhas || []).length;
    if (id === "angola") return (caderno.angolas || []).length;
    return animaisDoGrupo(id).length;
  }

  function render() {
    var fazenda = caderno.fazenda || {};
    var nome = fazenda.nome || "Rebanho do João";
    var local = fazenda.local || "";
    var responsavel = fazenda.responsavel || "";
    var atual = rota();
    document.title = nome + (local ? " · " + local : "");

    var resumo = ["vacas", "novilhas", "bezerros", "bois"].map(function (id) {
      var texto = resumoGrupo(id, animaisDoGrupo(id).length);
      return texto ? "<li>" + texto + "</li>" : "";
    }).join("");

    var abas = ABAS.map(function (aba) {
      var ativa = atual.tipo === "lista" && atual.grupo === aba.id;
      var n = contagemAba(aba.id);
      var badge = n == null ? "" : '<span class="contagem">' + n + "</span>";
      return '<a href="#' + aba.id + '"' + (ativa ? ' aria-current="page"' : "") + ">" +
        esc(aba.nome) + badge + "</a>";
    }).join("");

    var miolo;
    if (atual.tipo === "animal") {
      var animal = (caderno.animais || []).filter(function (item) { return item.id === atual.id; })[0];
      if (!animal) {
        miolo = painelVazio("Animal não encontrado", "Esse identificador não está no caderno.") +
          '<p><a class="voltar" href="#vacas">Ver o rebanho</a></p>';
      } else {
        document.title = animal.nome + " · " + nome;
        miolo = htmlDetalhe(animal);
      }
    } else if (atual.tipo === "ave") {
      var colecao = atual.grupo === "galinhas" ? caderno.galinhas : caderno.angolas;
      var ave = (colecao || []).filter(function (item) { return item.id === atual.id; })[0];
      miolo = ave
        ? htmlDetalheAve(ave, atual.grupo)
        : painelVazio("Ave não encontrada", "Esse identificador não está no caderno.");
    } else {
      miolo = htmlLista(atual.grupo);
    }

    var lugar = [local, responsavel].filter(Boolean).join(" · ");
    app.classList.remove("carregando");
    app.innerHTML =
      '<header class="capa"><div class="capa-inner"><div>' +
      '<p class="olho">Caderno de campo</p><h1>' + esc(nome) + "</h1>" +
      (lugar ? '<p class="local">' + esc(lugar) + "</p>" : "") +
      "</div>" + contatoHtml(fazenda.contato) + "</div></header>" +
      '<main class="miolo" data-pronto="1">' +
      (atual.tipo === "lista"
        ? '<ul class="resumo">' + resumo + "</ul>" + '<nav class="abas" aria-label="Categorias">' + abas + "</nav>"
        : "") +
      miolo +
      "</main>" +
      '<footer class="rodape"><div class="rodape-inner"><p class="nome-rodape">' + esc(nome) + "</p>" +
      (lugar ? "<p>" + esc(lugar) + "</p>" : "") +
      "</div></footer>";

    if (atual.tipo === "lista") {
      var corrente = app.querySelector('.abas a[aria-current="page"]');
      if (corrente && corrente.scrollIntoView) {
        corrente.scrollIntoView({ inline: "center", block: "nearest" });
      }
    }
  }

  function iniciar(dados) {
    caderno = dados;
    window.addEventListener("hashchange", function () {
      render();
      window.scrollTo(0, 0);
    });
    document.addEventListener("keydown", function (evento) {
      if (evento.key !== "Escape") return;
      var atual = rota();
      if (atual.tipo === "animal") {
        var animal = (caderno.animais || []).filter(function (item) { return item.id === atual.id; })[0];
        location.hash = animal ? animal.grupo : "vacas";
      } else if (atual.tipo === "ave") {
        location.hash = atual.grupo || "galinhas";
      }
    });
    render();
  }

  fetch("data/animais.json", { cache: "no-store" })
    .then(function (resposta) {
      if (!resposta.ok) throw new Error("falha ao ler o caderno");
      return resposta.json();
    })
    .then(iniciar)
    .catch(function () {
      app.classList.remove("carregando");
      app.innerHTML =
        '<p class="erro-carga">Não foi possível abrir <code>data/animais.json</code>. ' +
        "Na pasta do site, use um servidor local, por exemplo <code>python3 -m http.server</code>.</p>";
    });
})();
