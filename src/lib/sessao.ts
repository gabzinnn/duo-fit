import { cookies } from "next/headers"
import { criarToken, lerToken } from "./token"

const COOKIE = "duofit_sessao"
const VALIDADE_MS = 180 * 86_400_000

export async function abrirSessao(usuarioId: number) {
    // Sem AUTH_SECRET o resto do app continua funcionando; só o assistente fica indisponível
    if (!process.env.AUTH_SECRET) return console.error("AUTH_SECRET não configurado: assistente indisponível")
    ;(await cookies()).set(COOKIE, criarToken("sessao", usuarioId, VALIDADE_MS), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: VALIDADE_MS / 1000,
    })
}

export async function fecharSessao() {
    ;(await cookies()).delete(COOKIE)
}

export async function usuarioDaSessao(): Promise<number | null> {
    return lerToken("sessao", (await cookies()).get(COOKIE)?.value)
}
