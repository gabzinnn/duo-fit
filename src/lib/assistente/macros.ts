import Anthropic from "@anthropic-ai/sdk"
import { z } from "zod"

export const MODELO = "claude-haiku-5-5" // o mais barato; mesmo usado no app-juuj

export const macrosPor100g = {
    calorias: z.number().min(0).max(900).describe("kcal por 100 g"),
    proteinas: z.number().min(0).max(100).describe("g por 100 g"),
    carboidratos: z.number().min(0).max(100).describe("g por 100 g"),
    gorduras: z.number().min(0).max(100).describe("g por 100 g"),
}

const Resposta = z.object({
    nome: z.string().min(2),
    ...macrosPor100g,
    pesoUnidade: z.number().positive().nullish(),
    observacao: z.string().nullish(),
})

export interface MacrosPesquisados extends z.infer<typeof Resposta> {
    fontes: { titulo: string; url: string }[]
}

/** Pesquisa na web os macros de um alimento. Só devolve números validados e as fontes, nunca texto cru das páginas. */
export async function pesquisarMacros(alimento: string): Promise<MacrosPesquisados> {
    const mensagens: Anthropic.MessageParam[] = [{ role: "user", content: `Alimento: ${alimento}` }]
    const blocos: Anthropic.ContentBlock[] = []

    for (let i = 0; i < 3; i++) {
        const r = await new Anthropic().messages.create({
            model: MODELO,
            max_tokens: 4000,
            output_config: { effort: "low" },
            system: `Pesquise na web a informação nutricional do alimento e responda com os valores POR 100 g (ou 100 ml).
Prefira o rótulo do fabricante para produtos de marca e as tabelas TACO/TBCA ou USDA para alimentos in natura. Converta se a fonte usar outra porção.
Termine com um único objeto JSON, sem markdown:
{"nome": "nome em português, com marca se houver", "calorias": 0, "proteinas": 0, "carboidratos": 0, "gorduras": 0, "pesoUnidade": gramas de 1 unidade ou null, "observacao": "ressalva curta ou null"}
Se não encontrar dados confiáveis, responda {"erro": "motivo"}.`,
            tools: [{
                type: "web_search_20260318",
                name: "web_search",
                max_uses: 3,
                allowed_callers: ["direct"],
                user_location: { type: "approximate", country: "BR", timezone: "America/Sao_Paulo" },
            }],
            messages: mensagens,
        })
        blocos.push(...r.content)
        if (r.stop_reason !== "pause_turn") break
        mensagens.push({ role: "assistant", content: r.content })
    }

    const texto = blocos.map((b) => (b.type === "text" ? b.text : "")).join("")
    const json = texto.slice(texto.lastIndexOf("{"), texto.lastIndexOf("}") + 1)
    const lido = Resposta.safeParse(json ? JSON.parse(json) : null)
    if (!lido.success) throw new Error(`Não encontrei macros confiáveis para "${alimento}".`)

    // Citadas primeiro; sem citação, os primeiros resultados da busca
    const citadas = blocos.flatMap((b) => (b.type === "text" ? b.citations ?? [] : []))
        .flatMap((c) => (c.type === "web_search_result_location" ? [{ titulo: c.title ?? c.url, url: c.url }] : []))
    const achadas = blocos.flatMap((b) => (b.type === "web_search_tool_result" && Array.isArray(b.content) ? b.content : []))
        .map((r) => ({ titulo: r.title, url: r.url }))
    if (!achadas.length) throw new Error(`A pesquisa na web não retornou resultados para "${alimento}".`)
    const fontes = [...new Map((citadas.length ? citadas : achadas).map((f) => [f.url, f])).values()].slice(0, 3)
    return { ...lido.data, fontes }
}
