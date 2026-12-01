"use client"

import { useEffect, useRef, useState } from "react"
import { perguntarEvolucao, type MensagemChat } from "@/app/actions/evolucao"

const SUGESTOES = [
  "Estou no ritmo da minha meta?",
  "Como está minha composição corporal?",
  "Minha alimentação está batendo com a evolução do peso?",
]

interface EvolucaoChatProps {
  usuarioId: number
  incluirParceiro: boolean
}

// ponytail: conversa só em memória (some ao sair da tela), como combinado
export function EvolucaoChat({ usuarioId, incluirParceiro }: EvolucaoChatProps) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([])
  const [texto, setTexto] = useState("")
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const fimRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [mensagens, carregando])

  const enviar = async (pergunta: string) => {
    if (!pergunta.trim() || carregando) return
    setErro(null)
    setTexto("")
    setMensagens((m) => [...m, { role: "user", texto: pergunta }])
    setCarregando(true)
    const r = await perguntarEvolucao(usuarioId, incluirParceiro, mensagens, pergunta)
    setCarregando(false)
    if (r.success && r.resposta) setMensagens((m) => [...m, { role: "model", texto: r.resposta! }])
    else setErro(r.error ?? "Não consegui responder agora")
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm flex flex-col h-[520px]">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
        <span className="material-symbols-outlined text-primary">auto_awesome</span>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Pergunte à IA</h3>
          <p className="text-xs text-slate-500">
            Usa suas medições e calorias{incluirParceiro ? " + as do parceiro" : ""} como contexto
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        {!mensagens.length && (
          <div className="flex flex-col gap-2 mt-auto">
            {SUGESTOES.map((s) => (
              <button
                key={s}
                onClick={() => enviar(s)}
                className="text-left text-sm px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:border-primary hover:text-slate-900 cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {mensagens.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${
              m.role === "user" ? "self-end bg-primary/15 text-slate-900 rounded-br-sm" : "self-start bg-slate-100 text-slate-800 rounded-bl-sm"
            }`}
          >
            {/* ponytail: Gemini às vezes manda **negrito**; só tira os asteriscos em vez de renderizar markdown */}
            {m.texto.replace(/\*\*/g, "")}
          </div>
        ))}
        {carregando && <div className="self-start px-3 py-2 rounded-2xl bg-slate-100 text-slate-400 text-sm animate-pulse">Pensando…</div>}
        {erro && <p className="text-xs text-red-500">{erro}</p>}
        <div ref={fimRef} />
      </div>

      <form
        className="p-3 border-t border-slate-100 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          enviar(texto)
        }}
      >
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex: quanto falta pra minha meta?"
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <button
          type="submit"
          disabled={carregando || !texto.trim()}
          aria-label="Enviar"
          className="px-3 rounded-lg bg-primary text-[#101519] disabled:opacity-40 cursor-pointer"
        >
          <span className="material-symbols-outlined">send</span>
        </button>
      </form>
    </div>
  )
}
