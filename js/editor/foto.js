(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CadernoFoto = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LIMITE = 150 * 1024;

  function proximaTentativa(bytes, qualidade, largura) {
    if (bytes <= LIMITE) return { qualidade: qualidade, largura: largura, pronto: true };
    if (qualidade > 0.45) {
      return { qualidade: Math.round((qualidade - 0.1) * 100) / 100, largura: largura, pronto: false };
    }
    if (largura > 480) {
      return { qualidade: qualidade, largura: Math.max(480, Math.round(largura * 0.8)), pronto: false };
    }
    return { qualidade: qualidade, largura: largura, pronto: true };
  }

  function posicaoCss(percentual) {
    var n = Math.max(0, Math.min(100, Math.round(Number(percentual) || 0)));
    return "center " + n + "%";
  }

  function limitar(valor) {
    var n = Math.round(Number(valor) || 0);
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  function zoomDe(valor) {
    var n = Math.round((Number(valor) || 1) * 10) / 10;
    if (n < 1) return 1;
    if (n > 2) return 2;
    return n;
  }

  function lerEnquadramento(texto) {
    var bruto = String(texto || "").trim();
    var antigo = /^center\s+(\d+(?:\.\d+)?)%$/i.exec(bruto);
    if (antigo) return { x: 50, y: limitar(antigo[1]), z: 1 };
    var novo = /^(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%(?:\s+(\d+(?:\.\d+)?))?$/.exec(bruto);
    if (novo) return { x: limitar(novo[1]), y: limitar(novo[2]), z: novo[3] ? zoomDe(novo[3]) : 1 };
    return { x: 50, y: 50, z: 1 };
  }

  function textoEnquadramento(x, y, z) {
    return limitar(x) + "% " + limitar(y) + "% " + zoomDe(z);
  }

  function estiloEnquadramento(texto) {
    var item = lerEnquadramento(texto);
    return "object-position:" + item.x + "% " + item.y + "%;transform:scale(" + item.z + ")";
  }

  function desenhar(bitmap, largura, fracao) {
    var altura = Math.max(1, Math.round(bitmap.height * (largura / bitmap.width)));
    var tela = document.createElement("canvas");
    tela.width = largura;
    tela.height = altura;
    var ctx = tela.getContext("2d");
    var escala = Math.max(largura / bitmap.width, altura / bitmap.height);
    var dw = bitmap.width * escala;
    var dh = bitmap.height * escala;
    var bias = Math.max(0, Math.min(1, fracao));
    ctx.drawImage(bitmap, (largura - dw) / 2, altura * bias - dh * bias, dw, dh);
    return tela;
  }

  function blobDe(tela, qualidade) {
    return new Promise(function (resolve) {
      tela.toBlob(function (blob) { resolve(blob); }, "image/webp", qualidade);
    });
  }

  async function arquivoParaWebp(arquivo, percentual) {
    var bitmap = await createImageBitmap(arquivo);
    var largura = Math.min(1200, bitmap.width);
    var qualidade = 0.8;
    var fracao = Math.max(0, Math.min(1, (Number(percentual) || 0) / 100));
    var blob = null;
    var guarda = 0;
    while (guarda < 20) {
      var tela = desenhar(bitmap, largura, fracao);
      blob = await blobDe(tela, qualidade);
      if (!blob) throw new Error("foto");
      var passo = proximaTentativa(blob.size, qualidade, largura);
      if (passo.pronto) break;
      qualidade = passo.qualidade;
      largura = passo.largura;
      guarda += 1;
    }
    return blob;
  }

  return {
    LIMITE: LIMITE,
    proximaTentativa: proximaTentativa,
    posicaoCss: posicaoCss,
    lerEnquadramento: lerEnquadramento,
    textoEnquadramento: textoEnquadramento,
    estiloEnquadramento: estiloEnquadramento,
    arquivoParaWebp: arquivoParaWebp,
  };
});
