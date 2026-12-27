import { z } from "zod"
import prisma from "@/lib/prisma"
import { buscarAlimentos } from "@/app/actions/buscar-alimentos"
import { createExercicio } from "@/app/actions/exercicios"
import { criarAlimento, salvarRefeicao } from "@/app/actions/refeicao"
import { calcularMultiplicador } from "@/utils/calcular-multiplicador"
import { consultar, ESQUEMA } from "./consulta"
import { macrosPor100g, pesquisarMacros } from "./macros"

// Ferramentas compartilhadas pelo chat (/assistente) e pelo MCP (/api/mcp).
// As de escrita têm "previa": valida e resume sem gravar. O chat mostra a prévia e só executa após a confirmação.

export interface Previa {
    titulo: string
    linhas: { texto: string; detalhe?: string; url?: string }[]
    total?: string
}

interface Ferramenta<S extends z.ZodObject = z.ZodObject> {
    nome: string
    descricao: string
    schema: S
    executar: (usuarioId: number, args: z.infer<S>) => Promise<unknown>
    previa?: (usuarioId: number, args: z.infer<S>) => Promise<Previa>
}
const definir = <S extends z.ZodObject>(f: Ferramenta<S>) => f as unknown as Ferramenta

export const hojeBrasil = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })

const data = z.string()
    .refine((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + "T00:00:00Z").toJSON()?.startsWith(d), "Data inválida (use YYYY-MM-DD)")
    .refine((d) => d <= hojeBrasil(), "A data não pode ser no futuro")
    .describe("Dia no formato YYYY-MM-DD, no fuso de São Paulo")

const fonte = z.string().url().refine((u) => /^https?:/.test(u), "URL inválida").optional()
    .describe("URL de onde vieram os macros")

const NovoAlimento = z.object({
    nome: z.string().trim().min(2).max(120),
    ...macrosPor100g,
    pesoUnidade: z.number().positive().max(5000).optional().describe("Peso de 1 unidade em gramas"),
    fonte,
})

const NOMES_REFEICAO = { CAFE_DA_MANHA: "Café da manhã", ALMOCO: "Almoço", JANTAR: "Jantar", LANCHE: "Lanche", OUTRO: "Refeição" }

const Refeicao = z.object({
    data,
    tipo: z.enum(["CAFE_DA_MANHA", "ALMOCO", "JANTAR", "LANCHE", "OUTRO"]),
    nome: z.string().trim().max(60).optional().describe('Só para tipo OUTRO, ex.: "Ceia"'),
    itens: z.array(z.object({
        alimentoId: z.number().int().positive().optional().describe("id de um alimento do banco (origem LOCAL)"),
        novo: NovoAlimento.optional().describe("Alimento que ainda não existe no banco; será criado junto com a refeição"),
        quantidade: z.number().positive().max(10000),
        unidade: z.enum(["g", "ml", "un"]),
        pesoUnidade: z.number().positive().max(5000).optional()
            .describe('Peso estimado de 1 unidade em gramas; obrigatório com "un" se o alimento não tem pesoUnidade'),
    })).min(1).max(30),
})

const Exercicio = z.object({
    data,
    tipo: z.enum(["ACADEMIA", "CARDIO", "OUTRO"]).describe("ACADEMIA = musculação; CARDIO = corrida, caminhada, bicicleta..."),
    nome: z.string().trim().min(2).max(100),
    descricao: z.string().trim().max(300).optional(),
    duracao: z.number().int().min(1).max(1440).describe("Duração em minutos"),
})

const kcal = (n: number) => `${Math.round(n)} kcal`
const g = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} g`
const macros = (m: { calorias: number; proteinas: number; carboidratos: number; gorduras: number }) =>
    `${kcal(m.calorias)} · P ${g(m.proteinas)} · C ${g(m.carboidratos)} · G ${g(m.gorduras)}`
const dia = (d: string) => d.split("-").reverse().join("/")

const acharPorNome = (nome: string) =>
    prisma.alimento.findFirst({ where: { nome: { equals: nome, mode: "insensitive" } }, orderBy: { id: "asc" } })

/** Resolve cada item para um alimento e uma quantidade que o salvarRefeicao calcula certo. Não grava nada. */
async function resolverItens(itens: z.infer<typeof Refeicao>["itens"]) {
    return Promise.all(itens.map(async (item) => {
        if (!item.alimentoId === !item.novo) throw new Error("Cada item precisa de alimentoId ou novo (só um deles).")
        const existente = item.alimentoId
            ? await prisma.alimento.findUnique({ where: { id: item.alimentoId } })
            : await acharPorNome(item.novo!.nome)
        if (item.alimentoId && !existente) throw new Error(`Alimento ${item.alimentoId} não existe. Use buscar_alimento.`)

        const base = existente ?? item.novo!
        let { quantidade, unidade } = item
        // "un" sem peso cadastrado seria contado como 100 g por unidade: converte para gramas
        if (unidade === "un" && !base.pesoUnidade) {
            if (!item.pesoUnidade) throw new Error(`"${base.nome}" não tem peso por unidade: informe pesoUnidade (g) ou a quantidade em g.`)
            quantidade *= item.pesoUnidade
            unidade = "g"
        }
        const m = calcularMultiplicador(quantidade, unidade, base.pesoUnidade)
        return {
            existente, novo: existente ? undefined : item.novo, quantidade, unidade, nome: base.nome,
            calorias: base.calorias * m, proteinas: base.proteinas * m, carboidratos: base.carboidratos * m, gorduras: base.gorduras * m,
        }
    }))
}

async function acharRefeicao(usuarioId: number, r: z.infer<typeof Refeicao>) {
    return prisma.refeicao.findFirst({
        where: {
            usuarioId,
            tipo: r.tipo,
            ...(r.tipo === "OUTRO" ? { nome: r.nome ? { equals: r.nome, mode: "insensitive" as const } : null } : {}),
            data: { gte: new Date(r.data + "T00:00:00.000-03:00"), lte: new Date(r.data + "T23:59:59.999-03:00") },
        },
        orderBy: { id: "asc" },
    })
}

export const FERRAMENTAS: Ferramenta[] = [
    definir({
        nome: "buscar_alimento",
        descricao: `Procura um alimento no banco do DuoFit (origem LOCAL, com id) e em bases públicas (OPEN_FOOD_FACTS, FATSECRET, sem id). Valores por 100 g.
Busque um alimento por vez, no singular e com poucas palavras ("arroz cozido", "ovo"). Prefira LOCAL sempre que descrever a mesma comida.`,
        schema: z.object({ nome: z.string().trim().min(2).max(100) }),
        executar: (usuarioId, { nome }) => buscarAlimentos(nome, usuarioId),
    }),
    definir({
        nome: "pesquisar_macros",
        descricao: "Pesquisa na internet os macros por 100 g de um alimento e devolve as fontes. Custa dinheiro: use só quando buscar_alimento não trouxer nada adequado.",
        schema: z.object({ alimento: z.string().trim().min(2).max(150).describe("Nome específico, com marca se houver") }),
        executar: (_, { alimento }) => pesquisarMacros(alimento),
    }),
    definir({
        nome: "criar_alimento",
        descricao: "Adiciona um alimento ao banco sem registrar refeição. Valores por 100 g. Para registrar uma refeição com alimento novo, use direto registrar_refeicao com o campo novo.",
        schema: NovoAlimento,
        previa: async (_, a) => {
            const existente = await acharPorNome(a.nome)
            if (existente) throw new Error(`"${existente.nome}" já existe no banco (id ${existente.id}).`)
            return {
                titulo: "Novo alimento",
                linhas: [{ texto: `${a.nome} (100 g)`, detalhe: macros(a), url: a.fonte }],
            }
        },
        executar: (_, { fonte: _fonte, ...a }) => criarAlimento(a),
    }),
    definir({
        nome: "registrar_refeicao",
        descricao: `Registra alimentos numa refeição do usuário, em qualquer dia até hoje. Se já houver refeição do mesmo tipo no dia, os itens são somados a ela.
Antes, use buscar_alimento para cada item; se não existir, pesquisar_macros e envie em "novo".`,
        schema: Refeicao,
        previa: async (usuarioId, r) => {
            const [itens, existente] = await Promise.all([resolverItens(r.itens), acharRefeicao(usuarioId, r)])
            const soma = (k: "calorias" | "proteinas" | "carboidratos" | "gorduras") => itens.reduce((s, i) => s + i[k], 0)
            return {
                titulo: `${r.nome || NOMES_REFEICAO[r.tipo]} · ${dia(r.data)}${existente ? " (soma à refeição já registrada)" : ""}`,
                linhas: itens.map((i) => ({
                    texto: `${i.nome}, ${i.quantidade.toLocaleString("pt-BR")} ${i.unidade}${i.novo ? " (novo no banco)" : ""}`,
                    detalhe: macros(i),
                    url: i.novo?.fonte,
                })),
                total: macros({ calorias: soma("calorias"), proteinas: soma("proteinas"), carboidratos: soma("carboidratos"), gorduras: soma("gorduras") }),
            }
        },
        executar: async (usuarioId, r) => {
            const itens = await resolverItens(r.itens)
            const existente = await acharRefeicao(usuarioId, r)
            const prontos = []
            for (const i of itens) {
                let id = i.existente?.id
                if (!id) {
                    // Busca de novo: o mesmo alimento novo pode aparecer em dois itens
                    const { fonte: _fonte, ...novo } = i.novo!
                    id = (await acharPorNome(novo.nome) ?? await criarAlimento(novo)).id
                }
                prontos.push({ alimentoId: id, quantidade: i.quantidade, unidade: i.unidade })
            }
            const salva = await salvarRefeicao(usuarioId, r.tipo, prontos, r.data, r.nome, undefined, existente?.id)
            return { refeicaoId: salva.id, totalCaloriasDaRefeicao: Math.round(salva.totalCalorias) }
        },
    }),
    definir({
        nome: "registrar_exercicio",
        descricao: "Registra um exercício do usuário, em qualquer dia até hoje. Pontos e sequência são calculados pelo app. Pergunte a duração se não foi dita.",
        schema: Exercicio,
        previa: async (_, e) => ({
            titulo: `Exercício · ${dia(e.data)}`,
            linhas: [{ texto: `${e.nome}, ${e.duracao} min`, detalhe: [e.tipo.toLowerCase(), e.descricao].filter(Boolean).join(" · ") }],
        }),
        executar: async (usuarioId, { data: dateKey, ...e }) => {
            const salvo = await createExercicio({ usuarioId, ...e, dateKey })
            return { exercicioId: salvo.id, pontos: salvo.pontos }
        },
    }),
    definir({
        nome: "consultar_dados",
        descricao: `Consulta somente leitura ao banco do DuoFit, para responder perguntas ou montar gráficos. ${ESQUEMA}`,
        schema: z.object({ sql: z.string().min(10).max(4000) }),
        executar: (_, { sql }) => consultar(sql),
    }),
]

export function acharFerramenta(nome: string) {
    return FERRAMENTAS.find((f) => f.nome === nome)
}

export function mensagemDeErro(erro: unknown): string {
    if (erro instanceof z.ZodError) return erro.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
    return erro instanceof Error ? erro.message : String(erro)
}
