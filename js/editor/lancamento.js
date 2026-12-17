(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CadernoLancamento = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function esc(valor) {
    return String(valor == null ? "" : valor)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function htmlLancamento(opcoes) {
    var ui = opcoes.ui || {};
    if (!opcoes.editor) {
      return '<section class="lancamento" data-testid="lancamento"><h2>Lançamento</h2>' +
        "<p>Entre com o link enviado ao seu e-mail para lançar.</p></section>";
    }
    var botoesAnimal = (opcoes.animais || []).map(function (animal) {
      var ativo = ui.animalId === animal.id;
      return '<button type="button" class="toque' + (ativo ? " ativo" : "") + '" data-lancar-animal="' + esc(animal.id) + '" aria-pressed="' + (ativo ? "true" : "false") + '">' + esc(animal.nome) + "</button>";
    }).join("");
    var tipos = [["leite", "Leite"], ["peso", "Peso"], ["parto", "Parto"], ["ia", "IA"], ["cio", "Cio"]];
    var botoesTipo = tipos.map(function (par) {
      var ativo = ui.tipo === par[0];
      return '<button type="button" class="toque' + (ativo ? " ativo" : "") + '" data-lancar-tipo="' + par[0] + '" aria-pressed="' + (ativo ? "true" : "false") + '">' + par[1] + "</button>";
    }).join("");
    var kg = ui.tipo === "leite" || ui.tipo === "peso"
      ? '<label for="lancar-kg">Valor (kg)</label><input id="lancar-kg" class="toque" data-lancar-kg inputmode="decimal" enterkeyhint="done" autocomplete="off" value="' + esc(ui.kg || "") + '">'
      : "";
    var touro = ui.tipo === "ia"
      ? '<label for="lancar-touro">Touro</label><input id="lancar-touro" class="toque" data-lancar-touro value="' + esc(ui.touro || "") + '">'
      : "";
    var duplicata = ui.duplicado
      ? '<div class="duplicata vidro" data-testid="duplicata"><p>Já existe um lançamento deste tipo nesta data. Substituir?</p>' +
        '<button type="button" class="toque" data-substituir>Substituir</button>' +
        '<button type="button" class="toque toque-secundario" data-cancelar-duplicado>Cancelar</button></div>'
      : "";
    return '<section class="lancamento" data-testid="lancamento"><h2>Lançamento</h2>' +
      (opcoes.pendente ? '<p class="pendentes" data-testid="fila-na-tela">' + esc(opcoes.pendente) + "</p>" : "") +
      '<div class="grupo-toque" role="group" aria-label="Animal">' + botoesAnimal + "</div>" +
      '<div class="grupo-toque" role="group" aria-label="Tipo">' + botoesTipo + "</div>" +
      '<label for="lancar-data">Data</label>' +
      '<input id="lancar-data" class="toque" type="date" data-lancar-data value="' + esc(ui.data || "") + '">' +
      kg + touro +
      '<button type="button" class="toque toque-salvar" data-salvar>Salvar</button>' +
      (ui.aviso ? '<p class="aviso-lancamento" role="status">' + esc(ui.aviso) + "</p>" : "") +
      duplicata + "</section>";
  }

  return { htmlLancamento: htmlLancamento };
});
