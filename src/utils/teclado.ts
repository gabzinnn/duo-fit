import { useEffect, type KeyboardEvent } from "react"

// Fecha modais/menus com Esc. Passe null/false quando não houver nada aberto.
export function useEscape(onEscape: (() => void) | null | false | undefined) {
    useEffect(() => {
        if (!onEscape) return
        const handler = (e: globalThis.KeyboardEvent) => {
            if (e.key === "Escape") onEscape()
        }
        window.addEventListener("keydown", handler)
        return () => window.removeEventListener("keydown", handler)
    }, [onEscape])
}

// Para elementos clicáveis que não podem ser <button> (ex.: contêm outros botões ou são <g> de SVG):
// <div role="button" tabIndex={0} onClick={fn} onKeyDown={ativarComTeclado(fn)}>
export const ativarComTeclado = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return // Enter num botão filho é dele
    if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        fn()
    }
}
