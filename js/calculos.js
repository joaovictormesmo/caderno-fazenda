(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CadernoCalculos = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var GESTACAO_DIAS = 284;
  var SECAGEM_ANTES_PARTO = 64;
  var RETORNO_IA_DIAS = 21;

  function parseISODate(iso) {
    if (!iso) return null;
    var partes = String(iso).split("-");
    if (partes.length !== 3) return null;
    var ano = Number(partes[0]);
    var mes = Number(partes[1]);
    var dia = Number(partes[2]);
    if (!ano || !mes || !dia) return null;
    return new Date(ano, mes - 1, dia);
  }

  function inicioDoDia(data) {
    return new Date(data.getFullYear(), data.getMonth(), data.getDate());
  }

  function addDays(data, dias) {
    var copia = new Date(data.getFullYear(), data.getMonth(), data.getDate());
    copia.setDate(copia.getDate() + dias);
    return copia;
  }

  function diffDays(de, ate) {
    var ua = Date.UTC(de.getFullYear(), de.getMonth(), de.getDate());
    var ub = Date.UTC(ate.getFullYear(), ate.getMonth(), ate.getDate());
    return Math.round((ub - ua) / 86400000);
  }

  function paraISO(data) {
    var mes = String(data.getMonth() + 1).padStart(2, "0");
    var dia = String(data.getDate()).padStart(2, "0");
    return data.getFullYear() + "-" + mes + "-" + dia;
  }

  function formatarData(iso) {
    if (!iso) return "";
    var partes = String(iso).split("-");
    if (partes.length !== 3) return String(iso);
    return partes[2] + "/" + partes[1] + "/" + partes[0];
  }

  function categoriaVazia(animal) {
    return /vazia/i.test(animal.categoria || "");
  }

  // gestacaoAtual === false cancela a previsão mesmo que exista data de IA
  // (caso da Receita, que absorveu o feto).
  function emGestacao(animal) {
    if (!animal || !animal.dataIA) return false;
    if (animal.gestacaoAtual === false) return false;
    if (categoriaVazia(animal)) return false;
    if (animal.gestacaoAtual === true) return true;
    return /prenhe/i.test(animal.categoria || "");
  }

  function datasReprodutivas(animal, hoje) {
    if (!emGestacao(animal)) return null;
    var ia = parseISODate(animal.dataIA);
    if (!ia) return null;
    var referencia = inicioDoDia(hoje || new Date());
    var retorno = addDays(ia, RETORNO_IA_DIAS);
    var parto = addDays(ia, GESTACAO_DIAS);
    var secagem = addDays(parto, -SECAGEM_ANTES_PARTO);
    var dias = diffDays(referencia, parto);
    return {
      ia: ia,
      retorno: retorno,
      parto: parto,
      secagem: secagem,
      dias: dias,
    };
  }

  function statusReprodutivo(animal, hoje) {
    if (!animal || !animal.dataIA) return "";
    if (!emGestacao(animal)) {
      if (categoriaVazia(animal) || animal.gestacaoAtual === false) return "Vazia";
      return "";
    }
    var datas = datasReprodutivas(animal, hoje);
    if (!datas) return "";
    if (datas.dias < 0) return "Parto realizado";
    if (datas.dias <= SECAGEM_ANTES_PARTO) return "Secagem / Próximo parto";
    return "Gestação";
  }

  function touroDaGestacao(animal) {
    if (!emGestacao(animal)) return null;
    var historico = animal.historico || [];
    for (var i = 0; i < historico.length; i += 1) {
      var evento = historico[i];
      var inseminacao = evento.tipo === "ia" || evento.tipo === "servico";
      if (inseminacao && evento.data === animal.dataIA && evento.touro) {
        return {
          nome: evento.touro,
          anotacao: evento.anotacao || "",
          data: evento.data,
          rotulo: evento.rotulo || "IA",
        };
      }
    }
    return null;
  }

  function resumoLeite(pesagens) {
    if (!pesagens || !pesagens.length) return null;
    var soma = 0;
    var pico = pesagens[0].kgDia;
    for (var i = 0; i < pesagens.length; i += 1) {
      var valor = Number(pesagens[i].kgDia);
      soma += valor;
      if (valor > pico) pico = valor;
    }
    return {
      pico: pico,
      media: soma / pesagens.length,
      n: pesagens.length,
    };
  }

  function dataUltimoParto(animal) {
    if (animal && animal.leite && animal.leite.dataParto) return animal.leite.dataParto;
    var historico = (animal && animal.historico) || [];
    for (var i = 0; i < historico.length; i += 1) {
      if (historico[i].tipo === "parto" && historico[i].data) return historico[i].data;
    }
    return null;
  }

  function diasEmLactacao(animal, hoje) {
    if (!animal || animal.grupo !== "vacas") return null;
    if (/seca/i.test(animal.categoria || "")) return { tipo: "seca" };
    var iso = dataUltimoParto(animal);
    if (!iso) return { tipo: "sem-data" };
    var parto = parseISODate(iso);
    if (!parto) return { tipo: "sem-data" };
    var referencia = inicioDoDia(hoje || new Date());
    return {
      tipo: "lactacao",
      dataParto: iso,
      dias: diffDays(parto, referencia),
    };
  }

  function producaoAcumulada(animal, hoje) {
    var dl = diasEmLactacao(animal, hoje);
    if (!dl || dl.tipo !== "lactacao" || dl.dias == null || dl.dias < 0) return null;
    var pesagens = animal.leite && animal.leite.pesagens;
    var resumo = resumoLeite(pesagens);
    if (!resumo) return null;
    return {
      kg: Math.round(resumo.media * dl.dias),
      media: resumo.media,
      dias: dl.dias,
    };
  }

  function producaoRebanho(animais, hoje) {
    var total = 0;
    var n = 0;
    var lista = animais || [];
    for (var i = 0; i < lista.length; i += 1) {
      var item = producaoAcumulada(lista[i], hoje);
      if (!item) continue;
      total += item.kg;
      n += 1;
    }
    if (!n) return null;
    return { kg: total, n: n };
  }

  function textoDias(dias) {
    if (dias === 0) {
      return { numero: "Hoje", legenda: "parto previsto para hoje" };
    }
    if (dias > 0) {
      return {
        numero: String(dias),
        legenda: dias === 1 ? "dia até o parto" : "dias até o parto",
      };
    }
    var atras = Math.abs(dias);
    return {
      numero: String(atras),
      legenda: atras === 1 ? "dia desde o parto previsto" : "dias desde o parto previsto",
    };
  }

  return {
    GESTACAO_DIAS: GESTACAO_DIAS,
    SECAGEM_ANTES_PARTO: SECAGEM_ANTES_PARTO,
    emGestacao: emGestacao,
    datasReprodutivas: datasReprodutivas,
    statusReprodutivo: statusReprodutivo,
    touroDaGestacao: touroDaGestacao,
    resumoLeite: resumoLeite,
    dataUltimoParto: dataUltimoParto,
    diasEmLactacao: diasEmLactacao,
    producaoAcumulada: producaoAcumulada,
    producaoRebanho: producaoRebanho,
    formatarData: formatarData,
    paraISO: paraISO,
    diffDays: diffDays,
    textoDias: textoDias,
    parseISODate: parseISODate,
  };
});
