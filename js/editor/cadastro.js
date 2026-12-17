(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CadernoCadastro = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function esc(valor) {
    return String(valor == null ? "" : valor)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function idDeNome(nome) {
    return String(nome || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function campo(id, rotulo, valor, tipo) {
    return '<label for="' + id + '">' + esc(rotulo) + '</label><input class="toque" id="' + id + '" name="' + id + '" type="' + (tipo || "text") + '" value="' + esc(valor || "") + '">';
  }

  function htmlFormulario(animal, opcoes) {
    var novo = !animal;
    var base = animal || {};
    var grupos = ["vacas", "novilhas", "bezerros", "bois"].map(function (grupo) {
      var ativo = (base.grupo || "vacas") === grupo;
      return '<option value="' + grupo + '"' + (ativo ? " selected" : "") + ">" + grupo + "</option>";
    }).join("");
    var aviso = opcoes && opcoes.aviso ? '<p class="aviso-lancamento" role="status">' + esc(opcoes.aviso) + "</p>" : "";
    var foto = "";
    if (!novo) {
      foto = '<label for="foto-arquivo">Foto</label>' +
        '<input id="foto-arquivo" class="toque" type="file" accept="image/*" data-foto-arquivo>' +
        '<label for="foto-posicao">Enquadramento</label>' +
        '<input id="foto-posicao" class="toque" type="range" min="0" max="100" value="' + esc(opcoes && opcoes.posicao != null ? opcoes.posicao : 30) + '" data-foto-posicao>' +
        '<button type="button" class="toque" data-enviar-foto>Enviar foto</button>';
    }
    var excluir = "";
    if (!novo && opcoes && opcoes.confirmar) {
      excluir = '<div class="duplicata vidro" data-testid="confirmar-exclusao"><p>Excluir ' + esc(base.nome) + '? Esta ação não desfaz.</p>' +
        '<button type="button" class="toque" data-confirmar-excluir>Excluir</button>' +
        '<button type="button" class="toque toque-secundario" data-cancelar-excluir>Cancelar</button></div>';
    } else if (!novo) {
      excluir = '<button type="button" class="toque toque-secundario" data-pedir-excluir>Excluir</button>';
    }
    return '<section class="lancamento" data-testid="cadastro-animal"><h2>' + (novo ? "Novo animal" : "Editar " + esc(base.nome)) + "</h2>" +
      '<form data-form-animal data-novo="' + (novo ? "1" : "0") + '" data-id="' + esc(base.id || "") + '">' +
      campo("nome", "Nome", base.nome) +
      '<label for="grupo">Grupo</label><select class="toque" id="grupo" name="grupo">' + grupos + "</select>" +
      campo("categoria", "Categoria", base.categoria) +
      campo("raca", "Raça", base.raca) +
      campo("numero", "Número", base.numero == null ? "" : base.numero, "number") +
      campo("dataCadastro", "Data de cadastro", base.dataCadastro, "date") +
      campo("dataIA", "Data de IA", base.dataIA, "date") +
      '<label class="linha-check"><input type="checkbox" name="gestacaoAtual"' + (base.gestacaoAtual ? " checked" : "") + "> Gestação em andamento</label>" +
      campo("ordemCria", "Ordem da cria", base.ordemCria) +
      '<label for="observacoes">Observações</label><textarea class="toque" id="observacoes" name="observacoes">' + esc(base.observacoes || "") + "</textarea>" +
      '<button type="submit" class="toque toque-salvar">Salvar</button>' +
      "</form>" + foto + excluir + aviso + "</section>";
  }

  function lerFormulario(form) {
    var dados = new FormData(form);
    var nome = String(dados.get("nome") || "").trim();
    var id = form.getAttribute("data-id") || idDeNome(nome);
    var numero = String(dados.get("numero") || "").trim();
    return {
      id: id,
      nome: nome,
      grupo: String(dados.get("grupo") || "vacas"),
      categoria: String(dados.get("categoria") || ""),
      raca: String(dados.get("raca") || ""),
      numero: numero === "" ? null : Number(numero),
      dataCadastro: String(dados.get("dataCadastro") || "") || null,
      dataIA: String(dados.get("dataIA") || "") || null,
      gestacaoAtual: form.querySelector('[name="gestacaoAtual"]').checked,
      ordemCria: String(dados.get("ordemCria") || ""),
      observacoes: String(dados.get("observacoes") || ""),
    };
  }

  return {
    idDeNome: idDeNome,
    htmlFormulario: htmlFormulario,
    lerFormulario: lerFormulario,
  };
});
