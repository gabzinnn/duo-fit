// Rodar: npx tsx src/utils/evolucao.test.ts
import assert from "node:assert/strict"
import { variacao, mediaMovel, ritmoSemanal, previsaoMeta, progressoMeta, imc, composicao, cruzarCalorias, type Ponto } from "./evolucao"

const perto = (a: number | null, b: number, eps = 1e-6) => assert.ok(a !== null && Math.abs(a - b) < eps, `${a} ≉ ${b}`)

// Perde 0,1 kg/dia: 80 → 77 em 30 dias
const pesos: Ponto[] = Array.from({ length: 31 }, (_, i) => ({
    data: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
    valor: 80 - i * 0.1,
}))

perto(variacao(pesos), -3)
perto(variacao(pesos, 7), -0.7)
assert.equal(variacao(pesos.slice(0, 1)), null)
perto(ritmoSemanal(pesos), -0.7)
assert.equal(previsaoMeta(pesos, 76), "2026-02-10") // falta 1 kg a 0,1/dia
assert.equal(previsaoMeta(pesos, 85), null) // meta acima, peso caindo
perto(progressoMeta(pesos, 74), 0.5)
perto(mediaMovel([{ data: "2026-01-01", valor: 10 }, { data: "2026-01-03", valor: 20 }, { data: "2026-01-20", valor: 30 }])[1].valor, 15)
perto(imc(80, 200), 20)
perto(composicao(80, 25).massaMagra, 60)

// Comeu 2000/dia e perdeu 0,1 kg/dia → gasta 2000 + 770
const cals = pesos.map((p) => ({ data: p.data, valor: 2000 }))
const cruz = cruzarCalorias(pesos, cals)!
perto(cruz.tdee, 2770)
perto(cruz.deltaPeso, -3)

console.log("evolucao: ok")
