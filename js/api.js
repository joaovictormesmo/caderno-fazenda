import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";

var AVISO = "Dados podem estar desatualizados";

export function criarCliente(url, chave) {
  return createClient(url, chave, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

async function cadernoDoJson(adaptador) {
  var resposta = await fetch("data/animais.json", { cache: "no-store" });
  if (!resposta.ok) throw new Error("json");
  var dados = await resposta.json();
  dados._eventos = adaptador.cadernoParaLinhas(dados).eventos;
  dados.aviso = AVISO;
  return dados;
}

export async function carregarCaderno(cliente, adaptador) {
  try {
    var fazenda = await cliente.from("caderno_fazenda").select("*").maybeSingle();
    var touros = await cliente.from("caderno_touros").select("*");
    var animais = await cliente.from("caderno_animais").select("*").order("numero", { ascending: true, nullsFirst: false });
    var eventos = await cliente.from("caderno_eventos").select("*").order("ordem", { ascending: true });
    if (fazenda.error || touros.error || animais.error || eventos.error) throw new Error("views");
    if (!animais.data || !animais.data.length) throw new Error("vazio");
    var caderno = adaptador.linhasParaCaderno({
      fazenda: fazenda.data || {},
      touros: touros.data || [],
      animais: animais.data || [],
      eventos: eventos.data || [],
    });
    caderno._eventos = eventos.data || [];
    caderno.aviso = "";
    return assinarCaderno(cliente, caderno);
  } catch (erro) {
    return cadernoDoJson(adaptador);
  }
}

function caminhoNoBucket(url) {
  var texto = String(url || "");
  var marcas = ["/object/public/fotos/", "/object/sign/fotos/", "/object/authenticated/fotos/"];
  for (var i = 0; i < marcas.length; i += 1) {
    var n = texto.indexOf(marcas[i]);
    if (n >= 0) return decodeURIComponent(texto.slice(n + marcas[i].length).split("?")[0]);
  }
  return "";
}

export async function assinarCaderno(cliente, caderno) {
  var vistos = {};
  var fila = [caderno];
  var visitados = [];
  while (fila.length) {
    var no = fila.pop();
    if (!no || typeof no !== "object") continue;
    if (visitados.indexOf(no) !== -1) continue;
    visitados.push(no);
    var chaves = Object.keys(no);
    for (var c = 0; c < chaves.length; c += 1) {
      var valor = no[chaves[c]];
      if (typeof valor === "string") {
        var caminho = caminhoNoBucket(valor);
        if (caminho) vistos[caminho] = true;
      } else if (valor && typeof valor === "object") {
        fila.push(valor);
      }
    }
  }
  var mapa = {};
  var caminhos = Object.keys(vistos);
  for (var i = 0; i < caminhos.length; i += 1) {
    var assinou = await cliente.storage.from("fotos").createSignedUrl(caminhos[i], 3600);
    if (!assinou.error && assinou.data && assinou.data.signedUrl) mapa[caminhos[i]] = assinou.data.signedUrl;
  }
  function trocar(alvo) {
    if (!alvo || typeof alvo !== "object") return;
    var lista = Object.keys(alvo);
    for (var k = 0; k < lista.length; k += 1) {
      var item = alvo[lista[k]];
      if (typeof item === "string") {
        var foto = caminhoNoBucket(item);
        if (foto && mapa[foto]) alvo[lista[k]] = mapa[foto];
      } else if (item && typeof item === "object") {
        trocar(item);
      }
    }
  }
  trocar(caderno);
  return caderno;
}

export async function carregarJson(adaptador) {
  return cadernoDoJson(adaptador);
}

export async function papelDe(cliente) {
  var editor = await cliente.from("editores").select("user_id").limit(1);
  if (!editor.error && editor.data && editor.data.length) return "editor";
  var leitor = await cliente.from("leitores").select("user_id").limit(1);
  if (!leitor.error && leitor.data && leitor.data.length) return "leitor";
  return "negado";
}

export async function souEditor(cliente) {
  var resultado = await cliente.from("editores").select("user_id").limit(1);
  return !resultado.error && !!(resultado.data && resultado.data.length);
}

export async function enviarLink(cliente, email, redirect) {
  var resultado = await cliente.auth.signInWithOtp({
    email: email,
    options: { emailRedirectTo: redirect },
  });
  if (resultado.error) throw resultado.error;
}

export async function sair(cliente) {
  await cliente.auth.signOut();
}

export async function gravarEvento(cliente, linha, idAntigo) {
  if (idAntigo && idAntigo !== linha.id) {
    var apagou = await cliente.from("eventos").delete().eq("id", idAntigo);
    if (apagou.error) throw apagou.error;
  }
  var resultado = await cliente.from("eventos").upsert(linha, { onConflict: "id" });
  if (resultado.error) throw resultado.error;
}

export async function salvarAnimal(cliente, linha, novo) {
  if (novo) {
    var criou = await cliente.from("animais").insert(linha);
    if (criou.error) throw criou.error;
    return;
  }
  var id = linha.id;
  var resto = Object.assign({}, linha);
  delete resto.id;
  var atualizou = await cliente.from("animais").update(resto).eq("id", id);
  if (atualizou.error) throw atualizou.error;
}

export async function excluirAnimal(cliente, id) {
  var resultado = await cliente.from("animais").delete().eq("id", id);
  if (resultado.error) throw resultado.error;
}

export async function urlAssinada(cliente, caminho) {
  var assinou = await cliente.storage.from("fotos").createSignedUrl(caminho, 3600);
  if (assinou.error || !assinou.data) throw assinou.error || new Error("foto");
  return assinou.data.signedUrl;
}

export async function enviarFoto(cliente, caminho, blob) {
  var resultado = await cliente.storage.from("fotos").upload(caminho, blob, {
    contentType: "image/webp",
    upsert: true,
  });
  if (resultado.error) throw resultado.error;
}

export async function lerAuditoria(cliente, animalId) {
  var doAnimal = await cliente.from("auditoria").select("registro_id, acao, quando, quem").eq("registro_id", animalId);
  var dosEventos = await cliente.from("auditoria").select("registro_id, acao, quando, quem").like("registro_id", animalId + "|%");
  if (doAnimal.error || dosEventos.error) throw doAnimal.error || dosEventos.error;
  return (doAnimal.data || []).concat(dosEventos.data || []).sort(function (a, b) {
    return String(a.quando || "") < String(b.quando || "") ? 1 : -1;
  });
}
