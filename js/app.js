import * as Api from "./api.js";

"use strict";

  function marca() {
    var cfg = window.CADERNO_CONFIG || {};
    return {
      nome: cfg.FAZENDA_NOME || "Caderno",
      frase: cfg.FAZENDA_FRASE || "",
      proprietario: cfg.PROPRIETARIO || "",
      fundo: cfg.FOTO_FUNDO || "",
    };
  }

  function estiloFundo(caminho) {
    var limpo = String(caminho || "").replace(/["\\]/g, "");
    return limpo ? "--foto-entrada: url(\"" + limpo + "\")" : "";
  }

  var C = window.CadernoCalculos;
  var V = window.CadernoValidacoes;
  var F = window.CadernoFila;
  var app = document.getElementById("app");
  var caderno = null;
  var supabase = null;
  var sessao = null;
  var editorAtivo = false;
  var acesso = null;
  var entrarAberto = false;
  var entrarAviso = "";
  var salvando = false;
  var lancamentoUi = { animalId: "", tipo: "", data: "", kg: "", touro: "", aviso: "", duplicado: null };
  var cadastroUi = { aviso: "", confirmar: false, posicao: 30 };

  var ABAS = [
    { id: "vacas", nome: "Vacas leiteiras" },
    { id: "novilhas", nome: "Novilhas" },
    { id: "bezerros", nome: "Bezerros" },
    { id: "bois", nome: "Bois" },
  ];

  var NAV = [{ id: "visao", nome: "Visão geral" }].concat(ABAS);
  var modoLeite = "ultima";

  var VOLTAR = {
    vacas: "Voltar às vacas leiteiras",
    novilhas: "Voltar às novilhas",
    bezerros: "Voltar aos bezerros",
    bois: "Voltar aos bois",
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
    return window.CadernoRotas.rota(location.hash || "");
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

  function attrPosicao(registro) {
    var pos = registro && typeof registro.fotoPosicao === "string" ? registro.fotoPosicao.trim() : "";
    if (!/^center \d{1,3}%$/.test(pos)) return "";
    return ' style="object-position: ' + pos + '"';
  }

  function htmlFoto(registro, classeExtra) {
    var src = srcSegura(registro && registro.foto);
    var classe = "foto" + (classeExtra ? " " + classeExtra : "");
    if (!src) return '<div class="' + classe + '">' + iconFoto() + "</div>";
    var alt = "Foto de " + ((registro && registro.nome) || "animal");
    return (
      '<div class="' + classe + '">' +
      '<img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async" sizes="(max-width: 720px) 100vw, 320px"' + attrPosicao(registro) + ">" +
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
    extra += htmlLinhaDl(animal, hoje);
    var contaLeite = textoCalculoLeite(animal, hoje);
    if (contaLeite) extra += '<p class="dl ultima-pesagem">' + esc(contaLeite.ultima) + "</p>";
    extra += htmlCurva(animal, false);
    extra += htmlIndicadoresCard(animal, hoje);
    return (
      '<a class="cartao" data-animal="' + esc(animal.id) + '" href="#animal/' + encodeURIComponent(animal.id) + '">' +
      '<div class="foto">' + brinco + (srcSegura(animal.foto)
        ? '<img src="' + esc(srcSegura(animal.foto)) + '" alt="" loading="lazy" decoding="async" sizes="(max-width: 720px) 100vw, 280px"' + attrPosicao(animal) + ">"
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

  function campoDado(rotulo, valor, sempre) {
    if (!sempre && emBranco(valor)) return "";
    var miolo = emBranco(valor) ? traco() : esc(valor);
    return "<div><dt>" + esc(rotulo) + "</dt><dd>" + miolo + "</dd></div>";
  }

  function nomeRegistro(pessoa) {
    if (!pessoa) return "";
    if (typeof pessoa === "string") return pessoa.trim();
    var nome = String(pessoa.nome || "").trim();
    if (!nome) return "";
    return pessoa.registro ? nome + " · " + pessoa.registro : nome;
  }

  function pessoaMae(valor) {
    if (!valor) return null;
    if (typeof valor === "string") {
      var nome = valor.trim();
      return nome ? { nome: nome } : null;
    }
    if (typeof valor === "object" && String(valor.nome || "").trim()) return valor;
    return null;
  }

  function htmlGenealogia(animal, temTouro) {
    var g = animal.genealogia || {};
    var catalogo = (caderno && caderno.touros) || {};
    var touro = g.touro && catalogo[g.touro] ? catalogo[g.touro] : null;
    var mae = pessoaMae(g.mae);
    var semAncestrais = touro && touro.ancestraisInformados === false;

    function textoAncestral(pessoa) {
      var nome = nomeRegistro(pessoa);
      if (nome) return nome;
      return semAncestrais ? "não informado" : "";
    }

    function no(papel, valor, extra, fotoSrc) {
      var conhecido = !emBranco(valor) && valor !== "não informado";
      var miolo = conhecido ? esc(valor) : (valor === "não informado"
        ? '<span class="nao-informado">não informado</span>'
        : traco());
      var src = srcSegura(fotoSrc);
      var retrato = src
        ? '<img class="retrato" src="' + esc(src) + '" alt="' + esc(conhecido ? "Foto de " + valor : "") + '" loading="lazy">'
        : "";
      return (
        '<div class="no' + (conhecido ? " preenchido" : "") + (retrato ? " com-foto" : "") + (extra ? " " + extra : "") + '">' +
        '<span class="papel">' + esc(papel) + "</span>" +
        '<span class="valor">' + miolo + "</span>" + retrato + "</div>"
      );
    }

    var avosTouro = (touro && touro.avos) || {};
    var bisavos = (touro && touro.bisavos) || {};
    function ladoMaterno(campo) {
      var texto = typeof g[campo] === "string" ? g[campo] : "";
      if (!emBranco(texto)) return texto;
      if (mae && mae.ancestraisInformados === false) return "não informado";
      return "";
    }

    var notas = [];
    if (!touro && !mae) notas.push("Pai, mãe e avós ainda não estão no caderno.");
    else if (mae && mae.ancestraisInformados === false) notas.push("Os ancestrais da mãe não foram informados.");
    else if (!mae) notas.push("O lado materno permanece em branco.");
    if (temTouro) notas.push("O touro da inseminação é pai da cria em gestação e não entra nesta árvore.");

    var foto = "";
    if (touro) {
      var src = srcSegura(touro.foto);
      var alt = touro.nome + (touro.raca ? ", touro " + touro.raca : "");
      var imagem = src
        ? '<img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy" width="600">'
        : '<div class="foto-vazia"><span>Foto não disponível</span></div>';
      var credito = "";
      if (touro.fotoFonte && touro.fotoCredito) {
        credito = '<figcaption class="credito-foto">Foto: <a href="' + esc(touro.fotoFonte) + '" rel="noopener noreferrer">' + esc(touro.fotoCredito) + "</a></figcaption>";
      } else if (!src) {
        credito = '<figcaption class="credito-foto">Foto não disponível</figcaption>';
      }
      var fatos = [touro.raca, touro.registro ? "registro " + touro.registro : ""].filter(Boolean).join(" · ");
      foto = '<div class="ficha-touro">' +
        '<figure class="foto-touro">' + imagem + credito + "</figure>" +
        "<div><p class=\"rotulo\">Pai</p><p class=\"nome-touro\">" + esc(touro.nome) + "</p>" +
        (fatos ? "<p>" + esc(fatos) + "</p>" : "") +
        (touro.central ? "<p>Central: " + esc(touro.central) + "</p>" : "") +
        "</div></div>";
    }

    var mais = "";
    if (touro) {
      var itensBis = [
        ["paternoPai", "Pai do avô paterno"],
        ["paternoMae", "Mãe do avô paterno"],
        ["paternaPai", "Pai da avó paterna"],
        ["paternaMae", "Mãe da avó paterna"],
        ["maternoPai", "Pai do avô materno"],
        ["maternoMae", "Mãe do avô materno"],
        ["maternaPai", "Pai da avó materna"],
        ["maternaMae", "Mãe da avó materna"],
      ];
      mais = '<details class="mais-geracoes"><summary>Mais gerações do touro</summary>' +
        '<p class="nota">Bisavós do touro. Na vaca, ficam na geração seguinte aos bisavós paternos.</p>' +
        '<div class="bisavos">' + itensBis.map(function (par) {
          return no(par[1], textoAncestral(bisavos[par[0]]));
        }).join("") + "</div></details>";
    }

    var fontes = "";
    if (touro && touro.fontes && touro.fontes.length) {
      fontes = '<p class="fontes">Fontes: ' + touro.fontes.map(function (fonte) {
        return '<a href="' + esc(fonte.url) + '" rel="noopener noreferrer">' + esc(fonte.rotulo) + "</a>";
      }).join(" · ") + "</p>";
    }

    return (
      '<section class="arvore-bloco" data-testid="genealogia">' +
      "<h3>Genealogia</h3>" +
      (notas.length ? '<p class="nota">' + esc(notas.join(" ")) + "</p>" : "") +
      foto +
      (touro
        ? '<p class="rotulo geracao">Bisavós paternos</p><div class="bisavos">' +
          no("Pai do avô paterno", textoAncestral(avosTouro.paterno)) +
          no("Mãe do avô paterno", textoAncestral(avosTouro.paterna)) +
          no("Pai da avó paterna", textoAncestral(avosTouro.materno)) +
          no("Mãe da avó paterna", textoAncestral(avosTouro.materna)) +
          "</div>"
        : "") +
      (touro ? '<p class="rotulo geracao">Avós</p>' : "") +
      '<div class="avos">' +
      no("Avô paterno", textoAncestral(touro && touro.pai)) +
      no("Avó paterna", textoAncestral(touro && touro.mae), "", touro && touro.mae && touro.mae.foto) +
      no("Avô materno", ladoMaterno("avoMaterno")) +
      no("Avó materna", ladoMaterno("avoMaterna")) +
      "</div>" +
      '<div class="pais">' +
      no("Pai", touro ? touro.nome : "") +
      no("Mãe", mae ? nomeRegistro(mae) : "", "", mae && mae.foto) +
      "</div>" +
      no("Este animal", animal.nome, "individuo") +
      mais +
      fontes +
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

  function formatarMedia(valor) {
    return Number(valor).toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    });
  }

  function textoCalculoLeite(animal, hoje) {
    var d = C.detalheLeite(animal, hoje);
    if (!d) return null;
    var lista = d.pesagens.map(function (item) { return numeroPt(item.kgDia); }).join(" + ");
    var quando = d.ultima.data ? " em " + C.formatarData(d.ultima.data) : "";
    var origem = d.ultima.fonte === "planilha" ? " (planilha)" : "";
    var acumulada = "";
    if (d.acum && d.dl && d.dl.tipo === "lactacao") {
      acumulada = "Acumulada = média × D.L = (" + numeroPt(d.soma) + " ÷ " + d.n + ") × " + d.dl.dias + " = " + numeroPt(d.acum.kg) + " kg";
    }
    return {
      detalhe: d,
      ultima: "Última pesagem: " + numeroPt(d.ultima.kgDia) + " kg" + quando + origem,
      media: "Média = soma das pesagens ÷ nº de pesagens = (" + lista + ") ÷ " + d.n + " = " + formatarMedia(d.media) + " kg/dia",
      acumulada: acumulada,
    };
  }

  function htmlEstadoPlanilha() {
    if (!caderno || !caderno.aviso) return "";
    return '<p class="nota-planilha" data-testid="aviso-dados">' + esc(caderno.aviso) + "</p>";
  }

  var NOTA_INDICADORES = "Dias pós-parto = hoje − último parto, e continua depois da secagem. A janela ideal vai do 45º ao 81º dia: com 284 dias de gestação, a concepção até o dia 81 fecha 365 dias (1 cria por ano). IEP real só quando há duas datas de parto; senão, IEP previsto = previsão de parto − último parto. Sem prenhez, o previsto fica em branco.";

  function textoMeses(meses) {
    return "~" + Number(meses).toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + " meses";
  }

  function textoMetaIep(diferenca) {
    if (diferenca === 0) return "na meta de 365 dias";
    var n = Math.abs(diferenca);
    var unidade = n === 1 ? " dia " : " dias ";
    return n + unidade + (diferenca < 0 ? "antes de 365" : "acima de 365");
  }

  function textoJanela(ind) {
    var datas = C.formatarData(ind.janelaInicio) + " a " + C.formatarData(ind.janelaFim);
    var j = ind.janela;
    if (j.estado === "prenhe") {
      var meta = j.meta === "fora" ? "fora da meta" : "dentro da meta";
      var extra = "";
      if (j.diaIa != null) {
        extra = "IA no dia " + j.diaIa + " pós-parto";
        if (j.meta === "fora") {
          extra += ", " + j.diasAlem + (j.diasAlem === 1 ? " dia além" : " dias além");
        }
      }
      return { rotulo: "prenhe · " + meta, datas: datas, extra: extra, classe: j.meta === "fora" ? "fora" : "dentro" };
    }
    var rotulos = {
      aguardando: "aguardando janela",
      "na-janela": "na janela",
      passou: "janela passou",
    };
    return {
      rotulo: rotulos[j.estado] || "",
      datas: datas,
      extra: "",
      classe: j.estado === "passou" ? "fora" : "",
    };
  }

  function textoIep(iep) {
    if (!iep || iep.tipo === "sem-prenhez") {
      return { rotulo: "IEP", valor: "— (sem prenhez)", extra: "" };
    }
    var rotulo = iep.tipo === "real" ? "IEP" : "IEP previsto";
    return {
      rotulo: rotulo,
      valor: iep.dias + (iep.dias === 1 ? " dia" : " dias"),
      extra: textoMeses(iep.meses) + " · " + textoMetaIep(iep.diferenca),
    };
  }

  function htmlEmAberto() {
    return '<strong class="em-aberto">em aberto</strong>';
  }

  function htmlIndicadoresCard(animal, hoje) {
    var ind = C.indicadoresRepro(animal, hoje);
    if (!ind) return "";
    if (ind.tipo === "sem-parto") {
      return (
        '<div class="repro-card" data-testid="indicadores">' +
        "<p><span>Dias pós-parto</span> " + htmlEmAberto() + "</p>" +
        "<p><span>Janela ideal</span> " + htmlEmAberto() + "</p>" +
        "<p><span>IEP</span> " + htmlEmAberto() + "</p>" +
        "</div>"
      );
    }
    var janela = textoJanela(ind);
    var iep = textoIep(ind.iep);
    return (
      '<div class="repro-card" data-testid="indicadores">' +
      "<p><span>Dias pós-parto</span> <strong>" + esc(String(ind.diasPosParto)) + "</strong></p>" +
      "<p><span>" + esc(janela.datas) + '</span> <strong class="' + esc(janela.classe) + '">' + esc(janela.rotulo) + "</strong></p>" +
      (janela.extra ? '<p class="miudo">' + esc(janela.extra) + "</p>" : "") +
      "<p><span>" + esc(iep.rotulo) + "</span> <strong>" + esc(iep.valor) + "</strong></p>" +
      (iep.extra ? '<p class="miudo">' + esc(iep.extra) + "</p>" : "") +
      "</div>"
    );
  }

  function htmlIndicadoresFicha(animal, hoje) {
    var ind = C.indicadoresRepro(animal, hoje);
    if (!ind) return "";
    if (ind.tipo === "sem-parto") {
      return (
        '<section class="painel" data-testid="indicadores-ficha"><h3>Indicadores</h3>' +
        '<dl class="dados">' +
        "<div><dt>Dias pós-parto</dt><dd>" + htmlEmAberto() + "</dd></div>" +
        "<div><dt>Janela ideal</dt><dd>" + htmlEmAberto() + "</dd></div>" +
        "<div><dt>IEP</dt><dd>" + htmlEmAberto() + "</dd></div>" +
        "</dl>" +
        '<p class="nota">' + esc(NOTA_INDICADORES) + "</p></section>"
      );
    }
    var janela = textoJanela(ind);
    var iep = textoIep(ind.iep);
    var valorJanela = esc(janela.datas) + "<br>" + esc(janela.rotulo) +
      (janela.extra ? "<br>" + esc(janela.extra) : "");
    var valorIep = esc(iep.valor) + (iep.extra ? "<br>" + esc(iep.extra) : "");
    return (
      '<section class="painel" data-testid="indicadores-ficha"><h3>Indicadores</h3>' +
      '<dl class="dados">' +
      campoDado("Dias pós-parto", String(ind.diasPosParto), true) +
      "<div><dt>Janela ideal</dt><dd>" + valorJanela + "</dd></div>" +
      "<div><dt>" + esc(iep.rotulo) + "</dt><dd>" + valorIep + "</dd></div>" +
      "</dl>" +
      '<p class="nota">' + esc(NOTA_INDICADORES) + "</p></section>"
    );
  }

  function htmlResumoRepro(animais, hoje) {
    var r = C.resumoIndicadores(animais, hoje);
    if (!r.vacas) return "";
    var partes = [r.prenheDentro + " dentro da meta"];
    if (r.prenheFora) partes.push(r.prenheFora + " fora da meta");
    if (r.naJanela) partes.push(r.naJanela + " na janela");
    if (r.aguardando) partes.push(r.aguardando + " aguardando janela");
    if (r.passou) partes.push(r.passou + " com a janela passada");
    partes.push(r.iepReal ? r.iepReal + " com IEP real" : "nenhum IEP real");
    return (
      '<article class="metrica" data-testid="meta-prenhez"><p class="rotulo">Prenhez na meta</p>' +
      '<p class="numero">' + r.prenheDentro + "<small>/" + r.vacas + "</small></p>" +
      '<p class="sub">' + esc(partes.join(" · ")) + "</p>" +
      '<p class="nota">Janela do 45º ao 81º dia pós-parto. Meta: concepção até o dia 81, para um parto em 365 dias.</p></article>'
    );
  }

  function htmlLinhaDl(animal, hoje) {
    var dl = C.diasEmLactacao(animal, hoje);
    if (!dl) return "";
    if (dl.tipo === "seca") return '<p class="dl">Seca</p>';
    if (dl.tipo === "sem-data") return '<p class="dl" data-testid="dl-card">D.L — informar data do parto</p>';
    var texto = "D.L " + dl.dias + (dl.dias === 1 ? " dia" : " dias");
    return '<p class="dl" data-testid="dl-card">' + esc(texto) + "</p>";
  }

  function htmlStatDl(animal) {
    var dl = C.diasEmLactacao(animal, new Date());
    if (dl && dl.tipo === "lactacao") {
      return '<div data-testid="dl-grafico"><span>D.L</span><strong>' + esc(String(dl.dias)) + "</strong> dias</div>";
    }
    if (dl && dl.tipo === "seca") return '<div><span>D.L</span><strong>Seca</strong></div>';
    if (dl && dl.tipo === "sem-data") return '<div><span>D.L</span><strong>—</strong></div>';
    return "<div><span>Pesagens</span><strong>" + esc(String((animal.leite && animal.leite.pesagens || []).length)) + "</strong></div>";
  }

  function notaLactacao(animal, leite) {
    var dl = C.diasEmLactacao(animal, new Date());
    var parto = leite && leite.dataParto ? " Parto desta lactação: " + C.formatarData(leite.dataParto) + "." : "";
    if (dl && dl.tipo === "lactacao") {
      return "D.L " + dl.dias + " dias, de hoje até o parto." + parto +
        " Os pontos são as pesagens já lançadas, em kg/dia.";
    }
    if (dl && dl.tipo === "sem-data") {
      return "D.L — informar data do parto." + parto;
    }
    if (dl && dl.tipo === "seca") return "Vaca seca: sem dias em lactação." + parto;
    return "Pesagens lançadas, em kg/dia." + parto;
  }

  function htmlProducaoRebanho(animais, hoje) {
    var rebanho = C.producaoRebanho(animais, hoje);
    var numero = rebanho ? esc(numeroPt(rebanho.kg)) + "<small>kg</small>" : traco();
    var sub = rebanho
      ? "Estimativa do rebanho em lactação: média de cada vaca × D.L · " + rebanho.n + (rebanho.n === 1 ? " vaca" : " vacas")
      : "Sem estimativa: nenhuma vaca em lactação com pesagem e data de parto";
    return '<article class="metrica" data-testid="producao-rebanho"><p class="rotulo">Produção acumulada</p>' +
      '<p class="numero">' + numero + "</p><p class=\"sub\">" + esc(sub) + "</p></article>";
  }

  function htmlLactacao(animal) {
    var dl = C.diasEmLactacao(animal, new Date());
    if (!dl) return "";
    var numero = "—";
    var sub = "informar data do parto";
    if (dl.tipo === "seca") {
      numero = "Seca";
      sub = "Sem lactação em curso";
    } else if (dl.tipo === "lactacao") {
      numero = esc(String(dl.dias)) + "<small>" + (dl.dias === 1 ? "dia" : "dias") + "</small>";
      sub = "desde o parto em " + C.formatarData(dl.dataParto);
    }
    var acum = C.producaoAcumulada(animal, new Date());
    var cardAcum;
    if (dl.tipo === "seca") {
      cardAcum = '<article class="metrica"><p class="rotulo">Produção acumulada</p><p class="numero">—</p><p class="sub">Vaca seca, sem estimativa</p></article>';
    } else if (!acum) {
      cardAcum = '<article class="metrica" data-testid="producao-acumulada"><p class="rotulo">Produção acumulada</p><p class="numero">—</p><p class="sub">Estimativa indisponível sem pesagem ou sem data de parto</p></article>';
    } else {
      var conta = textoCalculoLeite(animal, new Date());
      cardAcum = '<article class="metrica" data-testid="producao-acumulada"><p class="rotulo">Produção acumulada</p>' +
        '<p class="numero">' + esc(numeroPt(acum.kg)) + "<small>kg</small></p>" +
        '<p class="sub">' + esc(conta && conta.acumulada ? conta.acumulada : "Estimativa arredondada") + "</p></article>";
    }
    var contaTopo = textoCalculoLeite(animal, new Date());
    var linhaUltima = contaTopo
      ? '<p class="dl" data-testid="ultima-pesagem">' + esc(contaTopo.ultima) + "</p>"
      : "";
    var formula = contaTopo
      ? '<p class="nota" data-testid="formula-leite">' + esc(contaTopo.media) +
        (contaTopo.acumulada ? " " + esc(contaTopo.acumulada) + "." : "") + "</p>"
      : "";
    return linhaUltima + '<section class="metricas" data-testid="lactacao">' +
      '<article class="metrica" data-testid="dias-lactacao"><p class="rotulo">Dias em lactação (D.L)</p>' +
      '<p class="numero">' + numero + "</p><p class=\"sub\">" + esc(sub) + "</p></article>" +
      cardAcum + "</section>" + formula;
  }

  function notaSemData(n) {
    if (!n) return "";
    var texto = n === 1
      ? "1 pesagem sem data não entra no gráfico"
      : n + " pesagens sem data não entram no gráfico";
    return '<p class="nota-curva">' + esc(texto) + "</p>";
  }

  function htmlCurva(animal, grande) {
    if (!animal || animal.grupo !== "vacas") return "";
    var curva = C.pontosCurva(animal);
    var classe = "curva" + (grande ? " curva-grande" : "");
    if (!curva || curva.tipo !== "curva") {
      return '<div class="' + classe + '" data-testid="curva">' +
        '<p class="em-aberto-curva">em aberto</p>' +
        notaSemData(curva && curva.semData) +
        "</div>";
    }
    var largura = grande ? 520 : 280;
    var altura = grande ? 210 : 128;
    var margem = { esq: grande ? 36 : 28, dir: 10, topo: grande ? 28 : 22, baixo: grande ? 26 : 20 };
    var internoW = largura - margem.esq - margem.dir;
    var internoH = altura - margem.topo - margem.baixo;
    var pontos = curva.pontos;
    var minX = pontos[0].dl;
    var maxX = pontos[0].dl;
    var maxY = pontos[0].kg;
    for (var i = 1; i < pontos.length; i += 1) {
      if (pontos[i].dl < minX) minX = pontos[i].dl;
      if (pontos[i].dl > maxX) maxX = pontos[i].dl;
      if (pontos[i].kg > maxY) maxY = pontos[i].kg;
    }
    if (maxX === minX) maxX = minX + 1;
    if (maxY <= 0) maxY = 1;
    function xDe(dl) {
      return margem.esq + ((dl - minX) / (maxX - minX)) * internoW;
    }
    function yDe(kg) {
      return margem.topo + internoH - (kg / maxY) * internoH;
    }
    var coords = pontos.map(function (p) {
      return { x: xDe(p.dl), y: yDe(p.kg), dl: p.dl, kg: p.kg };
    });
    var linha = coords.map(function (p, indice) {
      return (indice ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1);
    }).join(" ");
    var pico = coords[curva.pico];
    var ultima = coords[curva.ultima];
    var mesmo = curva.pico === curva.ultima;
    var rotulo = "pico " + numeroPt(pico.kg) + " kg · D.L " + pico.dl;
    var textoX = Math.max(margem.esq, Math.min(pico.x - 8, largura - margem.dir - rotulo.length * 4.6));
    var textoY = Math.max(12, pico.y - 8);
    var marcas = coords.map(function (p, indice) {
      if (indice === curva.pico) return "";
      var atual = indice === curva.ultima;
      return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (atual ? "3.4" : "2.2") +
        '" fill="' + (atual ? "#fff" : "#e09a62") + '" stroke="' + (atual ? "#1c1c1c" : "#d9844a") + '" stroke-width="1.4"/>';
    }).join("");
    var picoMarca = '<circle cx="' + pico.x.toFixed(1) + '" cy="' + pico.y.toFixed(1) + '" r="4.5" fill="#c56d32"/>' +
      (mesmo ? '<circle cx="' + pico.x.toFixed(1) + '" cy="' + pico.y.toFixed(1) + '" r="7" fill="none" stroke="#1c1c1c" stroke-width="1.2"/>' : "");
    return '<div class="' + classe + '" data-testid="curva">' +
      '<svg viewBox="0 0 ' + largura + " " + altura + '" role="img" aria-label="Curva de lactação de ' + esc(animal.nome) + '">' +
      '<line x1="' + margem.esq + '" y1="' + (margem.topo + internoH) + '" x2="' + (largura - margem.dir) + '" y2="' + (margem.topo + internoH) + '" stroke="#efeae4" stroke-width="1"/>' +
      '<line x1="' + margem.esq + '" y1="' + margem.topo + '" x2="' + margem.esq + '" y2="' + (margem.topo + internoH) + '" stroke="#efeae4" stroke-width="1"/>' +
      '<text x="' + (margem.esq - 4) + '" y="' + (margem.topo + 4) + '" text-anchor="end" font-family="Outfit, sans-serif" font-size="9" fill="#8d8882">' + numeroPt(maxY) + "</text>" +
      '<text x="' + (margem.esq - 4) + '" y="' + (margem.topo + internoH) + '" text-anchor="end" font-family="Outfit, sans-serif" font-size="9" fill="#8d8882">0</text>' +
      '<text x="' + margem.esq + '" y="' + (altura - 6) + '" font-family="Outfit, sans-serif" font-size="9" fill="#8d8882">D.L ' + minX + "</text>" +
      '<text x="' + (largura - margem.dir) + '" y="' + (altura - 6) + '" text-anchor="end" font-family="Outfit, sans-serif" font-size="9" fill="#8d8882">D.L ' + maxX + "</text>" +
      '<text x="4" y="11" font-family="Outfit, sans-serif" font-size="9" fill="#8d8882">kg</text>' +
      '<path d="' + linha + '" fill="none" stroke="#d9844a" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>' +
      marcas + picoMarca +
      '<text x="' + textoX.toFixed(1) + '" y="' + textoY.toFixed(1) + '" font-family="Outfit, sans-serif" font-size="10" fill="#c56d32">' + esc(rotulo) + "</text>" +
      "</svg>" + notaSemData(curva.semData) + "</div>";
  }

  function htmlGrafico(animal) {
    var leite = animal.leite;
    var pesagens = leite && leite.pesagens ? C.ordenarPesagens(leite.pesagens) : [];
    if (!pesagens.length) {
      if (animal.grupo !== "vacas") return "";
      return (
        '<section class="painel" data-testid="leite-vazio">' +
        "<h3>Produção de leite</h3>" +
        htmlCurva(animal, true) +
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
    var yMedia = yDe(resumo.media);

    var grades = "";
    for (var marca = 0; marca <= topo; marca += passo) {
      var y = yDe(marca);
      grades += '<line x1="' + margem.esq + '" y1="' + y + '" x2="' + (largura - margem.dir) + '" y2="' + y + '" stroke="#efeae4" stroke-width="1"/>';
      grades += '<text x="' + (margem.esq - 8) + '" y="' + (y + 5) + '" text-anchor="end" font-size="15" fill="#8d8882">' + marca + "</text>";
    }
    var eixoX = pontos.map(function (p) {
      return '<text x="' + p.x + '" y="' + (altura - 10) + '" text-anchor="middle" font-size="15" fill="#8d8882">' + p.mes + "</text>";
    }).join("");
    var marcasPico = pontos.map(function (p) {
      var pico = p.kg === resumo.pico;
      var raio = pico ? 4.5 : 3.2;
      return '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + raio + '" fill="' + (pico ? "#c56d32" : "#d9844a") + '"/>';
    }).join("");
    var barras = pontos.map(function (p) {
      var base = margem.topo + internoH;
      var alturaBarra = Math.max(0, base - p.y);
      var larguraBarra = Math.min(4.5, internoW / Math.max(pesagens.length * 3.4, 1));
      return '<rect x="' + (p.x - larguraBarra / 2).toFixed(1) + '" y="' + p.y.toFixed(1) + '" width="' +
        larguraBarra.toFixed(1) + '" height="' + alturaBarra.toFixed(1) + '" rx="3" fill="#f0c7a6"></rect>';
    }).join("");

    var linhasTabela = pesagens.map(function (p) {
      var pico = p.kgDia === resumo.pico;
      return '<tr' + (pico ? ' class="pico"' : "") + "><td>Pesagem " + esc(p.mes) + "</td><td>" +
        esc(numeroPt(p.kgDia)) + (pico ? " · pico" : "") + "</td></tr>";
    }).join("");

    return (
      '<section class="painel" data-testid="grafico-leite">' +
      "<h3>Produção de leite</h3>" +
      htmlCurva(animal, true) +
      '<p class="nota">' + esc(notaLactacao(animal, leite)) + "</p>" +
      '<div class="stats">' +
      "<div><span>Pico</span><strong>" + esc(numeroPt(resumo.pico)) + "</strong> kg/dia</div>" +
      "<div><span>Média</span><strong>" + esc(numeroPt(resumo.media)) + "</strong> kg/dia</div>" +
      htmlStatDl(animal) +
      "</div>" +
      '<div class="grafico-caixa"><svg viewBox="0 0 ' + largura + " " + altura + '" role="img" aria-label="Gráfico de produção de leite de ' + esc(animal.nome) + '">' +
      grades +
      barras +
      '<path d="' + linha + '" fill="none" stroke="#d9844a" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"></path>' +
      '<line x1="' + margem.esq + '" y1="' + yMedia + '" x2="' + (largura - margem.dir) + '" y2="' + yMedia + '" stroke="#c4b8aa" stroke-width="1" stroke-dasharray="4 4"/>' +
      marcasPico + eixoX +
      "</svg></div>" +
      '<p class="legenda"><span><i class="amostra"></i>Produção</span><span><i class="amostra media"></i>Média das pesagens</span></p>' +
      '<table class="tabela-leite"><caption>Pesagens de ' + esc(animal.nome) + ". O tempo de lactação está em D.L, não em meses.</caption><thead><tr><th scope=\"col\">Pesagem</th><th scope=\"col\">kg/dia</th></tr></thead><tbody>" +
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

  function aberto(valor) {
    return emBranco(valor) ? "em aberto" : String(valor);
  }

  function linhasGenealogiaPdf(animal) {
    var g = animal.genealogia || {};
    var catalogo = (caderno && caderno.touros) || {};
    var touro = g.touro && catalogo[g.touro] ? catalogo[g.touro] : null;
    var mae = pessoaMae(g.mae);
    function conhecido(pessoa) {
      var nome = nomeRegistro(pessoa);
      return nome || "não informado";
    }
    var pai = "não informado";
    if (touro && String(touro.nome || "").trim()) {
      var partes = [touro.nome];
      if (!emBranco(touro.raca)) partes.push(touro.raca);
      if (!emBranco(touro.registro)) partes.push("registro " + touro.registro);
      pai = partes.join(" · ");
    }
    return [
      ["Pai", pai],
      ["Mãe", mae ? nomeRegistro(mae) : "não informado"],
      ["Avô paterno", conhecido(touro && touro.pai)],
      ["Avó paterna", conhecido(touro && touro.mae)],
      ["Avô materno", conhecido(g.avoMaterno)],
      ["Avó materna", conhecido(g.avoMaterna)],
    ];
  }

  function linhasLeitePdf(animal, hoje) {
    var conta = textoCalculoLeite(animal, hoje);
    var dl = C.diasEmLactacao(animal, hoje);
    var textoDl = "em aberto";
    if (dl && dl.tipo === "lactacao") textoDl = dl.dias + (dl.dias === 1 ? " dia" : " dias");
    else if (dl && dl.tipo === "seca") textoDl = "Seca";
    if (!conta) {
      return [
        ["Última pesagem", "em aberto"],
        ["Pico", "em aberto"],
        ["Média", "em aberto"],
        ["Produção acumulada", "em aberto"],
        ["Dias em lactação", textoDl],
      ];
    }
    return [
      ["Última pesagem", conta.ultima.replace(/^Última pesagem: /, "")],
      ["Pico", numeroPt(conta.detalhe.pico) + " kg/dia"],
      ["Média", conta.media],
      ["Produção acumulada", conta.acumulada || "em aberto"],
      ["Dias em lactação", textoDl],
    ];
  }

  function linhasReproPdf(animal, hoje) {
    var ind = C.indicadoresRepro(animal, hoje);
    if (!ind || ind.tipo !== "vaca") {
      return [
        ["Último parto", "em aberto"],
        ["Dias pós-parto", "em aberto"],
        ["Janela ideal", "em aberto"],
        ["IA / touro da gestação", "em aberto"],
        ["Previsão de parto", "em aberto"],
        ["Secagem", "em aberto"],
        ["IEP", "em aberto"],
      ];
    }
    var datas = C.datasReprodutivas(animal, hoje);
    var touro = C.touroDaGestacao(animal);
    var janela = textoJanela(ind);
    var iep = textoIep(ind.iep);
    var textoJanelaLinha = janela.datas + " · " + janela.rotulo + (janela.extra ? " · " + janela.extra : "");
    var textoIepLinha = (iep.rotulo === "IEP" ? "" : iep.rotulo + " ") + iep.valor;
    if (iep.extra) textoIepLinha += " (" + iep.extra + ")";
    var touroTexto = "em aberto";
    if (touro) {
      touroTexto = touro.nome + (touro.anotacao ? " (" + touro.anotacao + ")" : "") + " · " + C.formatarData(touro.data);
    }
    return [
      ["Último parto", C.formatarData(ind.ultimoParto) || "em aberto"],
      ["Dias pós-parto", String(ind.diasPosParto)],
      ["Janela ideal", textoJanelaLinha],
      ["IA / touro da gestação", touroTexto],
      ["Previsão de parto", datas ? C.formatarData(C.paraISO(datas.parto)) : "em aberto"],
      ["Secagem", datas ? C.formatarData(C.paraISO(datas.secagem)) : "em aberto"],
      ["IEP", textoIepLinha],
    ];
  }

  function secoesPdf(animal, hoje) {
    return [
      ["Identificação", [
        ["Nome", aberto(animal.nome)],
        ["Brinco", animal.numero == null || animal.numero === "" ? "em aberto" : String(animal.numero)],
        ["Categoria", aberto(animal.categoria)],
        ["Raça", aberto(animal.raca)],
      ]],
      ["Peso", [
        ["Peso", emBranco(animal.pesoKg) ? "em aberto" : numeroPt(animal.pesoKg) + " kg"],
        ["Data da pesagem", animal.dataPesagem ? C.formatarData(animal.dataPesagem) : "em aberto"],
      ]],
      ["Produção de leite", linhasLeitePdf(animal, hoje)],
      ["Reprodução", linhasReproPdf(animal, hoje)],
      ["Genealogia", linhasGenealogiaPdf(animal)],
    ];
  }

  function carregarScript(src) {
    return new Promise(function (resolve, reject) {
      if (window.jspdf && window.jspdf.jsPDF) return resolve(window.jspdf);
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = function () {
        if (window.jspdf && window.jspdf.jsPDF) resolve(window.jspdf);
        else reject(new Error("pdf"));
      };
      s.onerror = function () { reject(new Error("pdf")); };
      document.head.appendChild(s);
    });
  }

  function paraBase64(buffer) {
    var bytes = new Uint8Array(buffer);
    var partes = [];
    var passo = 0x8000;
    for (var i = 0; i < bytes.length; i += passo) {
      partes.push(String.fromCharCode.apply(null, bytes.subarray(i, i + passo)));
    }
    return btoa(partes.join(""));
  }

  function baixarBytes(bytes, nome) {
    var blob = new Blob([bytes], { type: "application/pdf" });
    var url = URL.createObjectURL(blob);
    var ios = /iP(ad|hone|od)/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!ios && typeof document.createElement("a").download === "string") {
      var ancora = document.createElement("a");
      ancora.href = url;
      ancora.download = nome;
      ancora.rel = "noopener";
      document.body.appendChild(ancora);
      ancora.click();
      ancora.remove();
    } else {
      var janela = window.open(url, "_blank", "noopener");
      if (!janela) window.location.href = url;
    }
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
  }

  function recortarFoto(url, posicao) {
    return fetch(url).then(function (resposta) {
      if (!resposta.ok) throw new Error("foto");
      return resposta.blob();
    }).then(function (blob) {
      return createImageBitmap(blob);
    }).then(function (bitmap) {
      var largura = 440;
      var altura = 580;
      var tela = document.createElement("canvas");
      tela.width = largura;
      tela.height = altura;
      var ctx = tela.getContext("2d");
      var escala = Math.max(largura / bitmap.width, altura / bitmap.height);
      var dw = bitmap.width * escala;
      var dh = bitmap.height * escala;
      var fracao = 0.3;
      var casa = /([0-9.]+)\s*%/.exec(posicao || "");
      if (casa) fracao = Math.min(1, Math.max(0, Number(casa[1]) / 100));
      var ox = (largura - dw) / 2;
      var oy = altura * fracao - dh * fracao;
      ctx.drawImage(bitmap, ox, oy, dw, dh);
      return new Promise(function (resolve) {
        tela.toBlob(function (saida) {
          if (!saida) return resolve(null);
          saida.arrayBuffer().then(resolve);
        }, "image/jpeg", 0.86);
      });
    }).catch(function () { return null; });
  }

  function montarPdf(jspdf, fontes, foto, animal, hoje) {
    var JsPDF = jspdf.jsPDF;
    var doc = new JsPDF({ unit: "pt", format: "a4", compress: true });
    doc.addFileToVFS("Outfit-Regular.ttf", paraBase64(fontes.regular));
    doc.addFont("Outfit-Regular.ttf", "Outfit", "normal");
    doc.addFileToVFS("Outfit-Medium.ttf", paraBase64(fontes.medio));
    doc.addFont("Outfit-Medium.ttf", "Outfit", "bold");
    doc.setFont("Outfit", "normal");
    var fazenda = (caderno && caderno.fazenda) || {};
    var donos = nomesResponsaveis(fazenda);
    var donosTexto = donos.length ? donos.join(" e ") : "em aberto";
    var local = emBranco(fazenda.local) ? "em aberto" : fazenda.local;
    var nomeFazenda = emBranco(fazenda.nome) ? marca().nome : fazenda.nome;
    doc.setProperties({ title: "Ficha de " + (animal.nome || "animal"), creator: nomeFazenda });

    var margem = 32;
    var y = 108;
    var fotoLargura = foto ? 118 : 0;
    var fotoAltura = foto ? 156 : 0;
    var fotoTopo = 100;

    doc.setFillColor(248, 244, 239);
    doc.rect(0, 0, 595.28, 84, "F");
    doc.setFillColor(217, 132, 74);
    doc.rect(0, 84, 595.28, 3, "F");
    doc.setTextColor(28, 28, 28);
    doc.setFont("Outfit", "bold");
    doc.setFontSize(16);
    doc.text(nomeFazenda, margem, 36);
    doc.setFont("Outfit", "normal");
    doc.setFontSize(9);
    doc.setTextColor(120, 116, 110);
    doc.text(local + "  ·  " + donosTexto, margem, 54);
    doc.text("Ficha gerada em " + C.formatarData(C.paraISO(hoje)), margem, 68);

    if (foto) {
      doc.addImage("data:image/jpeg;base64," + paraBase64(foto), "JPEG", 595.28 - margem - fotoLargura, fotoTopo, fotoLargura, fotoAltura);
    }

    function aoLado() {
      return !!foto && y < fotoTopo + fotoAltura + 6;
    }
    function larguraUtil() {
      return 595.28 - margem * 2 - (aoLado() ? fotoLargura + 16 : 0);
    }
    function garantir(altura) {
      if (y + altura <= 812) return;
      doc.addPage();
      y = 40;
    }
    function titulo(texto) {
      garantir(26);
      y += 10;
      doc.setFont("Outfit", "bold");
      doc.setFontSize(8);
      doc.setTextColor(180, 96, 42);
      doc.text(texto.toUpperCase(), margem, y);
      y += 4;
      doc.setDrawColor(230, 224, 214);
      doc.setLineWidth(0.4);
      doc.line(margem, y, margem + larguraUtil(), y);
      y += 14;
    }
    function par(rotulo, valor) {
      var larguraValor = Math.max(90, larguraUtil() - 148);
      doc.setFont("Outfit", "normal");
      doc.setFontSize(10);
      var linhas = doc.splitTextToSize(String(valor), larguraValor);
      garantir(linhas.length * 13 + 4);
      doc.setFont("Outfit", "bold");
      doc.setFontSize(9);
      doc.setTextColor(120, 116, 110);
      doc.text(rotulo, margem, y);
      doc.setFont("Outfit", "normal");
      doc.setFontSize(10);
      doc.setTextColor(28, 28, 28);
      linhas.forEach(function (linha, indice) {
        doc.text(linha, margem + 148, y + indice * 13);
      });
      y += linhas.length * 13 + 4;
    }

    secoesPdf(animal, hoje).forEach(function (secao) {
      titulo(secao[0]);
      if (secao[0] === "Identificação" && !foto) par("Foto", "em aberto");
      secao[1].forEach(function (linha) { par(linha[0], linha[1]); });
    });

    garantir(20);
    y += 8;
    doc.setFont("Outfit", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120, 116, 110);
    doc.text("Valores calculados neste aparelho, na data da ficha.", margem, y);
    return doc.output("arraybuffer");
  }

  function gerarPdfDoAnimal(animal, botao) {
    if (botao.disabled) return;
    var rotulo = botao.textContent;
    botao.disabled = true;
    botao.textContent = "Gerando…";
    var hoje = new Date();
    var foto = srcSegura(animal.foto)
      ? recortarFoto(srcSegura(animal.foto), animal.fotoPosicao || "center 30%")
      : Promise.resolve(null);
    Promise.all([
      carregarScript("js/vendor/jspdf.umd.min.js"),
      fetch("fonts/outfit-400.ttf").then(function (r) { if (!r.ok) throw new Error("fonte"); return r.arrayBuffer(); }),
      fetch("fonts/outfit-500.ttf").then(function (r) { if (!r.ok) throw new Error("fonte"); return r.arrayBuffer(); }),
      foto,
    ]).then(function (partes) {
      return montarPdf(partes[0], { regular: partes[1], medio: partes[2] }, partes[3], animal, hoje);
    }).then(function (bytes) {
      var nome = "ficha-" + String(animal.id).replace(/[^a-z0-9-]+/gi, "") + ".pdf";
      baixarBytes(bytes, nome || "ficha.pdf");
    }).catch(function (erro) {
      console.error(erro);
      botao.textContent = "Tentar de novo";
    }).then(function () {
      botao.disabled = false;
      if (botao.textContent === "Gerando…") botao.textContent = rotulo;
    });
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
      '<div class="acoes-ficha">' +
      '<a class="voltar" href="#' + esc(animal.grupo) + '">' + esc(VOLTAR[animal.grupo] || "Voltar") + "</a>" +
      '<button type="button" class="baixar-pdf" data-testid="baixar-pdf" data-baixar-pdf="' + esc(animal.id) + '">Baixar PDF</button>' +
      (editorAtivo ? '<a class="toque toque-discreto" href="#animal/' + encodeURIComponent(animal.id) + '/editar">Editar</a>' : "") +
      "</div>" +
      '<header class="cabeca-ficha">' +
      htmlFoto(animal, "foto-grande") +
      "<div>" +
      '<div class="titulo-animal"><h2>' + esc(animal.nome) + "</h2>" +
      (status ? '<span class="' + classePill(status) + '">' + esc(status) + "</span>" : "") +
      "</div>" +
      '<p class="cat-grande">' + esc(animal.categoria || "") + "</p>" +
      contador +
      "</div></header>" +
      htmlLactacao(animal) +
      htmlIndicadoresFicha(animal, hoje) +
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
      htmlAuditoria(animal) +
      "</article>"
    );
  }

  function htmlLista(grupo) {
    var animais = animaisDoGrupo(grupo);
    if (!animais.length) {
      var aba = ABAS.filter(function (item) { return item.id === grupo; })[0];
      return painelVazio("Nenhum animal neste grupo", "Quando houver " + (aba ? aba.nome.toLowerCase() : "animais") + " no caderno, os cartões aparecem aqui.");
    }
    return '<div class="grade">' + animais.map(htmlCartao).join("") + "</div>";
  }

  function contagemAba(id) {
    return animaisDoGrupo(id).length;
  }

  function nomesResponsaveis(fazenda) {
    if (fazenda && Array.isArray(fazenda.responsaveis)) {
      return fazenda.responsaveis.filter(function (nome) { return !emBranco(nome); });
    }
    if (fazenda && !emBranco(fazenda.responsavel)) return [fazenda.responsavel];
    return [];
  }

  function saudacaoDe(agora) {
    var hora = agora.getHours();
    if (hora >= 5 && hora < 12) return "Bom dia";
    if (hora >= 12 && hora < 18) return "Boa tarde";
    return "Boa noite";
  }

  function textoHora(agora) {
    return agora.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  }

  function textoData(agora) {
    var texto = agora.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return texto.charAt(0).toLowerCase() + texto.slice(1);
  }

  function icone(id) {
    var tracos = {
      visao: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/>',
      vacas: '<path d="M7 15c0-3.2 2.2-5.5 5-5.5S17 11.8 17 15v2H7z"/><path d="M8.5 9.5 7 6M15.5 9.5 17 6"/><path d="M9 17.5h6"/>',
      novilhas: '<circle cx="12" cy="8" r="2.4"/><path d="M7 19c.7-3.2 2.4-5 5-5s4.3 1.8 5 5"/>',
      bezerros: '<circle cx="12" cy="9" r="2.2"/><path d="M8 18.5c.6-2.6 2-4 4-4s3.4 1.4 4 4"/>',
      bois: '<path d="M5 10.5 7.2 7l1.6 2.2h6.4L16.8 7 19 10.5"/><path d="M7 12h10v4.2a2.4 2.4 0 0 1-2.4 2.4H9.4A2.4 2.4 0 0 1 7 16.2z"/>',
    };
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (tracos[id] || tracos.visao) + "</svg>";
  }

  function vacasPrenhes(hoje) {
    return (caderno.animais || []).filter(function (animal) {
      return animal.grupo === "vacas" && C.emGestacao(animal, hoje);
    });
  }

  function novilhasPrenhes() {
    return (caderno.animais || []).filter(function (animal) {
      return animal.grupo === "novilhas" && C.emGestacao(animal);
    });
  }

  function proximoParto(hoje) {
    var melhor = null;
    (caderno.animais || []).forEach(function (animal) {
      var datas = C.datasReprodutivas(animal, hoje);
      if (!datas) return;
      if (!melhor || datas.dias < melhor.datas.dias) melhor = { animal: animal, datas: datas };
    });
    return melhor;
  }

  function linhasLeite() {
    return (caderno.animais || []).filter(function (animal) {
      return animal.leite && animal.leite.pesagens && animal.leite.pesagens.length;
    }).map(function (animal) {
      var detalhe = C.detalheLeite(animal, new Date());
      return {
        nome: animal.nome,
        ultima: detalhe.ultima.kgDia,
        pico: detalhe.pico,
        media: detalhe.media,
      };
    });
  }

  function somaLeite(linhas, campo) {
    var total = 0;
    for (var i = 0; i < linhas.length; i += 1) total += Number(linhas[i][campo]);
    return total;
  }

  function htmlBarrasLeite(linhas) {
    if (!linhas.length) return "";
    var maior = 0;
    linhas.forEach(function (linha) { if (linha.ultima > maior) maior = linha.ultima; });
    if (!maior) maior = 1;
    return '<div class="barras-finas" aria-hidden="true">' + linhas.map(function (linha) {
      var altura = Math.max(8, Math.round((linha.ultima / maior) * 100));
      return '<span title="' + esc(linha.nome) + " " + esc(numeroPt(linha.ultima)) + ' kg/dia" style="height:' + altura + '%"></span>';
    }).join("") + "</div>";
  }

  function htmlCartaoLeite() {
    var linhas = linhasLeite();
    var legenda = {
      ultima: "soma das últimas pesagens de cada vaca",
      pico: "soma dos picos de cada vaca",
      media: "soma das médias de cada vaca",
    };
    var campo = modoLeite === "pico" || modoLeite === "media" ? modoLeite : "ultima";
    var botoes = ["ultima", "pico", "media"].map(function (modo) {
      var nome = modo === "ultima" ? "Última" : modo === "pico" ? "Pico" : "Média";
      return '<button type="button" class="interruptor" data-leite="' + modo + '" aria-pressed="' +
        (campo === modo ? "true" : "false") + '"><span>' + nome + "</span></button>";
    }).join("");
    var numero = linhas.length
      ? esc(numeroPt(somaLeite(linhas, campo))) + '<small>kg/dia</small>'
      : traco();
    var conta = linhas.map(function (linha) {
      return linha.nome + " " + numeroPt(linha[campo]);
    }).join(" + ");
    var soma = linhas.length ? numeroPt(somaLeite(linhas, campo)) : "";
    var explicacao = linhas.length
      ? legenda[campo] + ": " + conta + " = " + soma
      : "Nenhuma pesagem de leite lançada";
    return (
      '<article class="metrica" id="cartao-leite" data-testid="leite-rebanho">' +
      '<div class="metrica-topo"><p class="rotulo">Leite</p><div class="interruptores" role="group" aria-label="Como somar o leite">' +
      botoes + "</div></div>" +
      '<p class="numero">' + numero + "</p>" +
      '<p class="sub" data-testid="conta-rebanho">' + esc(explicacao) + "</p>" +
      htmlBarrasLeite(linhas) +
      "</article>"
    );
  }

  function htmlMetricas() {
    var hoje = new Date();
    var animais = caderno.animais || [];
    var prenhes = vacasPrenhes(hoje);
    var novilhas = novilhasPrenhes();
    var proximo = proximoParto(hoje);
    var pesos = animais.filter(function (animal) { return typeof animal.pesoKg === "number"; });
    var somaPeso = 0;
    pesos.forEach(function (animal) { somaPeso += animal.pesoKg; });
    var mediaPeso = pesos.length ? somaPeso / pesos.length : null;
    var chipNovilha = novilhas.length
      ? '<span class="chip chip-ok">' + novilhas.length + (novilhas.length === 1 ? " novilha" : " novilhas") + "</span>"
      : "";
    var partoNumero = traco();
    var partoSub = "Nenhuma gestação com previsão";
    if (proximo) {
      var dias = proximo.datas.dias;
      var unidade = dias === 1 ? "dia" : "dias";
      partoNumero = (dias < 0 ? esc(String(Math.abs(dias))) : esc(String(dias))) + "<small>" + unidade + "</small>";
      if (dias === 0) partoNumero = "Hoje";
      partoSub = esc(proximo.animal.nome) + " · " + esc(C.formatarData(C.paraISO(proximo.datas.parto)));
    }
    return (
      '<section class="metricas" aria-label="Resumo do rebanho">' +
      '<article class="metrica" data-testid="total-animais"><p class="rotulo">Animais</p>' +
      '<p class="numero">' + animais.length + "</p>" +
      '<p class="sub">lançados no caderno</p></article>' +
      '<article class="metrica" data-testid="vacas-prenhes"><div class="metrica-topo"><p class="rotulo">Vacas prenhes</p>' +
      chipNovilha + "</div>" +
      '<p class="numero">' + prenhes.length + "</p>" +
      '<p class="sub">com gestação em andamento</p></article>' +
      htmlCartaoLeite() +
      '<article class="metrica metrica-parto" data-testid="proximo-parto"><p class="rotulo">Próximo parto</p>' +
      '<p class="numero">' + partoNumero + "</p>" +
      '<p class="sub">' + partoSub + "</p></article>" +
      '<article class="metrica" data-testid="peso-medio"><p class="rotulo">Peso médio</p>' +
      '<p class="numero">' + (mediaPeso == null ? traco() : esc(numeroPt(mediaPeso)) + "<small>kg</small>") + "</p>" +
      '<p class="sub">média dos ' + pesos.length + " pesos lançados</p></article>" +
      htmlProducaoRebanho(animais, hoje) +
      htmlResumoRepro(animais, hoje) +
      "</section>"
    );
  }

  function tituloSecao(atual) {
    if (atual.tipo === "animal") return "Ficha";
    if (atual.tipo === "lancar") return "Lançamento";
    if (atual.tipo === "novo") return "Novo animal";
    if (atual.tipo === "editar") return "Editar";
    var item = NAV.filter(function (nav) { return nav.id === atual.grupo; })[0];
    return item ? item.nome : "Visão geral";
  }

  function navEstaAtiva(id, atual, animal) {
    if (atual.tipo === "lista") return atual.grupo === id;
    if (atual.tipo === "animal" && animal) return animal.grupo === id;
    return false;
  }

  function htmlNavegacao(atual, animal) {
    return '<nav class="nav-icone" aria-label="Seções">' + NAV.map(function (item) {
      var ativa = navEstaAtiva(item.id, atual, animal);
      return '<a href="#' + item.id + '" title="' + esc(item.nome) + '"' +
        (ativa ? ' aria-current="page"' : "") + ">" + icone(item.id) +
        '<span class="sr-only">' + esc(item.nome) + "</span></a>";
    }).join("") + "</nav>";
  }

  function textoSelo(atual, animal) {
    if (atual.tipo === "lancar") return "";
    if (atual.tipo === "animal" && animal) {
      return C.statusReprodutivo(animal, new Date()) || animal.categoria || "";
    }
    if (atual.grupo === "visao") {
      var n = vacasPrenhes(new Date()).length;
      return n + (n === 1 ? " vaca prenhe" : " vacas prenhes");
    }
    var quantidade = contagemAba(atual.grupo);
    if (quantidade == null) return "";
    return quantidade + (quantidade === 1 ? " lançado" : " lançados");
  }

  function htmlCorpo(atual) {
    if (atual.tipo === "lancar") return { animal: null, html: htmlLancamento() };
    if (atual.tipo === "novo" || atual.tipo === "editar") return { animal: null, html: htmlCadastro(atual) };
    if (atual.tipo === "animal") {
      var animal = (caderno.animais || []).filter(function (item) { return item.id === atual.id; })[0];
      if (!animal) {
        return {
          animal: null,
          html: painelVazio("Animal não encontrado", "Esse identificador não está no caderno.") +
            '<p><a class="voltar" href="#visao">Ver o rebanho</a></p>',
        };
      }
      return { animal: animal, html: htmlDetalhe(animal) };
    }
    if (atual.grupo === "visao") {
      var cartoes = (caderno.animais || []).map(htmlCartao).join("");
      return {
        animal: null,
        html: window.CadernoHoje.htmlHoje(C, caderno.animais || [], new Date()) + htmlMetricas() + '<h2 class="titulo-lista">Animais</h2><div class="grade">' + cartoes + "</div>",
      };
    }
    return { animal: null, html: htmlLista(atual.grupo) };
  }

  function htmlEntrada(aviso) {
    var m = marca();
    return '<section class="entrada" data-testid="entrada" style="' + estiloFundo(m.fundo) + '">' +
      '<div class="entrada-card">' +
      "<h1>" + esc(m.nome) + "</h1>" +
      (m.frase ? "<p class=\"entrada-frase\">" + esc(m.frase) + "</p>" : "") +
      '<form class="entrar-form" data-form-entrar>' +
      '<label for="entrar-email">E-mail</label>' +
      '<input id="entrar-email" class="toque" type="email" autocomplete="email" required>' +
      '<button type="submit" class="toque toque-salvar" data-entrar>Entrar</button>' +
      (aviso ? '<p role="status">' + esc(aviso) + "</p>" : "") +
      "</form>" +
      '<p class="entrada-dono">Proprietário: ' + esc(m.proprietario) + "</p>" +
      "</div></section>";
  }

  function desenharEntrada() {
    document.title = marca().nome;
    app.classList.remove("carregando");
    document.body.classList.remove("modo-edicao");
    app.innerHTML = htmlEntrada(entrarAviso);
  }

  function desenharNegado() {
    document.title = marca().nome;
    app.classList.remove("carregando");
    document.body.classList.remove("modo-edicao");
    app.innerHTML = '<section class="entrada" data-testid="acesso-negado" style="' + estiloFundo(marca().fundo) + '">' +
      '<div class="entrada-card"><h1>' + esc(marca().nome) + "</h1>" +
      '<p class="aviso-lancamento" role="status">Acesso ainda não liberado</p>' +
      '<button type="button" class="toque" data-sair>Sair</button></div></section>';
  }

  function render() {
    if (!sessao) {
      desenharEntrada();
      return;
    }
    if (acesso === "negado") {
      desenharNegado();
      return;
    }
    if (!caderno) {
      app.classList.remove("carregando");
      app.innerHTML = '<p class="entrada-espera">Abrindo o caderno…</p>';
      return;
    }
    var fazenda = caderno.fazenda || {};
    var nome = fazenda.nome || marca().nome;
    var local = fazenda.local || "";
    var donos = nomesResponsaveis(fazenda);
    var atual = rota();
    var corpo = htmlCorpo(atual);
    var agora = new Date();
    document.title = (corpo.animal ? corpo.animal.nome + " · " : "") + nome + (local ? " · " + local : "");
    var selo = textoSelo(atual, corpo.animal);
    app.classList.remove("carregando");
    document.body.classList.toggle("modo-edicao", !!editorAtivo);
    app.innerHTML =
      '<div class="palco">' +
      (editorAtivo ? '<div class="barra-edicao" data-testid="modo-edicao">Modo edição</div>' : "") +
      '<div class="moldura">' +
      '<aside class="coluna">' +
      '<p class="relogio" id="relogio" data-testid="relogio">' + esc(textoHora(agora)) + "</p>" +
      '<p class="saudacao" id="saudacao" data-testid="saudacao">' + esc(saudacaoDe(agora)) + "</p>" +
      '<p class="data-hoje" id="data-hoje" data-testid="data-hoje">' + esc(textoData(agora)) + "</p>" +
      '<p class="nome-fazenda">' + esc(nome) + "</p>" +
      (local ? '<p class="local-fazenda">' + esc(local) + "</p>" : "") +
      (donos.length
        ? '<p class="papel-donos">Proprietário</p><p class="donos" data-testid="proprietarios">' +
          donos.map(esc).join("<br>") + "</p>"
        : "") +
      "<h1 class=\"secao\">" + esc(tituloSecao(atual)) + "</h1>" +
      (selo ? '<p class="selo-estado"><span class="ponto" aria-hidden="true"></span>' + esc(selo) + "</p>" : "") +
      contatoHtml(fazenda.contato).replace('class="contato"', 'class="contato-fino"') +
      htmlEstadoPlanilha() +
      "</aside>" +
      htmlNavegacao(atual, corpo.animal) +
      '<main class="conteudo entrando" data-pronto="1">' + corpo.html + "</main>" +
      htmlRodape() +
      "</div></div>";
    preencherAuditoria();
    var corrente = app.querySelector('.nav-icone a[aria-current="page"]');
    if (corrente && corrente.scrollIntoView) {
      corrente.scrollIntoView({ inline: "center", block: "nearest" });
    }
    marcarAlvosRevelar();
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        promoverRevelar();
      });
    });
  }

  function movimentoReduzido() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function duracaoMs(nome, fallback) {
    var bruto = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
    var numero = parseFloat(bruto);
    if (!Number.isFinite(numero)) return fallback;
    return bruto.indexOf("ms") === -1 ? numero * 1000 : numero;
  }

  var observadorRevelar = null;

  function revelarLigado() {
    return document.documentElement.classList.contains("js-revelar");
  }

  function marcarAlvosRevelar() {
    if (!revelarLigado()) return;
    var grupos = app.querySelectorAll(".metricas, .grade, .ficha");
    grupos.forEach(function (grupo) {
      var indice = 0;
      Array.prototype.forEach.call(grupo.children, function (filho) {
        if (!filho.matches(".metrica, .cartao, .cabeca-ficha, .painel, .observacoes, .arvore-bloco")) return;
        filho.classList.add("revelar", "aguardando");
        filho.style.setProperty("--revelar-i", String(indice));
        indice += 1;
      });
    });
    app.querySelectorAll(".tabela-leite, .conteudo > .vazio").forEach(function (el, indice) {
      el.classList.add("revelar", "aguardando");
      if (!el.style.getPropertyValue("--revelar-i")) {
        el.style.setProperty("--revelar-i", String(indice));
      }
    });
  }

  function promoverRevelar() {
    if (!revelarLigado()) return;
    if (observadorRevelar) observadorRevelar.disconnect();
    observadorRevelar = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (!entrada.isIntersecting) return;
        mostrarRevelar(entrada.target);
        observadorRevelar.unobserve(entrada.target);
      });
    }, { root: null, rootMargin: "0px 0px -32px 0px", threshold: 0.08 });

    var altura = window.innerHeight || document.documentElement.clientHeight;
    app.querySelectorAll(".revelar.aguardando:not(.visivel)").forEach(function (el) {
      var topo = el.getBoundingClientRect().top;
      if (topo < altura - 24) mostrarRevelar(el);
      else observadorRevelar.observe(el);
    });
  }

  function mostrarRevelar(el) {
    el.classList.add("visivel");
    var indice = parseInt(el.style.getPropertyValue("--revelar-i"), 10) || 0;
    var espera = duracaoMs("--dur-entrar", 320) + indice * duracaoMs("--revelar-passo", 40) + 70;
    window.setTimeout(function () {
      el.classList.remove("aguardando");
    }, espera);
  }

  function trocarVista() {
    var main = document.querySelector(".conteudo");
    if (!main || movimentoReduzido()) {
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (main.classList.contains("saindo")) return;
    main.classList.remove("entrando");
    window.requestAnimationFrame(function () {
      main.classList.add("saindo");
      window.setTimeout(function () {
        render();
        window.scrollTo(0, 0);
      }, duracaoMs("--dur-rapida", 180));
    });
  }

  function atualizarRelogio() {
    var agora = new Date();
    var relogio = document.getElementById("relogio");
    var saudacao = document.getElementById("saudacao");
    var dataHoje = document.getElementById("data-hoje");
    if (relogio) relogio.textContent = textoHora(agora);
    if (saudacao) saudacao.textContent = saudacaoDe(agora);
    if (dataHoje) dataHoje.textContent = textoData(agora);
  }

  if ("IntersectionObserver" in window && !movimentoReduzido()) {
    document.documentElement.classList.add("js-revelar");
  }

  function armazenamento() {
    try {
      var chave = "caderno-teste";
      window.localStorage.setItem(chave, "1");
      window.localStorage.removeItem(chave);
      return window.localStorage;
    } catch (erro) {
      return F.memoria();
    }
  }

  function textoPendentes() {
    var n = F.contar(armazenamento());
    if (!n) return "";
    return n === 1 ? "1 lançamento pendente" : n + " lançamentos pendentes";
  }

  function htmlRodape() {
    var pendente = textoPendentes();
    var linha = pendente ? '<p class="pendentes" data-testid="fila-pendente">' + esc(pendente) + "</p>" : "";
    var acoes;
    if (sessao && editorAtivo) {
      acoes = '<a class="toque toque-discreto" href="#novo">Novo animal</a>' +
        '<a class="toque toque-discreto" href="#lancar">Lançar</a>' +
        '<button type="button" class="toque toque-discreto" data-sair>Sair</button>';
    } else if (sessao) {
      acoes = '<button type="button" class="toque toque-discreto" data-sair>Sair</button>';
    } else {
      acoes = '<button type="button" class="toque toque-discreto" data-entrar>Entrar</button>';
    }
    var form = "";
    if (entrarAberto && !sessao) {
      form = '<form class="entrar-form" data-form-entrar>' +
        '<label for="entrar-email">E-mail</label>' +
        '<input id="entrar-email" class="toque" type="email" autocomplete="email" required>' +
        '<button type="submit" class="toque">Enviar link</button>' +
        (entrarAviso ? '<p role="status">' + esc(entrarAviso) + "</p>" : "") +
        "</form>";
    }
    return '<footer class="rodape-caderno">' + linha + form + '<div class="rodape-acoes">' + acoes + "</div></footer>";
  }

  function htmlAuditoria(animal) {
    if (!editorAtivo) return "";
    return '<section class="painel" data-testid="auditoria" data-auditoria="' + esc(animal.id) + '">' +
      "<h3>Histórico de mudanças</h3><p class=\"nota\">Carregando…</p></section>";
  }

  function preencherAuditoria() {
    if (!editorAtivo || !supabase) return;
    var caixa = document.querySelector("[data-auditoria]");
    if (!caixa) return;
    var animalId = caixa.getAttribute("data-auditoria");
    Api.lerAuditoria(supabase, animalId).then(function (linhas) {
      if (!caixa.parentNode) return;
      var lista = (linhas || []).map(function (linha) {
        var quando = linha.quando
          ? new Date(linha.quando).toLocaleString("pt-BR", { hourCycle: "h23" })
          : "";
        var acao = linha.acao === "insert" ? "inclusão" : linha.acao === "delete" ? "exclusão" : "alteração";
        return "<li>" + esc(quando) + " · " + esc(acao) + " · conta do editor</li>";
      }).join("");
      caixa.innerHTML = "<h3>Histórico de mudanças</h3>" +
        (lista ? "<ul class=\"historico-mudancas\">" + lista + "</ul>" : '<p class="nota">Nenhuma mudança registrada.</p>');
    }).catch(function () {
      if (caixa.parentNode) {
        caixa.innerHTML = "<h3>Histórico de mudanças</h3><p class=\"nota\">Histórico indisponível.</p>";
      }
    });
  }

  function lerCamposLancamento() {
    var data = document.querySelector("[data-lancar-data]");
    var kg = document.querySelector("[data-lancar-kg]");
    var touro = document.querySelector("[data-lancar-touro]");
    if (data) lancamentoUi.data = data.value;
    if (kg) lancamentoUi.kg = kg.value;
    if (touro) lancamentoUi.touro = touro.value;
  }

  function proximoMes(animalId) {
    var maximo = 0;
    (caderno._eventos || []).forEach(function (evento) {
      if (evento.animal_id === animalId && evento.tipo === "pesagem_leite" && Number(evento.mes) > maximo) {
        maximo = Number(evento.mes);
      }
    });
    return maximo + 1;
  }

  function proximaOrdem(animalId) {
    var maximo = 0;
    (caderno._eventos || []).forEach(function (evento) {
      if (evento.animal_id === animalId && Number(evento.ordem) > maximo) maximo = Number(evento.ordem);
    });
    return maximo + 1;
  }

  function linhaEvento(entrada, existente) {
    var tipo = V.tipoBanco(entrada.tipo);
    var mes = null;
    if (tipo === "pesagem_leite") mes = existente && existente.mes ? existente.mes : proximoMes(entrada.animalId);
    if (tipo === "pesagem_peso") mes = existente && existente.mes ? existente.mes : 1;
    var linha = {
      animal_id: entrada.animalId,
      tipo: tipo,
      data: entrada.data,
      mes: mes,
      kg: tipo === "pesagem_leite" || tipo === "pesagem_peso" ? entrada.kg : null,
      touro: tipo === "ia" ? (entrada.touro || null) : null,
      sexoCria: null,
      anotacao: null,
      rotulo: tipo === "parto" ? "Parto" : tipo === "ia" ? "IA" : tipo === "cio" ? "Cio" : null,
      subtipo: null,
      fonte: null,
      ordem: existente && existente.ordem ? existente.ordem : proximaOrdem(entrada.animalId),
    };
    linha.id = entrada.substituir && existente && existente.id
      ? existente.id
      : window.CadernoAdaptador.idEvento(linha);
    return linha;
  }

  function aplicarNoCaderno(entrada, linha) {
    var animal = (caderno.animais || []).filter(function (item) { return item.id === entrada.animalId; })[0];
    if (!animal) return;
    if (!caderno._eventos) caderno._eventos = [];
    var idx = -1;
    caderno._eventos.forEach(function (evento, indice) {
      if (evento.id === linha.id) idx = indice;
    });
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
      if (!achou) {
        animal.leite.pesagens.push({ mes: linha.mes, kgDia: Number(linha.kg), data: linha.data });
      }
    } else if (linha.tipo === "pesagem_peso") {
      if (!animal.dataPesagem || linha.data >= animal.dataPesagem) {
        animal.pesoKg = Number(linha.kg);
        animal.dataPesagem = linha.data;
      }
    } else if (linha.tipo === "parto" || linha.tipo === "ia" || linha.tipo === "cio") {
      if (!animal.historico) animal.historico = [];
      var historico = animal.historico.filter(function (item) {
        return !(item.tipo === linha.tipo && item.data === linha.data);
      });
      var item = { tipo: linha.tipo, data: linha.data, rotulo: linha.rotulo || "" };
      if (linha.touro) item.touro = linha.touro;
      historico.push(item);
      animal.historico = historico;
      if (linha.tipo === "parto" && animal.leite && !animal.leite.dataParto) animal.leite.dataParto = linha.data;
    }
  }

  function htmlLancamento() {
    if (editorAtivo && !lancamentoUi.data) lancamentoUi.data = V.dataHoje(new Date());
    return window.CadernoLancamento.htmlLancamento({
      editor: editorAtivo,
      animais: (caderno && caderno.animais) || [],
      ui: lancamentoUi,
      pendente: textoPendentes(),
    });
  }

  function htmlCadastro(atual) {
    if (!editorAtivo) {
      return '<section class="lancamento" data-testid="cadastro-animal"><h2>Cadastro</h2><p>Entre para editar.</p></section>';
    }
    var animal = atual.tipo === "editar"
      ? (caderno.animais || []).filter(function (item) { return item.id === atual.id; })[0]
      : null;
    if (atual.tipo === "editar" && !animal) {
      return painelVazio("Animal não encontrado", "Esse identificador não está no caderno.");
    }
    var posicao = 30;
    var casa = animal && /([0-9.]+)\s*%/.exec(animal.fotoPosicao || "");
    if (casa) posicao = Number(casa[1]);
    return window.CadernoCadastro.htmlFormulario(animal, {
      aviso: cadastroUi.aviso,
      confirmar: cadastroUi.confirmar,
      posicao: posicao,
    });
  }

  function eventoExistente(animalId, tipoBanco, data) {
    return (caderno._eventos || []).filter(function (evento) {
      return evento.animal_id === animalId && evento.tipo === tipoBanco && evento.data === data;
    })[0] || null;
  }

  function limparLancamento(aviso) {
    lancamentoUi.animalId = "";
    lancamentoUi.tipo = "";
    lancamentoUi.kg = "";
    lancamentoUi.touro = "";
    lancamentoUi.data = V.dataHoje(new Date());
    lancamentoUi.duplicado = null;
    lancamentoUi.aviso = aviso;
  }

  function salvarLancamento(substituir) {
    if (salvando || !editorAtivo) return;
    lerCamposLancamento();
    var entrada = {
      animalId: lancamentoUi.animalId,
      tipo: lancamentoUi.tipo,
      data: lancamentoUi.data,
      kg: lancamentoUi.kg,
      touro: lancamentoUi.touro,
    };
    var fila = F.pendentes(armazenamento());
    var resultado = V.validarLancamento(entrada, caderno._eventos || [], fila);
    if (!resultado.ok) {
      lancamentoUi.aviso = resultado.mensagens.join(" ");
      lancamentoUi.duplicado = null;
      render();
      return;
    }
    if (resultado.duplicado && !substituir) {
      lancamentoUi.duplicado = resultado.duplicado;
      lancamentoUi.aviso = "";
      render();
      return;
    }
    entrada.kg = resultado.kg;
    entrada.substituir = substituir === true;
    var guardados = armazenamento();
    F.pendentes(guardados).forEach(function (item) {
      if (item.animalId === entrada.animalId && item.tipo === entrada.tipo && item.data === entrada.data) {
        F.retirar(guardados, item.id);
      }
    });
    var existente = eventoExistente(entrada.animalId, resultado.tipoBanco, entrada.data);
    var linha = linhaEvento(entrada, existente);
    salvando = true;
    var enviar = !navigator.onLine
      ? Promise.reject(new Error("offline"))
      : Api.gravarEvento(supabase, linha, substituir && existente ? existente.id : "");
    enviar.then(function () {
      aplicarNoCaderno(entrada, linha);
      salvando = false;
      limparLancamento("Salvo. Pode lançar o próximo.");
      render();
    }).catch(function () {
      F.enfileirar(armazenamento(), {
        animalId: entrada.animalId,
        tipo: entrada.tipo,
        data: entrada.data,
        kg: entrada.kg,
        touro: entrada.touro,
        substituir: substituir === true,
        existenteId: existente ? existente.id : "",
      });
      salvando = false;
      limparLancamento("Guardado neste aparelho. Será enviado quando a conexão voltar.");
      render();
    });
  }

  function salvarAnimalForm(form) {
    if (!editorAtivo || !supabase) return;
    var linha = window.CadernoCadastro.lerFormulario(form);
    var novo = form.getAttribute("data-novo") === "1";
    if (!linha.nome || !linha.id) {
      cadastroUi.aviso = "Informe o nome.";
      render();
      return;
    }
    if (novo && (caderno.animais || []).some(function (animal) { return animal.id === linha.id; })) {
      cadastroUi.aviso = "Já existe um animal com esse identificador.";
      render();
      return;
    }
    if (!navigator.onLine) {
      cadastroUi.aviso = "Sem conexão. O animal não foi salvo.";
      render();
      return;
    }
    Api.salvarAnimal(supabase, linha, novo).then(function () {
      if (novo) {
        caderno.animais.push({
          id: linha.id,
          nome: linha.nome,
          numero: linha.numero,
          grupo: linha.grupo,
          categoria: linha.categoria,
          raca: linha.raca,
          dataCadastro: linha.dataCadastro,
          dataIA: linha.dataIA,
          gestacaoAtual: linha.gestacaoAtual,
          ordemCria: linha.ordemCria,
          observacoes: linha.observacoes,
          pesoKg: null,
          dataPesagem: null,
          leite: null,
          historico: [],
          genealogia: { touro: "", mae: "", avoMaterno: "", avoMaterna: "" },
          foto: "",
        });
      } else {
        var animal = (caderno.animais || []).filter(function (item) { return item.id === linha.id; })[0];
        if (animal) {
          animal.nome = linha.nome;
          animal.numero = linha.numero;
          animal.grupo = linha.grupo;
          animal.categoria = linha.categoria;
          animal.raca = linha.raca;
          animal.dataCadastro = linha.dataCadastro;
          animal.dataIA = linha.dataIA;
          animal.gestacaoAtual = linha.gestacaoAtual;
          animal.ordemCria = linha.ordemCria;
          animal.observacoes = linha.observacoes;
        }
      }
      cadastroUi.aviso = "";
      cadastroUi.confirmar = false;
      location.hash = "animal/" + encodeURIComponent(linha.id);
    }).catch(function () {
      cadastroUi.aviso = "Não foi possível salvar.";
      render();
    });
  }

  function excluirAnimalAtual() {
    var atual = rota();
    if (!editorAtivo || !supabase || atual.tipo !== "editar") return;
    if (!navigator.onLine) {
      cadastroUi.aviso = "Sem conexão. O animal não foi excluído.";
      render();
      return;
    }
    Api.excluirAnimal(supabase, atual.id).then(function () {
      caderno.animais = (caderno.animais || []).filter(function (animal) { return animal.id !== atual.id; });
      cadastroUi.confirmar = false;
      location.hash = "visao";
    }).catch(function () {
      cadastroUi.aviso = "Não foi possível excluir.";
      render();
    });
  }

  function enviarFotoAtual() {
    var atual = rota();
    var input = document.querySelector("[data-foto-arquivo]");
    var posicao = document.querySelector("[data-foto-posicao]");
    var arquivo = input && input.files && input.files[0];
    if (!editorAtivo || !supabase || !arquivo || atual.tipo !== "editar") return;
    if (!navigator.onLine) {
      cadastroUi.aviso = "Sem conexão. A foto não foi enviada.";
      render();
      return;
    }
    var animal = (caderno.animais || []).filter(function (item) { return item.id === atual.id; })[0];
    if (!animal) return;
    var percentual = posicao ? posicao.value : 30;
    window.CadernoFoto.arquivoParaWebp(arquivo, percentual).then(function (blob) {
      var caminho = "animais/" + animal.id + ".webp";
      return Api.enviarFoto(supabase, caminho, blob).then(function () {
        var base = (window.CADERNO_CONFIG.SUPABASE_URL || "").replace(/\/$/, "");
        var canonica = base + "/storage/v1/object/public/fotos/" + caminho;
        var fotoPosicao = window.CadernoFoto.posicaoCss(percentual);
        return Api.urlAssinada(supabase, caminho).then(function (url) {
          return Api.salvarAnimal(supabase, { id: animal.id, foto: canonica, fotoPosicao: fotoPosicao }, false).then(function () {
            animal.foto = url;
            animal.fotoPosicao = fotoPosicao;
            cadastroUi.aviso = "Foto salva.";
            render();
          });
        });
      });
    }).catch(function () {
      cadastroUi.aviso = "Não foi possível enviar a foto.";
      render();
    });
  }

  function enviarPendentes() {
    if (!supabase || !editorAtivo || !navigator.onLine) return Promise.resolve();
    var itens = F.pendentes(armazenamento());
    var cadeia = Promise.resolve();
    itens.forEach(function (item) {
      cadeia = cadeia.then(function () {
        var tipo = V.tipoBanco(item.tipo);
        var existente = item.substituir ? eventoExistente(item.animalId, tipo, item.data) : null;
        if (!existente && item.existenteId) existente = { id: item.existenteId };
        var linha = linhaEvento(item, existente);
        return Api.gravarEvento(supabase, linha, item.substituir ? item.existenteId : "").then(function () {
          aplicarNoCaderno(item, linha);
          F.retirar(armazenamento(), item.id);
        });
      });
    });
    return cadeia.then(function () {
      if (caderno && rota().tipo !== "lancar") render();
    }).catch(function () {});
  }

  var ouvintesProntos = false;

  function iniciar(dados) {
    caderno = dados;
    if (ouvintesProntos) {
      render();
      if (editorAtivo) enviarPendentes();
      return;
    }
    ouvintesProntos = true;
    window.addEventListener("hashchange", function () {
      trocarVista();
    });
    document.addEventListener("keydown", function (evento) {
      if (evento.key !== "Escape" || !caderno) return;
      var atual = rota();
      if (atual.tipo === "animal") {
        var animal = (caderno.animais || []).filter(function (item) { return item.id === atual.id; })[0];
        location.hash = animal ? animal.grupo : "visao";
      }
    });
    document.addEventListener("click", function (evento) {
      var alvo = evento.target.closest ? evento.target : null;
      if (alvo && alvo.closest && (alvo.closest("[data-lancar-animal]") || alvo.closest("[data-lancar-tipo]") || alvo.closest("[data-salvar]") || alvo.closest("[data-substituir]"))) {
        lerCamposLancamento();
      }
      var animalBtn = alvo && alvo.closest ? alvo.closest("[data-lancar-animal]") : null;
      if (animalBtn) {
        lancamentoUi.animalId = animalBtn.getAttribute("data-lancar-animal");
        lancamentoUi.aviso = "";
        lancamentoUi.duplicado = null;
        render();
        return;
      }
      var tipoBtn = alvo && alvo.closest ? alvo.closest("[data-lancar-tipo]") : null;
      if (tipoBtn) {
        lancamentoUi.tipo = tipoBtn.getAttribute("data-lancar-tipo");
        lancamentoUi.aviso = "";
        lancamentoUi.duplicado = null;
        render();
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-salvar]")) {
        salvarLancamento(false);
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-substituir]")) {
        salvarLancamento(true);
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-cancelar-duplicado]")) {
        lancamentoUi.duplicado = null;
        render();
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-entrar]")) {
        entrarAberto = !entrarAberto;
        entrarAviso = "";
        render();
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-sair]")) {
        if (supabase) Api.sair(supabase);
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-pedir-excluir]")) {
        cadastroUi.confirmar = true;
        render();
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-cancelar-excluir]")) {
        cadastroUi.confirmar = false;
        render();
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-confirmar-excluir]")) {
        excluirAnimalAtual();
        return;
      }
      if (alvo && alvo.closest && alvo.closest("[data-enviar-foto]")) {
        enviarFotoAtual();
        return;
      }
      var pdfBotao = evento.target.closest ? evento.target.closest("[data-baixar-pdf]") : null;
      if (pdfBotao) {
        evento.preventDefault();
        var idPdf = pdfBotao.getAttribute("data-baixar-pdf");
        var animalPdf = (caderno.animais || []).filter(function (item) { return item.id === idPdf; })[0];
        if (animalPdf) gerarPdfDoAnimal(animalPdf, pdfBotao);
        return;
      }
      var botao = evento.target.closest ? evento.target.closest("[data-leite]") : null;
      if (!botao) return;
      evento.preventDefault();
      modoLeite = botao.getAttribute("data-leite") || "ultima";
      var cartao = document.getElementById("cartao-leite");
      if (cartao) {
        cartao.outerHTML = htmlCartaoLeite();
        var novo = document.getElementById("cartao-leite");
        if (novo) novo.classList.add("revelar", "visivel");
      }
    });
    document.addEventListener("submit", function (evento) {
      var formAnimal = evento.target && evento.target.closest ? evento.target.closest("[data-form-animal]") : null;
      if (formAnimal) {
        evento.preventDefault();
        salvarAnimalForm(formAnimal);
        return;
      }
      var form = evento.target && evento.target.closest ? evento.target.closest("[data-form-entrar]") : null;
      if (!form) return;
      evento.preventDefault();
      var campo = form.querySelector("input");
      var email = campo ? campo.value.trim() : "";
      if (!email || !supabase) {
        entrarAviso = "Não foi possível enviar o link agora.";
        render();
        return;
      }
      entrarAviso = "Enviando…";
      render();
      Api.enviarLink(supabase, email, location.origin + location.pathname).then(function () {
        entrarAviso = "Confira seu e-mail e abra o link neste aparelho";
        render();
      }).catch(function () {
        entrarAviso = "Não foi possível enviar o link.";
        render();
      });
    });
    window.addEventListener("online", function () { enviarPendentes(); });
    render();
    atualizarRelogio();
    window.setInterval(atualizarRelogio, 1000);
    if (editorAtivo) enviarPendentes();
  }

  var geracaoAcesso = 0;

  function liberar(nova) {
    var minha = ++geracaoAcesso;
    sessao = nova || null;
    if (!sessao) {
      editorAtivo = false;
      acesso = null;
      caderno = null;
      entrarAberto = false;
      desenharEntrada();
      return;
    }
    Api.papelDe(supabase).then(function (papel) {
      if (minha !== geracaoAcesso) return;
      acesso = papel;
      editorAtivo = papel === "editor";
      if (papel === "negado") {
        caderno = null;
        desenharNegado();
        return;
      }
      return Api.carregarCaderno(supabase, window.CadernoAdaptador).then(function (dados) {
        if (minha !== geracaoAcesso) return;
        iniciar(dados);
        if (editorAtivo) enviarPendentes();
      });
    }).catch(function () {
      if (minha !== geracaoAcesso) return;
      acesso = "negado";
      desenharNegado();
    });
  }

  function abrirCaderno() {
    document.title = marca().nome;
    if (!ouvintesProntos) iniciar(null);
    var cfg = window.CADERNO_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.ANON_KEY) {
      try {
        supabase = Api.criarCliente(cfg.SUPABASE_URL, cfg.ANON_KEY);
      } catch (erro) {
        supabase = null;
      }
    }
    if (!supabase) {
      desenharEntrada();
      return;
    }
    supabase.auth.onAuthStateChange(function (_evento, nova) {
      liberar(nova);
    });
    supabase.auth.getSession().catch(function () {
      return { data: {} };
    }).then(function (resultado) {
      if (sessao) return;
      liberar(resultado.data && resultado.data.session);
    });
  }

  abrirCaderno();
