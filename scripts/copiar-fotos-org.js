// Lista as 13 copias do bucket fotos. Nao apaga o original.
// fundo-pasto.webp fica de fora.
// Sem --copiar, so imprime. Com --copiar, usa a API de Storage e a chave de servico
// no ambiente (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY). Essa chave nao entra no site.

var ORG = "f967ca99-e6b9-41e9-98fa-f51b7cd6be0b";

var MAPA = [
  ["animais/discreta.webp", "organizations/" + ORG + "/animals/discreta/discreta.webp"],
  ["animais/honesta.webp", "organizations/" + ORG + "/animals/honesta/honesta.webp"],
  ["animais/legitima.webp", "organizations/" + ORG + "/animals/legitima/legitima.webp"],
  ["animais/solucao.webp", "organizations/" + ORG + "/animals/solucao/solucao.webp"],
  ["animais/beleza.webp", "organizations/" + ORG + "/ancestors/beleza.webp"],
  ["animais/resenha.webp", "organizations/" + ORG + "/ancestors/resenha.webp"],
  ["animais/vitrine.webp", "organizations/" + ORG + "/ancestors/vitrine.webp"],
  ["animais/fabrica-fiv-de-brasilia.webp", "organizations/" + ORG + "/ancestors/fabrica-fiv-de-brasilia.webp"],
  ["animais/fecula-fiv-mutum.webp", "organizations/" + ORG + "/ancestors/fecula-fiv-mutum.webp"],
  ["touros/lipe-fiv-f-mutum.webp", "organizations/" + ORG + "/bulls/lipe/lipe.webp"],
  ["touros/feriado-fiv-da-jgva.webp", "organizations/" + ORG + "/bulls/feriado/feriado.webp"],
  ["touros/feron-da-estiva.webp", "organizations/" + ORG + "/bulls/feron/feron.webp"],
  ["touros/rivendell-mfu-scotch.webp", "organizations/" + ORG + "/bulls/scotch/scotch.webp"],
];

function caminhoEstavel(org, foto) {
  var texto = String(foto || "").trim();
  if (!texto) return "";
  if (texto.indexOf("organizations/") === 0) return texto;
  var marca = "/fotos/";
  var indice = texto.lastIndexOf(marca);
  var caminho = indice >= 0 ? decodeURIComponent(texto.slice(indice + marca.length).split("?")[0]) : texto;
  var i;
  for (i = 0; i < MAPA.length; i += 1) {
    if (caminho === MAPA[i][0] || texto.indexOf(MAPA[i][0]) >= 0) {
      var novo = MAPA[i][1];
      if (org && org !== ORG) novo = novo.replace(ORG, org);
      return novo;
    }
  }
  var dentro = texto.indexOf("organizations/");
  if (dentro >= 0) return texto.slice(dentro).split("?")[0];
  return "";
}

async function copiar() {
  var url = process.env.SUPABASE_URL;
  var chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY. Essa chave nao entra no site.");
  var supabase = require("@supabase/supabase-js").createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  var i;
  for (i = 0; i < MAPA.length; i += 1) {
    var origem = MAPA[i][0];
    var destino = MAPA[i][1];
    var resultado = await supabase.storage.from("fotos").copy(origem, destino);
    if (resultado.error && !/already exists|duplicate|resource already/i.test(resultado.error.message)) {
      throw new Error(origem + " -> " + destino + ": " + resultado.error.message);
    }
    console.log(origem + " -> " + destino);
  }
}

if (require.main === module) {
  MAPA.forEach(function (par) { console.log(par[0] + " -> " + par[1]); });
  if (process.argv.indexOf("--copiar") >= 0) {
    copiar().catch(function (erro) {
      console.error(erro.message || erro);
      process.exit(1);
    });
  }
}

module.exports = { ORG: ORG, MAPA: MAPA, caminhoEstavel: caminhoEstavel };
