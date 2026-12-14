const path = require("path");
const assert = require("assert");
const calc = require("../js/calculos.js");
const migrar = require("../scripts/migrar.js");

const hoje = new Date(2026, 11, 14);
const vaca = {
  grupo: "vacas", categoria: "Vaca prenhe", dataIA: "2026-03-01", gestacaoAtual: true,
  leite: { dataParto: "2025-10-01", pesagens: [] },
  historico: [{ tipo: "parto", data: "2025-10-01" }, { tipo: "parto", data: "2026-12-10" }],
};
assert.strictEqual(calc.emGestacao(vaca), false, "parto encerra a gestação");
assert.strictEqual(calc.statusReprodutivo(vaca, hoje), "Parto realizado");
assert.strictEqual(calc.indicadoresRepro(vaca, hoje).janela.estado, "aguardando");
assert.strictEqual(calc.diasEmLactacao(vaca, hoje).dias, 4, "D.L conta do parto mais novo");

const vazia = { grupo: "vacas", categoria: "Vaca vazia", dataIA: "2026-09-24", gestacaoAtual: false, historico: [] };
const mudanca = calc.atualizacaoPorIA(vazia, { tipo: "ia", data: "2026-12-10" });
assert.deepStrictEqual(mudanca, { dataIA: "2026-12-10", gestacaoAtual: true, categoria: "Vaca inseminada" });
assert.strictEqual(calc.statusReprodutivo(Object.assign({}, vazia, mudanca), hoje), "Gestação");
assert.strictEqual(calc.atualizacaoPorIA(vazia, { tipo: "ia", data: "2026-08-01" }), null, "IA antiga não sobrescreve");
assert.strictEqual(calc.atualizacaoPorIA(vaca, { tipo: "ia", data: "2026-11-01" }), null, "IA antes do parto");

function falso(temAnimais, chamadas) {
  return {
    from: (tabela) => ({
      select: () => ({ limit: async () => ({ data: temAnimais ? [{ id: "x" }] : [] }) }),
      upsert: async (carga, opcoes) => { chamadas.push([tabela, opcoes.ignoreDuplicates]); return {}; },
      delete: () => { throw new Error("o script não pode apagar"); },
    }),
    storage: { from: () => ({ upload: async (destino, corpo, opcoes) => {
      assert.strictEqual(opcoes.upsert, false, "não sobrescreve foto");
      return { error: { message: "The resource already exists" } };
    } }) },
  };
}

(async () => {
  const base = { raiz: path.join(__dirname, ".."), csv: "" };
  console.log = () => {};
  const bloqueado = [];
  await assert.rejects(migrar.executar(Object.assign({ cliente: falso(true, bloqueado) }, base)), /já tem animais/);
  assert.strictEqual(bloqueado.length, 0);
  const feitas = [];
  await migrar.executar(Object.assign({ cliente: falso(true, feitas), completar: true }, base));
  assert.strictEqual(feitas.length, 4);
  assert(feitas.every((item) => item[1] === true));
  process.stdout.write("Etapa 0: ok.\n");
})().catch((erro) => { console.error(erro); process.exit(1); });
