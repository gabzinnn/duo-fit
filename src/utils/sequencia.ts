// Sequência de dias consecutivos (chaves YYYY-MM-DD). "atual" é a que termina no dia mais recente.
export function calcularSequencia(dias: string[]): { atual: number; maior: number; ultimoDia: string } {
    const ordenados = [...new Set(dias)].sort()
    let atual = 0
    let maior = 0
    let anterior = NaN
    for (const dia of ordenados) {
        const n = Date.parse(dia + "T00:00:00Z") / 86_400_000
        atual = n === anterior + 1 ? atual + 1 : 1
        maior = Math.max(maior, atual)
        anterior = n
    }
    return { atual, maior, ultimoDia: ordenados[ordenados.length - 1] }
}
