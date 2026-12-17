(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CadernoHoje = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function esc(valor) {
    return String(valor == null ? "" : valor)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  var MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  function mesAnoBr(iso) {
    var partes = String(iso || "").split("-");
    if (partes.length < 2) return "";
    var mes = Number(partes[1]);
    if (!mes || mes < 1 || mes > 12 || !/^\d{4}$/.test(partes[0])) return "";
    return MESES_CURTOS[mes - 1] + "/" + partes[0];
  }

  function partos(C, animais, hoje) {
    return (animais || []).map(function (animal) {
      var datas = C.datasReprodutivas(animal, hoje);
      if (!datas || datas.dias < 0) return null;
      return {
        id: animal.id,
        nome: animal.nome,
        dias: datas.dias,
        data: C.formatarData(C.paraISO(datas.parto)),
      };
    }).filter(Boolean).sort(function (a, b) { return a.dias - b.dias; });
  }

  function secagens(C, animais, hoje) {
    return (animais || []).map(function (animal) {
      var datas = C.datasReprodutivas(animal, hoje);
      if (!datas || datas.dias < 0) return null;
      var diasSecagem = C.diffDays(hoje, datas.secagem);
      var atrasada = diasSecagem < 0;
      return {
        id: animal.id,
        nome: animal.nome,
        dias: atrasada ? 0 : diasSecagem,
        atrasada: atrasada,
        data: C.formatarData(C.paraISO(datas.secagem)),
      };
    }).filter(Boolean).sort(function (a, b) {
      if (a.atrasada !== b.atrasada) return a.atrasada ? -1 : 1;
      return a.dias - b.dias;
    });
  }

  function retornos(C, animais, hoje) {
    return (animais || []).map(function (animal) {
      var datas = C.datasReprodutivas(animal, hoje);
      if (!datas) return null;
      var falta = C.diffDays(hoje, datas.retorno);
      if (falta < 0) return null;
      return {
        id: animal.id,
        nome: animal.nome,
        falta: falta,
        data: C.formatarData(C.paraISO(datas.retorno)),
      };
    }).filter(Boolean).sort(function (a, b) { return a.falta - b.falta; });
  }

  function leiteHoje(C, animais, hoje) {
    var total = 0;
    var n = 0;
    (animais || []).forEach(function (animal) {
      var detalhe = C.detalheLeite(animal, hoje);
      if (!detalhe) return;
      total += Number(detalhe.ultima.kgDia) || 0;
      n += 1;
    });
    if (!n) return null;
    return { total: total, n: n };
  }

  function item(entrada) {
    return '<li><a href="#animal/' + encodeURIComponent(entrada.id) + '">' + esc(entrada.nome) + "</a> <span>" + esc(entrada.texto) + "</span></li>";
  }

  function lista(titulo, linhas, vazio) {
    var corpo = linhas.length
      ? "<ul>" + linhas.map(item).join("") + "</ul>"
      : '<p class="em-aberto">' + esc(vazio || "em aberto") + "</p>";
    return '<article class="metrica metrica-hoje"><h3>' + esc(titulo) + "</h3>" + corpo + "</article>";
  }

  function htmlHoje(C, animais, hoje) {
    var agora = hoje || new Date();
    var proximos = partos(C, animais, agora).map(function (linha) {
      linha.texto = linha.dias === 0 ? "hoje · " + linha.data : linha.dias + " dias · " + linha.data;
      return linha;
    });
    var secas = secagens(C, animais, agora).map(function (linha) {
      linha.texto = "secar " + linha.data;
      return linha;
    });
    var checagens = retornos(C, animais, agora).map(function (linha) {
      linha.texto = linha.falta === 0 ? "IA+21 hoje · " + linha.data : "IA+21 em " + linha.falta + " dias · " + linha.data;
      return linha;
    });
    var leite = leiteHoje(C, animais, agora);
    var leiteHtml = leite
      ? '<p class="numero-hoje">' + esc(String(leite.total).replace(".", ",")) + ' <small>kg/dia</small></p><p class="sub">' + leite.n + (leite.n === 1 ? " animal" : " animais") + "</p>"
      : '<p class="em-aberto">em aberto</p>';
    return '<section class="hoje" data-testid="hoje" aria-label="O que importa hoje">' +
      lista("Partos previstos", proximos) +
      lista("Secagem", secas) +
      lista("Conferir IA+21", checagens) +
      '<article class="metrica metrica-hoje"><h3>Leite do rebanho</h3>' + leiteHtml + "</article>" +
      "</section>";
  }

  return {
    mesAnoBr: mesAnoBr,
    partos: partos,
    secagens: secagens,
    retornos: retornos,
    leiteHoje: leiteHoje,
    htmlHoje: htmlHoje,
  };
});
