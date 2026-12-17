(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CadernoAdaptador = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function texto(valor) {
    if (valor == null) return "";
    return String(valor);
  }

  function nulo(valor) {
    if (valor == null) return null;
    var limpo = String(valor).trim();
    return limpo ? limpo : null;
  }

  function pessoaLivre(valor) {
    if (valor == null || valor === "") return { animal: null, nome: null, foto: null };
    if (typeof valor === "string") return { animal: null, nome: nulo(valor), foto: null };
    return {
      animal: nulo(valor.id),
      nome: nulo(valor.nome),
      foto: nulo(valor.foto),
    };
  }

  function idEvento(evento) {
    if (evento.tipo === "pesagem_leite") {
      return evento.data
        ? evento.animal_id + "|pesagem_leite|" + evento.data
        : evento.animal_id + "|pesagem_leite|mes:" + evento.mes;
    }
    if (evento.tipo === "pesagem_peso") {
      return evento.animal_id + "|pesagem_peso|" + (evento.data || "sem-data");
    }
    if (evento.tipo === "observacao") {
      return evento.animal_id + "|observacao|" + (evento.rotulo || "");
    }
    if (evento.tipo === "ia") {
      return evento.animal_id + "|ia|" + (evento.data || "") + "|" + (evento.touro || "") + "|" + (evento.subtipo || "");
    }
    return evento.animal_id + "|" + evento.tipo + "|" + (evento.data || "");
  }

  function cadernoParaLinhas(caderno) {
    var origem = caderno || {};
    var fazendaOrigem = origem.fazenda || {};
    var fazenda = {
      id: "fazenda",
      nome: fazendaOrigem.nome || "",
      local: fazendaOrigem.local == null ? null : fazendaOrigem.local,
      responsaveis: Array.isArray(fazendaOrigem.responsaveis) ? fazendaOrigem.responsaveis.slice() : [],
      contato: fazendaOrigem.contato == null ? null : fazendaOrigem.contato,
    };
    var touros = Object.keys(origem.touros || {}).map(function (id) {
      var touro = origem.touros[id];
      return {
        id: id,
        nome: touro.nome || "",
        raca: touro.raca == null ? null : touro.raca,
        registro: touro.registro == null ? null : touro.registro,
        central: touro.central == null ? null : touro.central,
        ancestraisInformados: touro.ancestraisInformados === true,
        foto: nulo(touro.foto),
        fotoCredito: touro.fotoCredito == null ? null : touro.fotoCredito,
        fotoFonte: nulo(touro.fotoFonte),
        fotoPosicao: nulo(touro.fotoPosicao),
        pai: touro.pai || null,
        mae: touro.mae || null,
        avos: touro.avos || null,
        bisavos: touro.bisavos || null,
        fontes: touro.fontes || null,
      };
    });
    var animais = [];
    var eventos = [];
    (origem.animais || []).forEach(function (animal) {
      var genealogia = animal.genealogia || {};
      var mae = pessoaLivre(genealogia.mae);
      var avoMaterno = pessoaLivre(genealogia.avoMaterno);
      var avoMaterna = pessoaLivre(genealogia.avoMaterna);
      var avoPaterno = pessoaLivre(genealogia.avoPaterno);
      var avoPaterna = pessoaLivre(genealogia.avoPaterna);
      animais.push({
        id: animal.id,
        numero: animal.numero == null ? null : animal.numero,
        nome: animal.nome || "",
        grupo: animal.grupo,
        categoria: animal.categoria == null ? null : animal.categoria,
        raca: animal.raca == null ? null : animal.raca,
        dataCadastro: animal.dataCadastro || null,
        dataIA: animal.dataIA || null,
        gestacaoAtual: animal.gestacaoAtual === true,
        ordemCria: animal.ordemCria == null ? null : animal.ordemCria,
        observacoes: animal.observacoes == null ? null : animal.observacoes,
        foto: nulo(animal.foto),
        fotoPosicao: nulo(animal.fotoPosicao),
        pai: nulo(genealogia.touro),
        maeAnimal: mae.animal,
        maeNome: mae.nome,
        maeFoto: mae.foto,
        maeAncestraisInformados: genealogia.mae && typeof genealogia.mae === "object"
          ? genealogia.mae.ancestraisInformados === true
          : null,
        avoMaternoAnimal: avoMaterno.animal,
        avoMaternoNome: avoMaterno.nome,
        avoMaternoFoto: avoMaterno.foto,
        avoMaternaAnimal: avoMaterna.animal,
        avoMaternaNome: avoMaterna.nome,
        avoMaternaFoto: avoMaterna.foto,
        avoPaternoAnimal: avoPaterno.animal,
        avoPaternoNome: avoPaterno.nome,
        avoPaternoFoto: avoPaterno.foto,
        avoPaternaAnimal: avoPaterna.animal,
        avoPaternaNome: avoPaterna.nome,
        avoPaternaFoto: avoPaterna.foto,
      });
      var ordem = 0;
      (animal.historico || []).forEach(function (item) {
        ordem += 1;
        var tipo = item.tipo;
        var subtipo = null;
        if (tipo === "nota") tipo = "observacao";
        if (tipo === "servico") {
          tipo = "ia";
          subtipo = "servico";
        }
        var evento = {
          animal_id: animal.id,
          tipo: tipo,
          data: item.data || null,
          mes: null,
          kg: null,
          touro: nulo(item.touro),
          sexoCria: nulo(item.sexoCria),
          anotacao: nulo(item.anotacao),
          rotulo: nulo(item.rotulo),
          subtipo: subtipo,
          fonte: null,
          ordem: ordem,
        };
        evento.id = idEvento(evento);
        eventos.push(evento);
      });
      if (animal.pesoKg != null || animal.dataPesagem) {
        ordem += 1;
        var peso = {
          animal_id: animal.id,
          tipo: "pesagem_peso",
          data: animal.dataPesagem || null,
          mes: 1,
          kg: animal.pesoKg,
          touro: null,
          sexoCria: null,
          anotacao: null,
          rotulo: null,
          subtipo: null,
          fonte: null,
          ordem: ordem,
        };
        peso.id = idEvento(peso);
        eventos.push(peso);
      }
      var pesagens = animal.leite && animal.leite.pesagens ? animal.leite.pesagens : [];
      pesagens.forEach(function (pesagem) {
        ordem += 1;
        var leite = {
          animal_id: animal.id,
          tipo: "pesagem_leite",
          data: pesagem.data || null,
          mes: pesagem.mes == null ? null : pesagem.mes,
          kg: pesagem.kgDia,
          touro: null,
          sexoCria: null,
          anotacao: null,
          rotulo: null,
          subtipo: null,
          fonte: pesagem.fonte || null,
          ordem: ordem,
        };
        leite.id = idEvento(leite);
        eventos.push(leite);
      });
    });
    return { fazenda: fazenda, touros: touros, animais: animais, eventos: eventos };
  }

  function porId(lista) {
    var mapa = {};
    (lista || []).forEach(function (item) {
      mapa[item.id] = item;
    });
    return mapa;
  }

  function dataMaisNova(eventos) {
    var melhor = null;
    eventos.forEach(function (evento) {
      if (!evento.data) return;
      if (!melhor || evento.data > melhor) melhor = evento.data;
    });
    return melhor;
  }

  function nomeGenealogico(linha, prefixo, animais) {
    var ligado = linha[prefixo + "Animal"];
    if (ligado && animais[ligado]) return animais[ligado].nome || "";
    return texto(linha[prefixo + "Nome"]);
  }

  function maeDoCaderno(linha, animais) {
    if (linha.maeAnimal && animais[linha.maeAnimal]) {
      var ligada = animais[linha.maeAnimal];
      return {
        nome: ligada.nome || "",
        foto: ligada.foto || linha.maeFoto || "",
        ancestraisInformados: linha.maeAncestraisInformados === true,
      };
    }
    if (!linha.maeNome) return "";
    return {
      nome: linha.maeNome,
      foto: linha.maeFoto || "",
      ancestraisInformados: linha.maeAncestraisInformados === true,
    };
  }

  function historicoDe(evento) {
    if (evento.tipo === "observacao") {
      return { tipo: "nota", rotulo: evento.rotulo || "" };
    }
    var item = {
      tipo: evento.subtipo === "servico" ? "servico" : evento.tipo,
      data: evento.data,
    };
    if (evento.sexoCria) item.sexoCria = evento.sexoCria;
    if (evento.touro) item.touro = evento.touro;
    if (evento.anotacao) item.anotacao = evento.anotacao;
    if (evento.rotulo) item.rotulo = evento.rotulo;
    return item;
  }

  function genealogiaDe(linha, animais) {
    var genealogia = {
      touro: linha.pai || "",
      mae: maeDoCaderno(linha, animais),
      avoMaterno: nomeGenealogico(linha, "avoMaterno", animais),
      avoMaterna: nomeGenealogico(linha, "avoMaterna", animais),
    };
    ["avoMaterno", "avoMaterna", "avoPaterno", "avoPaterna"].forEach(function (chave) {
      if (linha[chave + "Foto"]) genealogia[chave + "Foto"] = linha[chave + "Foto"];
    });
    return genealogia;
  }

  function linhasParaCaderno(linhas) {
    var entrada = linhas || {};
    var fazendaLinha = entrada.fazenda || {};
    var animaisLinha = porId(entrada.animais);
    var eventos = (entrada.eventos || []).slice().sort(function (a, b) {
      if (a.animal_id !== b.animal_id) return a.animal_id < b.animal_id ? -1 : 1;
      return (a.ordem || 0) - (b.ordem || 0);
    });
    var porAnimal = {};
    eventos.forEach(function (evento) {
      if (!porAnimal[evento.animal_id]) porAnimal[evento.animal_id] = [];
      porAnimal[evento.animal_id].push(evento);
    });
    var animais = (entrada.animais || []).map(function (linha) {
      var doAnimal = porAnimal[linha.id] || [];
      var historico = doAnimal.filter(function (evento) {
        return evento.tipo === "parto" || evento.tipo === "cio" || evento.tipo === "ia" || evento.tipo === "observacao";
      }).map(historicoDe);
      var pesos = doAnimal.filter(function (evento) { return evento.tipo === "pesagem_peso"; });
      var pesoAtual = pesos.filter(function (evento) { return evento.data; }).sort(function (a, b) {
        return a.data < b.data ? 1 : a.data > b.data ? -1 : 0;
      })[0] || pesos[0] || null;
      var leites = doAnimal.filter(function (evento) { return evento.tipo === "pesagem_leite"; })
        .slice()
        .sort(function (a, b) { return (a.mes || 0) - (b.mes || 0); });
      var partos = doAnimal.filter(function (evento) { return evento.tipo === "parto"; });
      var leite = null;
      if (leites.length) {
        leite = {
          dataParto: dataMaisNova(partos),
          pesagens: leites.map(function (evento) {
            var pesagem = { mes: evento.mes, kgDia: Number(evento.kg) };
            if (evento.data) pesagem.data = evento.data;
            if (evento.fonte) pesagem.fonte = evento.fonte;
            return pesagem;
          }),
        };
      }
      var animal = {
        id: linha.id,
        numero: linha.numero == null ? null : linha.numero,
        nome: linha.nome,
        grupo: linha.grupo,
        categoria: linha.categoria == null ? "" : linha.categoria,
        raca: linha.raca == null ? "" : linha.raca,
        dataCadastro: linha.dataCadastro || null,
        dataIA: linha.dataIA || null,
        gestacaoAtual: linha.gestacaoAtual === true,
        ordemCria: linha.ordemCria == null ? "" : linha.ordemCria,
        pesoKg: pesoAtual ? Number(pesoAtual.kg) : null,
        dataPesagem: pesoAtual && pesoAtual.data ? pesoAtual.data : null,
        observacoes: linha.observacoes == null ? "" : linha.observacoes,
        historico: historico,
        leite: leite,
        genealogia: genealogiaDe(linha, animaisLinha),
        foto: linha.foto || "",
      };
      if (linha.fotoPosicao) animal.fotoPosicao = linha.fotoPosicao;
      return animal;
    });
    var touros = {};
    (entrada.touros || []).forEach(function (linha) {
      touros[linha.id] = {
        nome: linha.nome,
        raca: linha.raca == null ? "" : linha.raca,
        registro: linha.registro == null ? "" : linha.registro,
        central: linha.central == null ? "" : linha.central,
        ancestraisInformados: linha.ancestraisInformados === true,
        foto: linha.foto || "",
        fotoCredito: linha.fotoCredito == null ? "" : linha.fotoCredito,
        fotoFonte: linha.fotoFonte || "",
        pai: linha.pai,
        mae: linha.mae,
        avos: linha.avos,
        bisavos: linha.bisavos,
        fontes: linha.fontes,
      };
      if (linha.fotoPosicao) touros[linha.id].fotoPosicao = linha.fotoPosicao;
    });
    return {
      fazenda: {
        nome: fazendaLinha.nome || "",
        local: fazendaLinha.local == null ? "" : fazendaLinha.local,
        responsaveis: Array.isArray(fazendaLinha.responsaveis) ? fazendaLinha.responsaveis.slice() : [],
        contato: fazendaLinha.contato == null ? "" : fazendaLinha.contato,
      },
      animais: animais,
      touros: touros,
    };
  }

  return {
    cadernoParaLinhas: cadernoParaLinhas,
    linhasParaCaderno: linhasParaCaderno,
    idEvento: idEvento,
  };
});
