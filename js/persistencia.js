(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CadernoPersistencia = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function persistenciaUltimaPico(pesagens) {
    var reais = [];
    (pesagens || []).forEach(function (item) {
      if (!item || !item.data) return;
      var kg = Number(item.kgDia);
      if (!Number.isFinite(kg) || kg <= 0) return;
      reais.push({ data: String(item.data), kg: kg });
    });
    if (!reais.length) return { tipo: "aberto" };
    var pico = reais[0];
    var ultima = reais[0];
    reais.forEach(function (item) {
      if (item.kg > pico.kg) pico = item;
      if (item.data > ultima.data) ultima = item;
    });
    if (!pico.kg) return { tipo: "aberto" };
    var percentual = Math.round((ultima.kg / pico.kg) * 1000) / 10;
    return {
      tipo: "percentual",
      percentual: percentual,
      texto: percentual.toFixed(1).replace(".", ",") + "%",
      ultima: ultima.kg,
      pico: pico.kg,
      dataUltima: ultima.data,
      dataPico: pico.data,
    };
  }

  function contarPesagensDatadas(pesagens) {
    var n = 0;
    (pesagens || []).forEach(function (item) {
      if (!item || !item.data) return;
      if (!(Number(item.kgDia) > 0)) return;
      n += 1;
    });
    return n;
  }

  function textoExibido(pesagens) {
    var item = persistenciaUltimaPico(pesagens);
    var n = contarPesagensDatadas(pesagens);
    if (item.tipo !== "percentual" || n < 2) {
      return {
        tipo: "aberto",
        texto: "em aberto",
        nota: n === 1 ? "Falta outra pesagem com data para comparar com o pico." : ""
      };
    }
    return { tipo: "percentual", texto: item.texto, nota: "" };
  }

  return { persistenciaUltimaPico: persistenciaUltimaPico, textoExibido: textoExibido };
});
