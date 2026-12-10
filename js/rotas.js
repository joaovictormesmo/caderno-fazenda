(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CadernoRotas = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var ABAS = [
    { id: "vacas", nome: "Vacas leiteiras" },
    { id: "novilhas", nome: "Novilhas" },
    { id: "bezerros", nome: "Bezerros" },
    { id: "bois", nome: "Bois" },
  ];

  function rota(hash) {
    var bruto = decodeURIComponent(String(hash || "").replace(/^#/, ""));
    if (!bruto || bruto === "visao") return { tipo: "lista", grupo: "visao" };
    if (bruto === "lancar") return { tipo: "lancar", grupo: "lancar" };
    if (bruto === "novo") return { tipo: "novo", grupo: "novo" };
    if (bruto.indexOf("animal/") === 0) {
      var resto = bruto.slice("animal/".length);
      if (resto.slice(-7) === "/editar") {
        return { tipo: "editar", id: resto.slice(0, -7), grupo: "editar" };
      }
      return { tipo: "animal", id: resto };
    }
    var conhecida = ABAS.some(function (aba) { return aba.id === bruto; });
    return { tipo: "lista", grupo: conhecida ? bruto : "vacas" };
  }

  return { ABAS: ABAS, rota: rota };
});
