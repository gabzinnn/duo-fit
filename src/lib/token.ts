import { createHmac, timingSafeEqual } from "node:crypto"

// Token assinado "<usuarioId>.<expiraEm>.<assinatura>". O uso entra na assinatura, então um
// cookie de sessão não serve como token do MCP e vice-versa. expiraEm 0 = não expira.
// ponytail: sem tabela de tokens; para revogar, troque AUTH_SECRET (derruba todos).
export type UsoToken = "sessao" | "mcp"

function assinar(uso: UsoToken, corpo: string) {
    const segredo = process.env.AUTH_SECRET
    if (!segredo || segredo.length < 32) throw new Error("AUTH_SECRET não configurado (mínimo de 32 caracteres)")
    return createHmac("sha256", segredo).update(`${uso}:${corpo}`).digest("base64url")
}

export function criarToken(uso: UsoToken, usuarioId: number, validadeMs = 0) {
    const corpo = `${usuarioId}.${validadeMs ? Date.now() + validadeMs : 0}`
    return `${corpo}.${assinar(uso, corpo)}`
}

export function lerToken(uso: UsoToken, token: string | undefined): number | null {
    const partes = /^(\d+)\.(\d+)\.([\w-]+)$/.exec(token ?? "")
    if (!partes) return null
    const esperada = Buffer.from(assinar(uso, `${partes[1]}.${partes[2]}`))
    const recebida = Buffer.from(partes[3])
    if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null
    const expira = Number(partes[2])
    return expira && expira < Date.now() ? null : Number(partes[1])
}
