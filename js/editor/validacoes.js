(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CadernoValidacoes = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var TIPOS = {
    leite: "pesagem_leite",
    peso: "pesagem_peso",
    parto: "parto",
    ia: "ia",
    cio: "cio",
  };

  function dois(numero) {
    return (numero < 10 ? "0" : "") + numero;
  }

  function dataHoje(agora) {
    var data = agora || new Date();
    return data.getFullYear() + "-" + dois(data.getMonth() + 1) + "-" + dois(data.getDate());
  }

  function dataValida(texto) {
    var valor = String(texto || "").trim();
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    if (!iso) return false;
    var ano = Number(iso[1]);
    var mes = Number(iso[2]);
    var dia = Number(iso[3]);
    if (ano < 1000 || mes < 1 || mes > 12 || dia < 1) return false;
    var data = new Date(ano, mes - 1, dia);
    return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
  }

  function numeroKg(valor) {
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
    var limpo = String(valor == null ? "" : valor).trim().replace(/\s/g, "");
    if (!limpo) return null;
    if (limpo.indexOf(",") === -1 && /^\d+\.\d+$/.test(limpo)) {
      var decimal = Number(limpo);
      return Number.isFinite(decimal) ? decimal : null;
    }
    limpo = limpo.replace(/\./g, "").replace(",", ".");
    var numero = Number(limpo);
    return Number.isFinite(numero) ? numero : null;
  }

  function tipoBanco(tipo) {
    return TIPOS[tipo] || "";
  }

  function precisaKg(tipo) {
    return tipo === "leite" || tipo === "peso";
  }

  function ultimoParto(eventos, animalId) {
    var melhor = "";
    (eventos || []).forEach(function (evento) {
      if (!evento || evento.animal_id !== animalId || evento.tipo !== "parto" || !evento.data) return;
      if (evento.data > melhor) melhor = evento.data;
    });
    return melhor;
  }

  function acharDuplicado(eventos, fila, entrada) {
    var tipo = tipoBanco(entrada.tipo);
    if (!tipo || !entrada.animalId || !entrada.data) return null;
    var i;
    for (i = 0; i < (eventos || []).length; i += 1) {
      var evento = eventos[i];
      if (evento.animal_id === entrada.animalId && evento.tipo === tipo && evento.data === entrada.data) {
        return { id: evento.id, origem: "caderno" };
      }
    }
    for (i = 0; i < (fila || []).length; i += 1) {
      var item = fila[i];
      if (item.animalId === entrada.animalId && item.tipo === entrada.tipo && item.data === entrada.data) {
        return { id: item.id, origem: "fila" };
      }
    }
    return null;
  }

  function validarLancamento(entrada, eventos, fila) {
    var mensagens = [];
    var tipo = tipoBanco(entrada && entrada.tipo);
    if (!entrada || !entrada.animalId) mensagens.push("Escolha o animal.");
    if (!tipo) mensagens.push("Escolha o tipo.");
    if (!dataValida(entrada && entrada.data)) mensagens.push("Informe uma data válida.");
    var kg = null;
    if (entrada && precisaKg(entrada.tipo)) {
      kg = numeroKg(entrada.kg);
      if (!(kg > 0)) mensagens.push("Informe um valor maior que zero.");
    }
    if (tipo === "ia" && dataValida(entrada && entrada.data)) {
      var parto = ultimoParto(eventos, entrada.animalId);
      if (parto && entrada.data < parto) mensagens.push("A IA não pode ser antes do último parto.");
    }
    var duplicado = mensagens.length ? null : acharDuplicado(eventos, fila, entrada);
    return {
      ok: mensagens.length === 0,
      mensagens: mensagens,
      duplicado: duplicado,
      kg: kg,
      tipoBanco: tipo,
      data: entrada && entrada.data,
    };
  }

  return {
    dataHoje: dataHoje,
    dataValida: dataValida,
    numeroKg: numeroKg,
    tipoBanco: tipoBanco,
    ultimoParto: ultimoParto,
    acharDuplicado: acharDuplicado,
    validarLancamento: validarLancamento,
  };
});
