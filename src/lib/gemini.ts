import { GoogleGenerativeAI, type GenerativeModel } from "@google/generative-ai"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "")

// Tenta os modelos do mais novo ao mais velho; se um estiver sobrecarregado (503), sem cota do free tier (429)
// ou não existir mais (404), cai para o próximo.
// ponytail: lista manual; conferir https://ai.google.dev/gemini-api/docs/deprecations quando começar a dar 404.
const MODELOS = [
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
]

export async function gerarComFallback(request: Parameters<GenerativeModel["generateContent"]>[0]) {
    for (let i = 0; ; i++) {
        try {
            return await genAI.getGenerativeModel({ model: MODELOS[i] }).generateContent(request)
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error)
            if (i === MODELOS.length - 1 || !/503|429|404|overload|unavailable|high demand|quota|not found/i.test(msg)) throw error
            console.warn(`${MODELOS[i]} indisponível, usando ${MODELOS[i + 1]}:`, msg)
        }
    }
}
