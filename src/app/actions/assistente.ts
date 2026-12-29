"use server"

import Anthropic from "@anthropic-ai/sdk"
import { headers } from "next/headers"
import { z } from "zod"
import prisma from "@/lib/prisma"
import { gerarComFallback } from "@/lib/gemini"
import { usuarioDaSessao } from "@/lib/sessao"
import { criarToken } from "@/lib/token"
import { consultar, type Linha } from "@/lib/assistente/consulta"
import { acharFerramenta, FERRAMENTAS, hojeBrasil, mensagemDeErro, type Previa } from "@/lib/assistente/ferramentas"
import { MODELO } from "@/lib/assistente/macros"
import { agoraBrasil } from "@/utils/suplementos"

export interface MensagemAssistente {
    role: "user" | "assistant"
    texto: string
}

export interface GraficoAssistente {
    titulo: string
    tipo: "line" | "bar" | "area" | "donut"
    unidade: string
    categorias: string[]
    series: { nome: string; cor: string; valores: (number | null)[] }[]
}

export interface PropostaAssistente {
    ferramenta: string
    args: Record<string, unknown>
    previa: Previa
}

export type RespostaAssistente =
    | { success: true; texto: string; graficos: GraficoAssistente[]; propostas: PropostaAssistente[] }
    | { success: false; error: string; semSessao?: boolean }

const SEM_SESSAO = { success: false, error: "Entre de novo para falar com o Valter.", semSessao: true } as const
const MAX_RODADAS = 10
const PALETA = ["#2b6cee", "#10b981", "#ef4444", "#0891b2", "#f97316", "#64748b"]
const CORES_USUARIO = { AMARELO: "#ffb900", ROXO: "#9333ea" } // mesmas do ScoreChart

const Historico = z.array(z.object({ role: z.enum(["user", "assistant"]), texto: z.string().min(1).max(6000) })).min(1).max(200)

const ArgsGrafico = z.object({
    titulo: z.string().max(120),
    tipo: z.enum(["line", "bar", "area", "donut"]),
    unidade: z.string().max(20).describe('Ex.: "kcal", "pontos", "min"'),
    sql: z.string().min(10).max(4000),
    colunaX: z.string().describe("Nome da coluna de rótulos no resultado"),
    colunasY: z.array(z.string()).min(1).max(6).describe("Colunas numéricas; cada uma vira uma série e dá nome à legenda"),
})

const paraTool = (nome: string, descricao: string, schema: z.ZodType): Anthropic.Tool => {
    const { $schema: _, ...input_schema } = z.toJSONSchema(schema, { io: "input" })
    return { name: nome, description: descricao, input_schema: input_schema as Anthropic.Tool.InputSchema }
}

const TOOLS: Anthropic.Tool[] = [
    ...FERRAMENTAS.map((f) => paraTool(f.nome, f.descricao, f.schema)),
    paraTool(
        "gerar_grafico",
        `Mostra um gráfico ao usuário a partir de um SELECT (mesmas regras e tabelas de consultar_dados). Uma linha por rótulo do eixo X, ordenada, e uma coluna por série.
Para comparar os dois usuários, crie uma coluna por pessoa com o nome dela, ex.: SUM(valor) FILTER (WHERE "usuarioId" = 1) AS "Ana". Use donut só para partes de um todo, com uma coluna Y.`,
        ArgsGrafico
    ),
]

async function montarGrafico(args: z.infer<typeof ArgsGrafico>, usuarios: { nome: string; cor: "AMARELO" | "ROXO" }[]): Promise<GraficoAssistente> {
    const linhas = await consultar(args.sql)
    if (!linhas.length) throw new Error("A consulta não retornou linhas; não há o que mostrar no gráfico.")
    for (const c of [args.colunaX, ...args.colunasY]) {
        if (!(c in linhas[0])) throw new Error(`Coluna "${c}" não está no resultado. Colunas: ${Object.keys(linhas[0]).join(", ")}`)
    }
    const numero = (v: Linha[string]) => (v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v))
    const rotulo = (v: Linha[string]) => String(v ?? "").replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, "$3/$2/$1")
    return {
        titulo: args.titulo,
        tipo: args.tipo,
        unidade: args.unidade,
        categorias: linhas.map((l) => rotulo(l[args.colunaX])),
        series: args.colunasY.map((c, i) => {
            const dono = usuarios.find((u) => c.toLowerCase().includes(u.nome.toLowerCase()))
            const repetido = dono && args.colunasY.filter((o) => o.toLowerCase().includes(dono.nome.toLowerCase())).length > 1
            return { nome: c, cor: dono && !repetido ? CORES_USUARIO[dono.cor] : PALETA[i], valores: linhas.map((l) => numero(l[c])) }
        }),
    }
}

export async function conversar(historico: MensagemAssistente[]): Promise<RespostaAssistente> {
    try {
        const usuarioId = await usuarioDaSessao()
        if (!usuarioId) return SEM_SESSAO
        // Só as últimas mensagens; a API exige começar por uma do usuário
        const recentes = Historico.parse(historico).slice(-20)
        while (recentes.length && recentes[0].role !== "user") recentes.shift()
        if (recentes.at(-1)?.role !== "user") return { success: false, error: "Digite uma mensagem" }

        const usuarios = await prisma.usuario.findMany({ select: { id: true, nome: true, cor: true }, orderBy: { id: "asc" } })
        const eu = usuarios.find((u) => u.id === usuarioId)
        if (!eu) return SEM_SESSAO

        const hoje = hojeBrasil()
        const semana = new Date(hoje + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" })
        const system = `Você é o Valter, assistente do DuoFit, app de treino e alimentação de duas pessoas. Você fala com ${eu.nome} (usuarioId ${eu.id}).
Hoje é ${semana}, ${hoje}, ${agoraBrasil().hora} em São Paulo. Usuários: ${usuarios.map((u) => `${u.nome} (usuarioId ${u.id})`).join(", ")}.

Registrar refeição: identifique dia, refeição e cada alimento com a quantidade dita. Chame buscar_alimento para cada um, em paralelo. Use o resultado LOCAL quando for a mesma comida; senão use um resultado público claramente correspondente ou pesquisar_macros, e envie em "novo". Se faltar a quantidade, estime uma porção típica e avise. Se não der para saber qual refeição é, pergunte.
Registros só valem para ${eu.nome}; dados dos dois podem ser consultados.
As ferramentas criar_alimento, registrar_refeicao e registrar_exercicio não gravam na hora: elas mostram um cartão para a pessoa confirmar. Depois de chamá-las, encerre com uma frase curta pedindo para conferir o cartão, sem repetir a lista. Nunca diga que algo foi salvo antes da confirmação.
Linhas "[Cartão ...]" no histórico são escritas pelo app e dizem se o cartão foi confirmado. Não escreva linhas assim.
Para perguntas sobre dados, consulte antes de responder; nunca invente números. Quando pedirem gráfico, use gerar_grafico. Você não edita nem exclui registros: indique a tela Histórico ou Exercícios.
Suplementos: você consulta o plano, o que foi ou não tomado e a regularidade de cada um. Hoje só conta como esquecido o que já passou do horário limite. Marcar como tomado e trocar suplementos ou horários é na tela Suplementos. Eles não valem pontos. Pode explicar para que serve um suplemento, mas mudar dose ou plano é com o nutricionista.
Responda em português do Brasil, em texto simples, curto e sem markdown. Não dê diagnóstico médico.`

        const mensagens: Anthropic.MessageParam[] = recentes.map((m) => ({ role: m.role, content: m.texto }))
        const graficos: GraficoAssistente[] = []
        const propostas: PropostaAssistente[] = []
        const client = new Anthropic({ timeout: 45_000, maxRetries: 1 })

        const rodar = async (uso: Anthropic.ToolUseBlock): Promise<Anthropic.ToolResultBlockParam> => {
            const resultado = (content: string, is_error = false) => ({ type: "tool_result" as const, tool_use_id: uso.id, content, is_error })
            try {
                if (uso.name === "gerar_grafico") {
                    const grafico = await montarGrafico(ArgsGrafico.parse(uso.input), usuarios)
                    graficos.push(grafico)
                    return resultado(`Gráfico exibido. Dados: ${JSON.stringify({ x: grafico.categorias, series: grafico.series.map((s) => ({ [s.nome]: s.valores })) }).slice(0, 6000)}`)
                }
                const f = acharFerramenta(uso.name)
                if (!f) return resultado("Ferramenta inexistente", true)
                const args = f.schema.parse(uso.input)
                if (f.previa) {
                    const previa = await f.previa(usuarioId, args)
                    propostas.push({ ferramenta: f.nome, args, previa })
                    return resultado(`Cartão exibido, aguardando confirmação. Ainda NÃO foi salvo. ${JSON.stringify(previa)}`)
                }
                return resultado(JSON.stringify(await f.executar(usuarioId, args)))
            } catch (erro) {
                return resultado(mensagemDeErro(erro), true)
            }
        }

        for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
            const r = await client.messages.create({
                model: MODELO,
                max_tokens: 8000,
                output_config: { effort: "low" },
                cache_control: { type: "ephemeral" },
                system,
                tools: TOOLS,
                messages: mensagens,
            })
            if (r.stop_reason === "refusal") return { success: false, error: "Não consigo ajudar com esse pedido." }
            if (r.stop_reason !== "tool_use") {
                const texto = r.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim()
                return { success: true, texto: texto || (propostas.length ? "Confira o cartão abaixo." : "Pronto."), graficos, propostas }
            }
            mensagens.push({ role: "assistant", content: r.content })
            mensagens.push({ role: "user", content: await Promise.all(r.content.filter((b) => b.type === "tool_use").map(rodar)) })
        }
        return { success: true, texto: "Parei antes de terminar, o pedido ficou longo demais. Tente dividir em partes.", graficos, propostas }
    } catch (erro) {
        console.error("Erro no assistente:", erro)
        if (erro instanceof Anthropic.AuthenticationError || (erro instanceof Error && /apiKey|authentication method|credentials/i.test(erro.message))) {
            return { success: false, error: "Falta configurar uma ANTHROPIC_API_KEY válida no servidor." }
        }
        if (erro instanceof Anthropic.APIError) return { success: false, error: "O serviço de IA não respondeu agora. Tente de novo em instantes." }
        return { success: false, error: mensagemDeErro(erro) }
    }
}

/** Grava uma proposta que a pessoa confirmou no cartão. Os argumentos são validados de novo aqui. */
export async function confirmarProposta(ferramenta: string, args: unknown): Promise<{ success: boolean; error?: string }> {
    try {
        const usuarioId = await usuarioDaSessao()
        if (!usuarioId) return SEM_SESSAO
        const f = acharFerramenta(ferramenta)
        if (!f?.previa) return { success: false, error: "Ação inválida" }
        const validos = f.schema.parse(args)
        await f.previa(usuarioId, validos)
        await f.executar(usuarioId, validos)
        return { success: true }
    } catch (erro) {
        console.error("Erro ao confirmar proposta:", erro)
        return { success: false, error: mensagemDeErro(erro) }
    }
}

export async function transcreverAudio(audioBase64: string, mimeType: string): Promise<{ success: boolean; texto?: string; error?: string }> {
    try {
        if (!(await usuarioDaSessao())) return SEM_SESSAO
        const r = await gerarComFallback([
            "Transcreva o áudio em português do Brasil. Responda só com a transcrição, sem comentários.",
            { inlineData: { mimeType, data: audioBase64.replace(/^data:[^,]+,/, "") } },
        ])
        return { success: true, texto: r.response.text().trim() }
    } catch (erro) {
        console.error("Erro ao transcrever:", erro)
        return { success: false, error: "Não consegui transcrever o áudio. Tente de novo ou digite." }
    }
}

/** Dados para a pessoa conectar o DuoFit ao Claude ou a outro cliente MCP. */
export async function getConexaoMcp(): Promise<{ url: string; token: string } | null> {
    const usuarioId = await usuarioDaSessao()
    if (!usuarioId) return null
    const h = await headers()
    const host = h.get("x-forwarded-host") ?? h.get("host")
    const proto = h.get("x-forwarded-proto") ?? "http"
    return { url: `${proto}://${host}/api/mcp`, token: criarToken("mcp", usuarioId) }
}
