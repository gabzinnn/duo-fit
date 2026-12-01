// Cálculos da tela de Evolução. Funções puras: rodam no client e no server action do chat.

export interface Ponto {
    data: string // YYYY-MM-DD
    valor: number
}

export const PARAMETROS_PADRAO = [
    { chave: "peso", nome: "Peso", unidade: "kg" },
    { chave: "gordura", nome: "% Gordura", unidade: "%" },
    { chave: "cintura", nome: "Cintura", unidade: "cm" },
    { chave: "abdomen", nome: "Abdômen", unidade: "cm" },
    { chave: "quadril", nome: "Quadril", unidade: "cm" },
    { chave: "peito", nome: "Peito", unidade: "cm" },
    { chave: "braco", nome: "Braço", unidade: "cm" },
    { chave: "coxa", nome: "Coxa", unidade: "cm" },
    { chave: "panturrilha", nome: "Panturrilha", unidade: "cm" },
] as const

const DIA_MS = 86_400_000
const KCAL_POR_KG = 7700

export const diaNum = (data: string) => Date.parse(data + "T00:00:00Z") / DIA_MS
const numParaData = (n: number) => new Date(Math.round(n) * DIA_MS).toISOString().slice(0, 10)

// Pontos dos últimos `dias` contando a partir do ponto mais recente (pontos em ordem cronológica)
export function ultimosDias(pontos: Ponto[], dias: number): Ponto[] {
    if (!pontos.length) return []
    const corte = diaNum(pontos[pontos.length - 1].data) - dias
    return pontos.filter((p) => diaNum(p.data) >= corte)
}

// Atual − valor de referência (o último registrado até `dias` atrás; sem `dias`, o primeiro)
export function variacao(pontos: Ponto[], dias?: number): number | null {
    if (pontos.length < 2) return null
    const atual = pontos[pontos.length - 1]
    if (dias === undefined) return atual.valor - pontos[0].valor
    const corte = diaNum(atual.data) - dias
    const ref = pontos.findLast((p) => diaNum(p.data) <= corte) ?? pontos[0]
    return ref === atual ? null : atual.valor - ref.valor
}

// Média dos registros nos `janela` dias até cada ponto (por tempo, porque medições são esparsas)
export function mediaMovel(pontos: Ponto[], janela = 7): Ponto[] {
    return pontos.map((p, i) => {
        const fim = diaNum(p.data)
        const dentro = pontos.slice(0, i + 1).filter((q) => fim - diaNum(q.data) < janela)
        return { data: p.data, valor: dentro.reduce((s, q) => s + q.valor, 0) / dentro.length }
    })
}

// Inclinação (unidade/dia) por mínimos quadrados; null se não dá pra calcular
function inclinacao(pontos: Ponto[]): number | null {
    if (pontos.length < 2) return null
    const xs = pontos.map((p) => diaNum(p.data))
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length
    const my = pontos.reduce((a, p) => a + p.valor, 0) / pontos.length
    let num = 0
    let den = 0
    xs.forEach((x, i) => {
        num += (x - mx) * (pontos[i].valor - my)
        den += (x - mx) ** 2
    })
    return den === 0 ? null : num / den
}

// Ritmo em unidade/semana, pela regressão dos últimos `dias`
export function ritmoSemanal(pontos: Ponto[], dias = 30): number | null {
    const m = inclinacao(ultimosDias(pontos, dias))
    return m === null ? null : m * 7
}

// Data estimada para atingir a meta no ritmo atual; null se parado ou indo pro lado errado
export function previsaoMeta(pontos: Ponto[], meta: number): string | null {
    if (!pontos.length) return null
    const atual = pontos[pontos.length - 1]
    const ritmo = ritmoSemanal(pontos)
    const falta = meta - atual.valor
    if (falta === 0) return atual.data
    if (!ritmo || Math.sign(ritmo) !== Math.sign(falta)) return null
    return numParaData(diaNum(atual.data) + falta / (ritmo / 7))
}

// Fração do caminho percorrido entre o primeiro registro e a meta (0..1)
export function progressoMeta(pontos: Ponto[], meta: number): number | null {
    if (!pontos.length) return null
    const inicio = pontos[0].valor
    const atual = pontos[pontos.length - 1].valor
    if (inicio === meta) return atual === meta ? 1 : 0
    return Math.min(1, Math.max(0, (inicio - atual) / (inicio - meta)))
}

export function imc(pesoKg: number, alturaCm: number): number {
    return pesoKg / (alturaCm / 100) ** 2
}

export function faixaImc(valor: number): string {
    if (valor < 18.5) return "Abaixo do peso"
    if (valor < 25) return "Normal"
    if (valor < 30) return "Sobrepeso"
    return "Obesidade"
}

export function composicao(pesoKg: number, gorduraPct: number) {
    const massaGorda = (pesoKg * gorduraPct) / 100
    return { massaGorda, massaMagra: pesoKg - massaGorda }
}

// Cruza peso com calorias ingeridas: se você comeu X em média e variou Y kg, seu gasto (TDEE) ≈ X − Y·7700/dias.
// ponytail: usa a regressão do peso (menos ruído que ponta-a-ponta) e assume os dias sem registro como "na média".
export function cruzarCalorias(pesos: Ponto[], calorias: Ponto[], dias = 30) {
    const janela = ultimosDias(pesos, dias)
    const m = inclinacao(janela)
    if (m === null) return null
    const inicio = diaNum(janela[0].data)
    const fim = diaNum(janela[janela.length - 1].data)
    const cals = calorias.filter((c) => diaNum(c.data) >= inicio && diaNum(c.data) <= fim)
    if (!cals.length) return null
    const mediaCalorias = cals.reduce((s, c) => s + c.valor, 0) / cals.length
    return {
        dias: fim - inicio,
        diasComCalorias: cals.length,
        mediaCalorias,
        deltaPeso: m * (fim - inicio),
        tdee: mediaCalorias - m * KCAL_POR_KG,
    }
}
