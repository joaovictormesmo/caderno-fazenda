const fs = require("fs");
const path = require("path");
const calc = require("../js/calculos.js");
const adaptador = require("../js/adaptador.js");

const URL_LANCAMENTOS = "https://docs.google.com/spreadsheets/d/14hqpoQ9RzOnXZsyOqts3vtstP7asGeHsGT99L6MEMGE/gviz/tq?tqx=out:csv&sheet=Lan%C3%A7amentos";
const LIMITE_FOTO = 150 * 1024;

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

function campoCsv(valor) {
  var texto = valor == null ? "" : String(valor);
  if (/[",\n\r]/.test(texto)) return '"' + texto.replace(/"/g, '""') + '"';
  return texto;
}

function semAcento(texto) {
  return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function csvComDatasIso(csv) {
  var linhas = parseCsv(csv);
  if (!linhas.length) return "";
  var coluna = -1;
  linhas[0].forEach(function (nome, indice) {
    var limpo = semAcento(nome);
    if (coluna === -1 && limpo.indexOf("quem lancou") === -1 && limpo.indexOf("data") !== -1) coluna = indice;
  });
  for (var i = 1; i < linhas.length; i += 1) {
    if (coluna < 0 || !linhas[i][coluna]) continue;
    var iso = dataIso(linhas[i][coluna]);
    if (iso) linhas[i][coluna] = iso;
  }
  return linhas.map(function (linha) {
    return linha.map(campoCsv).join(",");
  }).join("\n");
}

function prepararCaderno(caderno, csv) {
  if (!csv || !String(csv).trim()) return JSON.parse(JSON.stringify(caderno || {}));
  return calc.mesclarLancamentos(caderno, csvComDatasIso(csv));
}

function resumir(linhas, fotos) {
  var tipos = {};
  (linhas.eventos || []).forEach(function (evento) {
    tipos[evento.tipo] = (tipos[evento.tipo] || 0) + 1;
  });
  return {
    fazenda: linhas.fazenda ? 1 : 0,
    touros: (linhas.touros || []).length,
    animais: (linhas.animais || []).length,
    eventos: (linhas.eventos || []).length,
    tipos: tipos,
    fotos: (fotos || []).length,
  };
}

function imprimir(resumo) {
  console.log("fazenda: " + resumo.fazenda);
  console.log("touros: " + resumo.touros);
  console.log("animais: " + resumo.animais);
  console.log("eventos: " + resumo.eventos);
  Object.keys(resumo.tipos).sort().forEach(function (tipo) {
    console.log("  " + tipo + ": " + resumo.tipos[tipo]);
  });
  console.log("fotos: " + resumo.fotos);
}

function listarFotos(raiz) {
  var dir = path.join(raiz, "img");
  var saida = [];
  function andar(pasta) {
    fs.readdirSync(pasta).forEach(function (nome) {
      var completo = path.join(pasta, nome);
      if (fs.statSync(completo).isDirectory()) andar(completo);
      else if (/\.(jpe?g|png|webp)$/i.test(nome)) saida.push(completo);
    });
  }
  if (fs.existsSync(dir)) andar(dir);
  return saida;
}

function caminhoWebp(raiz, arquivo) {
  return path.relative(path.join(raiz, "img"), arquivo).split(path.sep).join("/").replace(/\.[^.]+$/, ".webp");
}

function trocarValor(valor, mapa) {
  if (typeof valor === "string") return mapa[valor] || valor;
  if (Array.isArray(valor)) return valor.map(function (item) { return trocarValor(item, mapa); });
  if (valor && typeof valor === "object") {
    var copia = {};
    Object.keys(valor).forEach(function (chave) {
      copia[chave] = trocarValor(valor[chave], mapa);
    });
    return copia;
  }
  return valor;
}

async function paraWebp(arquivo) {
  var sharp = require("sharp");
  var entrada = fs.readFileSync(arquivo);
  var largura = 1200;
  var qualidade = 80;
  async function gerar() {
    return sharp(entrada).rotate().resize({ width: largura, withoutEnlargement: true }).webp({ quality: qualidade }).toBuffer();
  }
  var saida = await gerar();
  while (saida.length > LIMITE_FOTO && qualidade > 40) {
    qualidade -= 10;
    saida = await gerar();
  }
  while (saida.length > LIMITE_FOTO && largura > 480) {
    largura = Math.round(largura * 0.8);
    saida = await gerar();
  }
  return saida;
}

async function lerPlanilha() {
  var resposta = await fetch(URL_LANCAMENTOS + "&t=" + Date.now());
  if (!resposta.ok) throw new Error("Não foi possível ler a planilha (" + resposta.status + ").");
  return resposta.text();
}

async function gravar(supabase, tabela, linhas) {
  if (!linhas || (Array.isArray(linhas) && !linhas.length)) return;
  var carga = Array.isArray(linhas) ? linhas : [linhas];
  var resultado = await supabase.from(tabela).upsert(carga, { onConflict: "id", ignoreDuplicates: true });
  if (resultado.error) throw new Error(tabela + ": " + resultado.error.message);
}

async function executar(opcoes) {
  var raiz = opcoes.raiz;
  var seco = opcoes.dryRun;
  var caderno = JSON.parse(fs.readFileSync(path.join(raiz, "test/fixtures/animais.json"), "utf8"));
  var csv = opcoes.csv != null ? opcoes.csv : await lerPlanilha();
  var preparado = prepararCaderno(caderno, csv);
  var linhas = adaptador.cadernoParaLinhas(preparado);
  var fotos = listarFotos(raiz);
  var resumo = resumir(linhas, fotos);
  imprimir(resumo);
  if (seco) {
    console.log("Dry-run: nada foi enviado.");
    return resumo;
  }
  var url = process.env.SUPABASE_URL;
  var chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!opcoes.cliente && (!url || !chave)) {
    throw new Error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente. Essa chave não entra no site.");
  }
  var supabase = opcoes.cliente || require("@supabase/supabase-js").createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  var atuais = await supabase.from("animais").select("id").limit(1);
  if (atuais.error) throw new Error("animais: " + atuais.error.message);
  if (atuais.data.length && !opcoes.completar) {
    throw new Error("O banco já tem animais; nada foi enviado. Para inserir só o que falta, use --completar. Atenção: isso recria o que foi excluído pelo app e ainda está no JSON ou na planilha.");
  }
  var mapa = {};
  for (var i = 0; i < fotos.length; i += 1) {
    var arquivo = fotos[i];
    var destino = caminhoWebp(raiz, arquivo);
    var corpo = await paraWebp(arquivo);
    var envio = await supabase.storage.from("fotos").upload(destino, corpo, {
      contentType: "image/webp",
      upsert: false,
    });
    if (envio.error && !/already exists|duplicate/i.test(envio.error.message)) throw new Error("foto " + destino + ": " + envio.error.message);
    var relativo = path.relative(raiz, arquivo).split(path.sep).join("/");
    mapa[relativo] = (url || "").replace(/\/$/, "") + "/storage/v1/object/public/fotos/" + destino;
  }
  linhas = trocarValor(linhas, mapa);
  await gravar(supabase, "fazenda", linhas.fazenda);
  await gravar(supabase, "touros", linhas.touros);
  await gravar(supabase, "animais", linhas.animais);
  await gravar(supabase, "eventos", linhas.eventos);
  console.log("Migração gravada.");
  return resumo;
}

module.exports = {
  dataIso: dataIso,
  csvComDatasIso: csvComDatasIso,
  prepararCaderno: prepararCaderno,
  resumir: resumir,
  listarFotos: listarFotos,
  executar: executar,
};

if (require.main === module) {
  executar({
    raiz: path.join(__dirname, ".."),
    dryRun: process.argv.indexOf("--dry-run") !== -1,
    completar: process.argv.indexOf("--completar") !== -1,
  }).catch(function (erro) {
    console.error(erro && erro.message ? erro.message : erro);
    process.exit(1);
  });
}
