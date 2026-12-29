// Rodar: npx tsx src/utils/suplementos.test.ts
import assert from "node:assert/strict"
import { agoraBrasil, atrasados, limitesValidos, statusDoDia, valeNoDia, type Limites, type SuplementoItem } from "./suplementos"

const item = (id: number, extra: Partial<SuplementoItem> = {}): SuplementoItem =>
    ({ id, nome: `S${id}`, dose: null, etapa: "ALMOCO", inicio: "2026-12-01", fim: null, tomados: [], ...extra })
const limites: Limites = { JEJUM: "09:00", ALMOCO: "14:00", JANTA: "21:00", CEIA: "23:00" }

// Vira o dia em São Paulo, não em UTC
assert.deepEqual(agoraBrasil(new Date("2026-12-28T02:30:00Z")), { dia: "2026-12-27", hora: "23:30" })
assert.deepEqual(agoraBrasil(new Date("2026-12-28T03:05:00Z")), { dia: "2026-12-28", hora: "00:05" })

// Troca no dia 10: o antigo vale até 9, o novo a partir de 10
const antigo = item(1, { fim: "2026-12-10", tomados: ["2026-12-09"] })
const novo = item(2, { inicio: "2026-12-10" })
assert.deepEqual(["2026-12-09", "2026-12-10"].map((d) => [valeNoDia(antigo, d), valeNoDia(novo, d)]), [[true, false], [false, true]])
assert.equal(statusDoDia([antigo, novo], "2026-12-09", "2026-12-28"), "tudo")
assert.equal(statusDoDia([antigo, novo], "2026-12-10", "2026-12-28"), "nada")
assert.equal(statusDoDia([antigo, novo], "2026-11-30", "2026-12-28"), null)
assert.equal(statusDoDia([novo], "2026-12-28", "2026-12-28"), null) // hoje ainda dá tempo
assert.equal(statusDoDia([novo], "2026-12-29", "2026-12-28"), null)
assert.equal(statusDoDia([antigo, item(3)], "2026-12-09", "2026-12-28"), "parte")

// Aviso: só depois do limite, só o que falta
const dia = "2026-12-28"
const lista = [item(1), item(2, { tomados: [dia] }), item(3, { etapa: "JANTA" })]
const ids = (hora: string) => atrasados(lista, limites, { dia, hora }).map((g) => [g.etapa.valor, g.itens.map((i) => i.id)])
assert.deepEqual(ids("13:59"), [])
assert.deepEqual(ids("14:00"), [["ALMOCO", [1]]])
assert.deepEqual(ids("21:30"), [["ALMOCO", [1]], ["JANTA", [3]]])

assert.ok(limitesValidos(limites))
assert.ok(!limitesValidos({ ...limites, CEIA: "00:30" }))
assert.ok(!limitesValidos({ ...limites, JEJUM: "9h" }))

console.log("suplementos: ok")
