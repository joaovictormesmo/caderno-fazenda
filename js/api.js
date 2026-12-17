import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";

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

export async function idOrganizacao(cliente) {
  var resultado = await cliente.rpc("organizacao_ativa");
  if (resultado.error) throw resultado.error;
  return resultado.data || null;
}

export async function papelNa(cliente, org) {
  if (!org) return "";
  var resultado = await cliente.rpc("papel", { org: org });
  if (resultado.error) throw resultado.error;
  return resultado.data || "";
}

async function comOrganizacao(cliente, linha) {
  var org = await idOrganizacao(cliente);
  if (!org) throw new Error("sem organizacao");
  return Object.assign({}, linha, { organization_id: org });
}

export async function carregarCaderno(cliente, adaptador) {
  var fazenda = await cliente.from("caderno_fazenda").select("*").maybeSingle();
  var touros = await cliente.from("caderno_touros").select("*");
  var animais = await cliente.from("caderno_animais").select("*").order("numero", { ascending: true, nullsFirst: false });
  var eventos = await cliente.from("caderno_eventos").select("*").order("ordem", { ascending: true });
  if (fazenda.error || touros.error || animais.error || eventos.error) {
    throw fazenda.error || touros.error || animais.error || eventos.error;
  }
  var caderno = adaptador.linhasParaCaderno({
    fazenda: fazenda.data || {},
    touros: touros.data || [],
    animais: animais.data || [],
    eventos: eventos.data || [],
  });
  caderno._eventos = eventos.data || [];
  caderno.organization_id = await idOrganizacao(cliente);
  return caderno;
}

export async function carregarOrganizacao(cliente, org) {
  if (!org) return null;
  var resultado = await cliente.from("organizations").select("id, name, slug, address, city, state, phone, email, logo_url, settings").eq("id", org).maybeSingle();
  if (resultado.error) throw resultado.error;
  return resultado.data;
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

export async function entrarComSenha(cliente, email, senha) {
  var resultado = await cliente.auth.signInWithPassword({
    email: email,
    password: senha,
  });
  if (resultado.error) throw resultado.error;
  return resultado.data;
}

export async function sair(cliente) {
  await cliente.auth.signOut();
}

export async function gravarEvento(cliente, linha, idAntigo) {
  var carga = await comOrganizacao(cliente, linha);
  if (idAntigo && idAntigo !== carga.id) {
    var apagou = await cliente.from("eventos").delete().eq("id", idAntigo);
    if (apagou.error) throw apagou.error;
  }
  var resultado = await cliente.from("eventos").upsert(carga, { onConflict: "id" });
  if (resultado.error) throw resultado.error;
}

export async function salvarAnimal(cliente, linha, novo) {
  var carga = await comOrganizacao(cliente, linha);
  if (novo) {
    var criou = await cliente.from("animais").insert(carga);
    if (criou.error) throw criou.error;
    return;
  }
  var id = carga.id;
  var resto = Object.assign({}, carga);
  delete resto.id;
  var atualizou = await cliente.from("animais").update(resto).eq("id", id);
  if (atualizou.error) throw atualizou.error;
}

export async function excluirAnimal(cliente, id) {
  var resultado = await cliente.from("animais").delete().eq("id", id);
  if (resultado.error) throw resultado.error;
}

export async function excluirEvento(cliente, id) {
  var resultado = await cliente.from("eventos").delete().eq("id", id);
  if (resultado.error) throw resultado.error;
}

export async function salvarTouro(cliente, linha) {
  var carga = await comOrganizacao(cliente, linha);
  var resultado = await cliente.from("touros").upsert(carga, { onConflict: "id" });
  if (resultado.error) throw resultado.error;
}

export async function salvarFazenda(cliente, linha) {
  var resultado = await cliente.from("fazenda").update(linha).eq("id", "fazenda");
  if (resultado.error) throw resultado.error;
}

export async function salvarOrganizacao(cliente, org, linha) {
  var resultado = await cliente.from("organizations").update(linha).eq("id", org);
  if (resultado.error) throw resultado.error;
}

export async function listarMembros(cliente, org) {
  var resultado = await cliente.from("organization_members").select("id, user_id, role, created_at").eq("organization_id", org);
  if (resultado.error) throw resultado.error;
  return resultado.data || [];
}

export async function salvarMembro(cliente, linha) {
  var org = await idOrganizacao(cliente);
  if (!org) throw new Error("sem organizacao");
  var carga = {
    organization_id: org,
    user_id: linha.user_id,
    role: linha.role,
  };
  var resultado = await cliente.from("organization_members").upsert(carga, { onConflict: "organization_id,user_id" });
  if (resultado.error) throw resultado.error;
}

export async function excluirMembro(cliente, id) {
  var resultado = await cliente.from("organization_members").delete().eq("id", id);
  if (resultado.error) throw resultado.error;
}

export async function enviarFoto(cliente, caminho, blob) {
  var resultado = await cliente.storage.from("fotos").upload(caminho, blob, {
    contentType: "image/webp",
    upsert: true,
  });
  if (resultado.error) throw resultado.error;
}

export function caminhoFoto(org, animalId) {
  return "organizations/" + org + "/animals/" + animalId + "/" + animalId + ".webp";
}

export function caminhoFotoTouro(org, touroId) {
  return "organizations/" + org + "/animals/touros/" + touroId + "/" + touroId + ".webp";
}

var ORG_FOTOS = "f967ca99-e6b9-41e9-98fa-f51b7cd6be0b";
var MAPA_FOTOS = [
  ["animais/discreta.webp", "animals/discreta/discreta.webp"],
  ["animais/honesta.webp", "animals/honesta/honesta.webp"],
  ["animais/legitima.webp", "animals/legitima/legitima.webp"],
  ["animais/solucao.webp", "animals/solucao/solucao.webp"],
  ["animais/beleza.webp", "ancestors/beleza.webp"],
  ["animais/resenha.webp", "ancestors/resenha.webp"],
  ["animais/vitrine.webp", "ancestors/vitrine.webp"],
  ["animais/fabrica-fiv-de-brasilia.webp", "ancestors/fabrica-fiv-de-brasilia.webp"],
  ["animais/fecula-fiv-mutum.webp", "ancestors/fecula-fiv-mutum.webp"],
  ["touros/lipe-fiv-f-mutum.webp", "bulls/lipe/lipe.webp"],
  ["touros/feriado-fiv-da-jgva.webp", "bulls/feriado/feriado.webp"],
  ["touros/feron-da-estiva.webp", "bulls/feron/feron.webp"],
  ["touros/rivendell-mfu-scotch.webp", "bulls/scotch/scotch.webp"],
];

export function caminhoEstavel(org, foto) {
  var texto = String(foto || "").trim();
  if (!texto || /^(javascript|data):/i.test(texto) || texto.indexOf("img/") === 0) return "";
  if (texto.indexOf("organizations/") === 0) return texto.split("?")[0];
  var marca = "/fotos/";
  var indice = texto.lastIndexOf(marca);
  var caminho = indice >= 0 ? decodeURIComponent(texto.slice(indice + marca.length).split("?")[0]) : texto;
  var i;
  for (i = 0; i < MAPA_FOTOS.length; i += 1) {
    if (caminho === MAPA_FOTOS[i][0] || texto.indexOf(MAPA_FOTOS[i][0]) >= 0) {
      return "organizations/" + (org || ORG_FOTOS) + "/" + MAPA_FOTOS[i][1];
    }
  }
  var dentro = texto.indexOf("organizations/");
  if (dentro >= 0) return texto.slice(dentro).split("?")[0];
  return "";
}

export async function urlFoto(cliente, foto, org) {
  var caminho = caminhoEstavel(org, foto);
  if (!caminho) return "";
  var assinado = await cliente.storage.from("fotos").createSignedUrl(caminho, 60 * 30);
  if (!assinado.error && assinado.data && assinado.data.signedUrl) return assinado.data.signedUrl;
  return "";
}

export async function lerAuditoria(cliente, animalId) {
  var doAnimal = await cliente.from("auditoria").select("registro_id, acao, quando").eq("registro_id", animalId);
  var dosEventos = await cliente.from("auditoria").select("registro_id, acao, quando").like("registro_id", animalId + "|%");
  if (doAnimal.error || dosEventos.error) throw doAnimal.error || dosEventos.error;
  return (doAnimal.data || []).concat(dosEventos.data || []).sort(function (a, b) {
    return String(a.quando || "") < String(b.quando || "") ? 1 : -1;
  });
}

export async function lerAuditoriaRecente(cliente) {
  var resultado = await cliente.from("auditoria").select("id, tabela, registro_id, acao, quando").order("quando", { ascending: false }).limit(80);
  if (resultado.error) throw resultado.error;
  return resultado.data || [];
}
