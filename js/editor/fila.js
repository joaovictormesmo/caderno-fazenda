(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CadernoFila = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CHAVE = "caderno-fila";

  function ler(storage) {
    try {
      var bruto = storage.getItem(CHAVE);
      var lista = bruto ? JSON.parse(bruto) : [];
      return Array.isArray(lista) ? lista : [];
    } catch (erro) {
      return [];
    }
  }

  function gravar(storage, lista) {
    storage.setItem(CHAVE, JSON.stringify(lista));
    return lista;
  }

  function memoria() {
    var caixa = {};
    return {
      getItem: function (chave) {
        return Object.prototype.hasOwnProperty.call(caixa, chave) ? caixa[chave] : null;
      },
      setItem: function (chave, valor) {
        caixa[chave] = String(valor);
      },
      removeItem: function (chave) {
        delete caixa[chave];
      },
    };
  }

  function novoId(agora) {
    return "local-" + (agora || Date.now()) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function enfileirar(storage, item) {
    var lista = ler(storage);
    var copia = {
      id: item.id || novoId(),
      animalId: item.animalId,
      tipo: item.tipo,
      data: item.data,
      kg: item.kg,
      touro: item.touro || "",
      substituir: item.substituir === true,
      existenteId: item.existenteId || "",
    };
    var repetido = lista.some(function (salvo) { return salvo.id === copia.id; });
    if (!repetido) lista.push(copia);
    return gravar(storage, lista);
  }

  function retirar(storage, id) {
    return gravar(storage, ler(storage).filter(function (item) { return item.id !== id; }));
  }

  function pendentes(storage) {
    return ler(storage);
  }

  function contar(storage) {
    return ler(storage).length;
  }

  return {
    CHAVE: CHAVE,
    memoria: memoria,
    enfileirar: enfileirar,
    retirar: retirar,
    pendentes: pendentes,
    contar: contar,
  };
});
