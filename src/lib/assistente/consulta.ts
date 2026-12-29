import prisma from "@/lib/prisma"
import { validarSql } from "./validar-sql"

const MAX_LINHAS = 500

export const ESQUEMA = `PostgreSQL. Nomes de tabela e coluna SEMPRE entre aspas duplas. Tabelas:
"Usuario"(id, nome, cor, "metaCalorias", "metaProteinas", "metaCarboidratos", "metaGorduras", altura)
"Refeicao"(id, "usuarioId", tipo['CAFE_DA_MANHA','ALMOCO','JANTAR','LANCHE','OUTRO'], nome, data, "totalCalorias", "totalProteinas", "totalCarbos", "totalGorduras")
"AlimentoRefeicao"(id, "refeicaoId", "alimentoId", quantidade, unidade['g','ml','un'], calorias, proteinas, carboidratos, gorduras) -- valores já calculados para a quantidade
"Alimento"(id, nome, calorias, proteinas, carboidratos, gorduras, "pesoUnidade") -- valores por 100 g
"Exercicio"(id, "usuarioId", tipo['ACADEMIA','CARDIO','OUTRO'], nome, descricao, duracao em minutos, pontos, data)
"CaloriasDiarias"("usuarioId", data date, "metaCalorias", "caloriasIngeridas", proteinas, carboidratos, gorduras, "metaAtingida", "registroInvalido") -- 1 linha por dia; ignore "registroInvalido" = true
"PontuacaoDiaria"("usuarioId", data date, "pontosExercicios", "pontosCalorias", "pontosTotais")
"Sequencia"("usuarioId", "sequenciaAtual", "maiorSequencia", "ultimaData")
"ParametroUsuario"(id, "usuarioId", chave, nome, unidade, meta, ativo) e "Medicao"("parametroId", valor, data date) -- medidas corporais (peso, cintura...)
"Suplemento"(id, "usuarioId", nome, dose, etapa['JEJUM','ALMOCO','JANTA','CEIA'], inicio date, fim date) -- plano de suplementos, 1 linha por etapa; vale no dia D se inicio <= D AND (fim IS NULL OR fim > D); em uso = fim IS NULL
"SuplementoTomado"("suplementoId", data date) -- existe linha = tomou naquele dia; não tomou = o suplemento valia no dia e não há linha (cruze com generate_series(inicio, fim, interval '1 day') AS dia, sem lista de colunas no alias, e LEFT JOIN)
"LimiteSuplemento"("usuarioId", etapa, hora 'HH:MM') -- horário limite de cada etapa; sem linha valem JEJUM 09:00, ALMOCO 14:00, JANTA 21:00, CEIA 23:00
"Desafio"(id, nome, "pessoa1Id", "pessoa2Id", "dataInicio", "dataFim", ativo)
"Refeicao".data e "Exercicio".data são timestamp em UTC: para o dia local use (data AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date.
Para totais por dia prefira "CaloriasDiarias" e "PontuacaoDiaria". Não use comentários nem ponto e vírgula. Máximo de ${MAX_LINHAS} linhas.`

export type Linha = Record<string, string | number | boolean | null>

function simplificar(valor: unknown): Linha[string] {
    if (valor === null || valor === undefined) return null
    if (valor instanceof Date) return valor.toISOString().replace("T00:00:00.000Z", "")
    if (typeof valor === "bigint") return Number(valor)
    if (typeof valor === "number") return Math.round(valor * 100) / 100
    if (typeof valor === "string" || typeof valor === "boolean") return valor
    const texto = String(valor) // Decimal do Prisma (round/avg de numeric)
    return texto !== "" && Number.isFinite(Number(texto)) ? Number(texto) : JSON.stringify(valor)
}

export async function consultar(entrada: string): Promise<Linha[]> {
    const sql = validarSql(entrada)
    const linhas = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY")
        await tx.$executeRawUnsafe("SET LOCAL statement_timeout = 5000")
        await tx.$executeRawUnsafe("SET LOCAL ROLE duofit_leitura").catch(() => {
            throw new Error("Consultas indisponíveis: falta aplicar a migration leitura_assistente no banco.")
        })
        // O parâmetro força o protocolo estendido do Postgres, que aceita um único comando
        return tx.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM (${sql}\n) AS consulta LIMIT $1`, MAX_LINHAS)
    })
    return linhas.map((l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, simplificar(v)])))
}
