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
  var JANELA_INICIO = 45;
  var JANELA_FIM = 81;
  var META_IEP = JANELA_FIM + GESTACAO_DIAS;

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

  function datasDeParto(animal) {
    var visto = {};
    var lista = [];
    function incluir(iso) {
      if (!iso || visto[iso] || !parseISODate(iso)) return;
      visto[iso] = true;
      lista.push(iso);
    }
    var historico = (animal && animal.historico) || [];
    for (var i = 0; i < historico.length; i += 1) {
      if (historico[i].tipo === "parto") incluir(historico[i].data);
    }
    if (animal && animal.leite) incluir(animal.leite.dataParto);
    lista.sort();
    return lista;
  }

  function mesesAproximados(dias) {
    return Math.round((dias * 12 * 10) / META_IEP) / 10;
  }

  function indicadoresRepro(animal, hoje) {
    if (!animal || (animal.grupo !== "vacas" && animal.grupo !== "novilhas")) return null;
    var partos = datasDeParto(animal);
    if (!partos.length) return { tipo: "sem-parto" };

    var ultimo = partos[partos.length - 1];
    var parto = parseISODate(ultimo);
    var referencia = inicioDoDia(hoje || new Date());
    var diasPosParto = diffDays(parto, referencia);
    var prenhe = emGestacao(animal);
    var janela = { estado: "passou" };
    if (prenhe) {
      var ia = parseISODate(animal.dataIA);
      var diaIa = ia ? diffDays(parto, ia) : null;
      janela = {
        estado: "prenhe",
        diaIa: diaIa,
        meta: diaIa == null ? "" : (diaIa <= JANELA_FIM ? "dentro" : "fora"),
        diasAlem: diaIa != null && diaIa > JANELA_FIM ? diaIa - JANELA_FIM : 0,
      };
    } else if (diasPosParto < JANELA_INICIO) {
      janela = { estado: "aguardando" };
    } else if (diasPosParto <= JANELA_FIM) {
      janela = { estado: "na-janela" };
    }

    var iep;
    if (partos.length >= 2) {
      var anterior = parseISODate(partos[partos.length - 2]);
      var real = diffDays(anterior, parto);
      iep = { tipo: "real", dias: real, meses: mesesAproximados(real), meta: META_IEP, diferenca: real - META_IEP };
    } else if (!prenhe) {
      iep = { tipo: "sem-prenhez" };
    } else {
      var datas = datasReprodutivas(animal, referencia);
      var previsto = datas ? diffDays(parto, datas.parto) : null;
      iep = previsto == null
        ? { tipo: "sem-prenhez" }
        : { tipo: "previsto", dias: previsto, meses: mesesAproximados(previsto), meta: META_IEP, diferenca: previsto - META_IEP };
    }

    return {
      tipo: "vaca",
      ultimoParto: ultimo,
      diasPosParto: diasPosParto,
      janelaInicio: paraISO(addDays(parto, JANELA_INICIO)),
      janelaFim: paraISO(addDays(parto, JANELA_FIM)),
      janela: janela,
      iep: iep,
    };
  }

  function resumoIndicadores(animais, hoje) {
    var resumo = {
      vacas: 0,
      aguardando: 0,
      naJanela: 0,
      passou: 0,
      prenheDentro: 0,
      prenheFora: 0,
      iepReal: 0,
    };
    var lista = animais || [];
    for (var i = 0; i < lista.length; i += 1) {
      if (lista[i].grupo !== "vacas") continue;
      var item = indicadoresRepro(lista[i], hoje);
      if (!item || item.tipo !== "vaca") continue;
      resumo.vacas += 1;
      if (item.janela.estado === "aguardando") resumo.aguardando += 1;
      else if (item.janela.estado === "na-janela") resumo.naJanela += 1;
      else if (item.janela.estado === "passou") resumo.passou += 1;
      else if (item.janela.meta === "dentro") resumo.prenheDentro += 1;
      else if (item.janela.meta === "fora") resumo.prenheFora += 1;
      if (item.iep.tipo === "real") resumo.iepReal += 1;
    }
    return resumo;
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

  function semAcento(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function parseCsv(texto) {
    var linhas = [];
    var campo = "";
    var linha = [];
    var aspas = false;
    var i = 0;
    var fonte = String(texto || "").replace(/^\uFEFF/, "");
    function fechaLinha() {
      linha.push(campo);
      campo = "";
      if (linha.some(function (item) { return item !== ""; })) linhas.push(linha);
      linha = [];
    }
    while (i < fonte.length) {
      var c = fonte.charAt(i);
      if (aspas) {
        if (c === '"') {
          if (fonte.charAt(i + 1) === '"') {
            campo += '"';
            i += 2;
            continue;
          }
          aspas = false;
          i += 1;
          continue;
        }
        campo += c;
        i += 1;
        continue;
      }
      if (c === '"') {
        aspas = true;
        i += 1;
        continue;
      }
      if (c === ",") {
        linha.push(campo);
        campo = "";
        i += 1;
        continue;
      }
      if (c === "\n" || c === "\r") {
        if (c === "\r" && fonte.charAt(i + 1) === "\n") i += 1;
        fechaLinha();
        i += 1;
        continue;
      }
      campo += c;
      i += 1;
    }
    if (campo !== "" || linha.length) fechaLinha();
    return linhas;
  }

  function indiceCabecalho(cabecalho, trechos) {
    for (var i = 0; i < cabecalho.length; i += 1) {
      var nome = semAcento(cabecalho[i]);
      if (nome.indexOf("quem lancou") !== -1) continue;
      for (var j = 0; j < trechos.length; j += 1) {
        if (nome.indexOf(trechos[j]) !== -1) return i;
      }
    }
    return -1;
  }

  function celula(linha, indice) {
    if (indice < 0 || indice >= linha.length) return "";
    return String(linha[indice] || "").trim();
  }

  function parseNumeroPt(texto) {
    var limpo = String(texto || "").trim().replace(/\s/g, "");
    if (!limpo) return null;
    limpo = limpo.replace(/\./g, "").replace(",", ".");
    var numero = Number(limpo);
    return Number.isFinite(numero) ? numero : null;
  }

  function dois(numero) {
    return (numero < 10 ? "0" : "") + numero;
  }

  function dataCalendario(ano, mes, dia) {
    if (ano < 1000 || ano > 9999 || mes < 1 || mes > 12 || dia < 1) return "";
    var data = new Date(ano, mes - 1, dia);
    if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return "";
    return ano + "-" + dois(mes) + "-" + dois(dia);
  }

  function dataIso(texto) {
    var valor = String(texto || "").trim().replace(/\s+/g, "");
    if (!valor) return "";
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    if (iso) return dataCalendario(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    var br = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/.exec(valor);
    if (!br) return "";
    var ano = Number(br[3]);
    if (br[3].length === 2) ano += 2000;
    return dataCalendario(ano, Number(br[2]), Number(br[1]));
  }

  function analisarLancamentos(csv) {
    var tabela = parseCsv(csv);
    if (!tabela.length) return [];
    var cabecalho = tabela[0];
    var colData = indiceCabecalho(cabecalho, ["data"]);
    var colAnimal = indiceCabecalho(cabecalho, ["animal"]);
    var colTipo = indiceCabecalho(cabecalho, ["tipo"]);
    var colValor = indiceCabecalho(cabecalho, ["valor"]);
    var colTouro = indiceCabecalho(cabecalho, ["touro"]);
    var colObs = indiceCabecalho(cabecalho, ["observ"]);
    var saida = [];
    for (var i = 1; i < tabela.length; i += 1) {
      var linha = tabela[i];
      var dataBruta = celula(linha, colData);
      saida.push({
        data: dataIso(dataBruta),
        dataBruta: dataBruta,
        animal: celula(linha, colAnimal),
        tipo: celula(linha, colTipo),
        valor: celula(linha, colValor),
        touro: celula(linha, colTouro),
        obs: celula(linha, colObs),
      });
    }
    return saida;
  }

  function acharAnimal(animais, nome) {
    var alvo = semAcento(nome);
    if (!alvo) return null;
    for (var i = 0; i < animais.length; i += 1) {
      if (semAcento(animais[i].nome) === alvo) return animais[i];
    }
    return null;
  }

  function tipoLancamento(tipo) {
    var nome = semAcento(tipo);
    if (nome.indexOf("leite") !== -1) return "leite";
    if (nome.indexOf("peso") !== -1) return "peso";
    if (nome.indexOf("parto") !== -1) return "parto";
    if (/(^|[^a-z])ia([^a-z]|$)/.test(nome) || nome.indexOf("cobertura") !== -1 || nome.indexOf("insemin") !== -1 || nome.indexOf("servico") !== -1) {
      return "ia";
    }
    return "";
  }

  function ordenarPesagens(pesagens) {
    return (pesagens || []).slice().sort(function (a, b) {
      if (a.data && b.data && a.data !== b.data) return a.data < b.data ? -1 : 1;
      if (a.data && !b.data) return 1;
      if (!a.data && b.data) return -1;
      return (Number(a.mes) || 0) - (Number(b.mes) || 0);
    });
  }

  function detalheLeite(animal, hoje) {
    if (!animal || !animal.leite || !animal.leite.pesagens || !animal.leite.pesagens.length) return null;
    var pesagens = ordenarPesagens(animal.leite.pesagens);
    var resumo = resumoLeite(pesagens);
    if (!resumo) return null;
    var soma = 0;
    for (var i = 0; i < pesagens.length; i += 1) soma += Number(pesagens[i].kgDia);
    return {
      pesagens: pesagens,
      ultima: pesagens[pesagens.length - 1],
      pico: resumo.pico,
      media: resumo.media,
      soma: soma,
      n: pesagens.length,
      dl: diasEmLactacao(animal, hoje),
      acum: producaoAcumulada(animal, hoje),
    };
  }

  function acrescentarLeite(animal, linha) {
    var kg = parseNumeroPt(linha.valor);
    if (kg == null || !linha.data) return false;
    if (!animal.leite) animal.leite = { dataParto: null, pesagens: [] };
    if (!animal.leite.pesagens) animal.leite.pesagens = [];
    var pesagens = animal.leite.pesagens;
    for (var i = 0; i < pesagens.length; i += 1) {
      if (pesagens[i].data === linha.data) {
        pesagens[i].kgDia = kg;
        pesagens[i].fonte = "planilha";
        return true;
      }
    }
    var maximo = 0;
    pesagens.forEach(function (item) {
      if (Number(item.mes) > maximo) maximo = Number(item.mes);
    });
    pesagens.push({ mes: maximo + 1, kgDia: kg, data: linha.data, fonte: "planilha" });
    return true;
  }

  function acrescentarPeso(animal, linha) {
    var kg = parseNumeroPt(linha.valor);
    if (kg == null || !linha.data) return;
    if (animal.dataPesagem === linha.data && Number(animal.pesoKg) === kg) return;
    if (!animal.dataPesagem || linha.data >= animal.dataPesagem) {
      animal.pesoKg = kg;
      animal.dataPesagem = linha.data;
    }
  }

  function historicoDe(animal) {
    if (!animal.historico) animal.historico = [];
    return animal.historico;
  }

  function acrescentarParto(animal, linha) {
    if (!linha.data) return;
    var historico = historicoDe(animal);
    var repetido = historico.some(function (evento) {
      return evento.tipo === "parto" && evento.data === linha.data;
    });
    if (repetido) return;
    var evento = { tipo: "parto", data: linha.data, rotulo: "Parto" };
    if (linha.obs) evento.anotacao = linha.obs;
    historico.push(evento);
    if (animal.leite && !animal.leite.dataParto) animal.leite.dataParto = linha.data;
  }

  function acrescentarIa(animal, linha) {
    if (!linha.data) return;
    var touro = linha.touro || "";
    var historico = historicoDe(animal);
    var repetido = historico.some(function (evento) {
      return (evento.tipo === "ia" || evento.tipo === "servico") && evento.data === linha.data && (evento.touro || "") === touro;
    });
    if (repetido) return;
    var evento = { tipo: "ia", data: linha.data, touro: touro, rotulo: "IA" };
    if (linha.obs) evento.anotacao = linha.obs;
    historico.push(evento);
  }

  function nomeLinha(linha) {
    return linha.animal || "sem nome";
  }

  function motivoIgnorado(linha, animais) {
    var animal = acharAnimal(animais, linha.animal);
    if (!animal) return nomeLinha(linha) + ": animal não encontrado";
    var tipo = tipoLancamento(linha.tipo);
    if (!tipo) return nomeLinha(linha) + ": tipo não reconhecido";
    if (!linha.data) return nomeLinha(linha) + ': data "' + (linha.dataBruta || "") + '" não reconhecida';
    if ((tipo === "leite" || tipo === "peso") && parseNumeroPt(linha.valor) == null) {
      return nomeLinha(linha) + ": valor não reconhecido";
    }
    return "";
  }

  function textoEstadoPlanilha(info) {
    if (!info || info.estado !== "ok") return "";
    var n = Number(info.lidos) || 0;
    var texto = "Planilha: " + n + (n === 1 ? " lançamento lido" : " lançamentos lidos");
    var ignorados = info.ignorados || [];
    if (!ignorados.length) return texto;
    var q = ignorados.length;
    var miolo = ignorados.slice(0, 2).join("; ");
    if (q > 2) miolo += "; e mais " + (q - 2);
    return texto + " · " + q + (q === 1 ? " ignorado" : " ignorados") + " (" + miolo + ")";
  }

  function mesclarLancamentos(caderno, csv) {
    var copia = JSON.parse(JSON.stringify(caderno || {}));
    var animais = copia.animais || [];
    var lidos = 0;
    var ignorados = [];
    analisarLancamentos(csv).forEach(function (linha) {
      if (!linha.animal && !linha.tipo) return;
      lidos += 1;
      var motivo = motivoIgnorado(linha, animais);
      if (motivo) {
        ignorados.push(motivo);
        return;
      }
      var animal = acharAnimal(animais, linha.animal);
      var tipo = tipoLancamento(linha.tipo);
      if (tipo === "leite") acrescentarLeite(animal, linha);
      else if (tipo === "peso") acrescentarPeso(animal, linha);
      else if (tipo === "parto") acrescentarParto(animal, linha);
      else if (tipo === "ia") acrescentarIa(animal, linha);
    });
    copia.planilha = { estado: "ok", lidos: lidos, ignorados: ignorados };
    return copia;
  }

  function pontosCurva(animal) {
    var pesagens = (animal && animal.leite && animal.leite.pesagens) || [];
    var semData = 0;
    var partoIso = dataUltimoParto(animal);
    var parto = parseISODate(partoIso);
    var pontos = [];
    for (var i = 0; i < pesagens.length; i += 1) {
      var item = pesagens[i];
      var dia = item && item.data ? parseISODate(item.data) : null;
      if (!dia) {
        semData += 1;
        continue;
      }
      if (!parto) continue;
      var dl = diffDays(parto, dia);
      if (dl < 0) continue;
      pontos.push({ dl: dl, kg: Number(item.kgDia), data: item.data });
    }
    pontos.sort(function (a, b) {
      if (a.dl !== b.dl) return a.dl - b.dl;
      return a.data < b.data ? -1 : a.data > b.data ? 1 : 0;
    });
    if (!parto || pontos.length < 2) {
      return { tipo: "aberto", semData: semData, pontos: pontos };
    }
    var pico = 0;
    for (var j = 1; j < pontos.length; j += 1) {
      if (pontos[j].kg > pontos[pico].kg) pico = j;
    }
    return {
      tipo: "curva",
      semData: semData,
      pontos: pontos,
      pico: pico,
      ultima: pontos.length - 1,
    };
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
    JANELA_INICIO: JANELA_INICIO,
    JANELA_FIM: JANELA_FIM,
    META_IEP: META_IEP,
    emGestacao: emGestacao,
    datasReprodutivas: datasReprodutivas,
    statusReprodutivo: statusReprodutivo,
    touroDaGestacao: touroDaGestacao,
    resumoLeite: resumoLeite,
    dataUltimoParto: dataUltimoParto,
    diasEmLactacao: diasEmLactacao,
    indicadoresRepro: indicadoresRepro,
    resumoIndicadores: resumoIndicadores,
    producaoAcumulada: producaoAcumulada,
    producaoRebanho: producaoRebanho,
    formatarData: formatarData,
    paraISO: paraISO,
    diffDays: diffDays,
    textoDias: textoDias,
    parseISODate: parseISODate,
    dataIso: dataIso,
    analisarLancamentos: analisarLancamentos,
    mesclarLancamentos: mesclarLancamentos,
    textoEstadoPlanilha: textoEstadoPlanilha,
    ordenarPesagens: ordenarPesagens,
    detalheLeite: detalheLeite,
    pontosCurva: pontosCurva,
  };
});
