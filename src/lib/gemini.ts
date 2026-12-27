import { GoogleGenerativeAI, type GenerativeModel } from "@google/generative-ai"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "")

// Ordem por disponibilidade medida (dez/2026): os flash "cheios" (3.8/3.7/3.6/3.5) vivem em 503 e às vezes travam
// 20s antes de falhar, então os lite vêm primeiro. Sobrecarga, cota, modelo aposentado ou demora: cai para o próximo.
// ponytail: lista manual; conferir https://ai.google.dev/gemini-api/docs/deprecations quando começar a dar 404.
const MODELOS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.8-flash",
]
const TIMEOUT_MS = 20_000

export async function gerarComFallback(request: Parameters<GenerativeModel["generateContent"]>[0]) {
    for (let i = 0; ; i++) {
        try {
            return await genAI.getGenerativeModel({ model: MODELOS[i] }, { timeout: TIMEOUT_MS }).generateContent(request)
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error)
            if (i === MODELOS.length - 1 || !/50[0-4]|429|404|overload|unavailable|high demand|quota|not found|abort|timeout|fetch failed/i.test(msg)) throw error
            console.warn(`${MODELOS[i]} indisponível, usando ${MODELOS[i + 1]}:`, msg)
        }
    }
}
