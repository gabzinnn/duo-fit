import { createMcpHandler, withMcpAuth } from "mcp-handler"
import { FERRAMENTAS, mensagemDeErro } from "@/lib/assistente/ferramentas"
import { lerToken } from "@/lib/token"

export const maxDuration = 60

const handler = createMcpHandler(
    (server) => {
        for (const f of FERRAMENTAS) {
            server.registerTool(
                f.nome,
                {
                    description: f.previa ? `${f.descricao}\nGrava no banco: confirme os dados com o usuário antes de chamar.` : f.descricao,
                    inputSchema: f.schema,
                    annotations: { readOnlyHint: !f.previa, destructiveHint: false },
                },
                async (args, ctx) => {
                    try {
                        const usuarioId = Number(ctx.http?.authInfo?.extra?.usuarioId)
                        if (!usuarioId) throw new Error("Não autenticado")
                        // A prévia valida (ex.: alimento repetido) e volta junto como resumo do que foi gravado
                        const resumo = await f.previa?.(usuarioId, args)
                        const resultado = await f.executar(usuarioId, args)
                        return { content: [{ type: "text", text: JSON.stringify(resumo ? { salvo: true, resumo, resultado } : resultado) }] }
                    } catch (erro) {
                        return { content: [{ type: "text", text: mensagemDeErro(erro) }], isError: true }
                    }
                }
            )
        }
    },
    {
        serverInfo: { name: "duofit", version: "1.0.0" },
        instructions: `DuoFit: treino, alimentação e suplementos de duas pessoas. Datas em YYYY-MM-DD, fuso de São Paulo. Para gráficos, busque os dados com consultar_dados e desenhe você mesmo.`,
    }
)

const autenticado = withMcpAuth(
    handler,
    (_req, token) => {
        const usuarioId = lerToken("mcp", token)
        return usuarioId && token ? { token, clientId: `usuario-${usuarioId}`, scopes: [], extra: { usuarioId } } : undefined
    },
    { required: true }
)

export { autenticado as GET, autenticado as POST, autenticado as DELETE }
