// Regras puras dos suplementos. Dias em "YYYY-MM-DD" e horas em "HH:MM", então comparar texto funciona.

export const ETAPAS = [
    { valor: "JEJUM", label: "Jejum", icone: "wb_twilight", limitePadrao: "09:00" },
    { valor: "ALMOCO", label: "Almoço", icone: "lunch_dining", limitePadrao: "14:00" },
    { valor: "JANTA", label: "Janta", icone: "dinner_dining", limitePadrao: "21:00" },
    { valor: "CEIA", label: "Ceia", icone: "bedtime", limitePadrao: "23:00" },
] as const

export type Etapa = (typeof ETAPAS)[number]["valor"]
export type Limites = Record<Etapa, string>

export interface SuplementoItem {
    id: number
    nome: string
    dose: string | null
    etapa: Etapa
    inicio: string
    fim: string | null // primeiro dia em que não vale mais
    tomados: string[] // dias
}

export function agoraBrasil(data = new Date()): { dia: string; hora: string } {
    const timeZone = "America/Sao_Paulo"
    return {
        dia: data.toLocaleDateString("en-CA", { timeZone }),
        hora: data.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }),
    }
}

export const valeNoDia = (s: Pick<SuplementoItem, "inicio" | "fim">, dia: string) =>
    s.inicio <= dia && (s.fim === null || s.fim > dia)

export type StatusDia = "tudo" | "parte" | "nada" | null

/** null = nada a mostrar: dia futuro, sem suplementos, ou hoje ainda sem nenhum tomado. */
export function statusDoDia(suplementos: SuplementoItem[], dia: string, hoje: string): StatusDia {
    const doDia = suplementos.filter((s) => valeNoDia(s, dia))
    if (dia > hoje || !doDia.length) return null
    const tomados = doDia.filter((s) => s.tomados.includes(dia)).length
    if (tomados === doDia.length) return "tudo"
    if (tomados) return "parte"
    return dia === hoje ? null : "nada"
}

/** O que falta hoje nas etapas cujo horário limite já passou. */
export function atrasados(suplementos: SuplementoItem[], limites: Limites, agora: { dia: string; hora: string }) {
    return ETAPAS.filter((e) => limites[e.valor] <= agora.hora)
        .map((e) => ({
            etapa: e,
            itens: suplementos.filter((s) => s.etapa === e.valor && valeNoDia(s, agora.dia) && !s.tomados.includes(agora.dia)),
        }))
        .filter((g) => g.itens.length > 0)
}

/** Em ordem crescente, para um limite depois da meia-noite não disparar no dia errado. */
export function limitesValidos(l: Limites): boolean {
    const horas = ETAPAS.map((e) => l[e.valor])
    return horas.every((h, i) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h) && (i === 0 || horas[i - 1] < h))
}
