"use client"

import { useEffect, useRef, useState } from "react"
import { useAuth } from "@/context/AuthContext"
import { useGravador } from "@/utils/useGravador"
import {
  conversar, transcreverAudio,
  type GraficoAssistente, type MensagemAssistente, type PropostaAssistente,
} from "@/app/actions/assistente"
import { ConexaoMcp } from "./ConexaoMcp"
import { GraficoCard } from "./GraficoCard"
import { PropostaCard, type StatusProposta } from "./PropostaCard"

const SUGESTOES = [
  "No almoço de hoje comi 150 g de arroz, 100 g de feijão e 120 g de frango grelhado",
  "Fiz 40 minutos de corrida ontem",
  "Gráfico das nossas calorias por dia nos últimos 30 dias",
  "Adicione ao banco os macros de paçoca",
]

interface Mensagem extends MensagemAssistente {
  graficos?: GraficoAssistente[]
  propostas?: (PropostaAssistente & { status: StatusProposta })[]
}

const STATUS_HISTORICO = { pendente: "aguardando confirmação", salvo: "confirmado e salvo", descartado: "descartado, não salvo" }

// O modelo não vê os cartões: conta para ele em que pé cada um ficou
const paraHistorico = (m: Mensagem): MensagemAssistente => ({
  role: m.role,
  texto: [
    m.texto,
    ...(m.propostas ?? []).map((p) =>
      `[Cartão "${p.previa.titulo}: ${p.previa.linhas.map((l) => l.texto).join("; ")}": ${STATUS_HISTORICO[p.status]}]`
    ),
    ...(m.graficos ?? []).map((g) => `[Cartão gráfico "${g.titulo}": exibido]`),
  ].join("\n").slice(0, 6000),
})

// ponytail: conversa só em memória (some ao sair da tela), igual ao chat de Evolução
export function AssistenteContent() {
  const { logout } = useAuth()
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [texto, setTexto] = useState("")
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<{ texto: string; semSessao?: boolean } | null>(null)
  const fimRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [mensagens, ocupado])

  const enviar = async (pergunta: string) => {
    if (!pergunta.trim() || ocupado) return
    const novas: Mensagem[] = [...mensagens, { role: "user", texto: pergunta.trim().slice(0, 4000) }]
    setErro(null)
    setTexto("")
    setMensagens(novas)
    setOcupado("Pensando...")
    const falhar = (motivo: string, semSessao?: boolean) => {
      // Devolve o texto para a caixa, para tentar de novo sem redigitar
      setMensagens(mensagens)
      setTexto(pergunta)
      setErro({ texto: motivo, semSessao })
    }
    try {
      const r = await conversar(novas.slice(-20).map(paraHistorico))
      if (r.success) {
        const propostas = r.propostas.map((p) => ({ ...p, status: "pendente" as const }))
        setMensagens([...novas, { role: "assistant", texto: r.texto, graficos: r.graficos, propostas }])
      } else falhar(r.error, r.semSessao)
    } catch {
      falhar("Sem resposta do servidor. Tente de novo.")
    } finally {
      setOcupado(null)
    }
  }

  const { gravando, iniciar, parar } = useGravador(
    async (audio, mimeType) => {
      setErro(null)
      setOcupado("Transcrevendo...")
      try {
        const r = await transcreverAudio(audio, mimeType)
        if (r.success && r.texto) setTexto((t) => [t, r.texto].filter(Boolean).join(" "))
        else setErro({ texto: r.error ?? "Não ouvi nada na gravação" })
      } catch {
        setErro({ texto: "Não consegui transcrever o áudio" })
      } finally {
        setOcupado(null)
      }
    },
    (m) => setErro({ texto: m })
  )

  const mudarStatus = (iMsg: number, iProp: number, status: StatusProposta) =>
    setMensagens((ms) =>
      ms.map((m, i) => (i !== iMsg ? m : { ...m, propostas: m.propostas?.map((p, j) => (j === iProp ? { ...p, status } : p)) }))
    )

  return (
    <div className="flex-1 min-h-0 w-full max-w-3xl mx-auto flex flex-col p-4 lg:p-8 gap-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Assistente</h1>
        <p className="text-sm text-slate-500">Registre refeições e exercícios, adicione alimentos ou peça gráficos</p>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3" aria-live="polite">
        {!mensagens.length && (
          <div className="flex flex-col gap-2 mt-auto">
            {SUGESTOES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTexto(s)}
                className="text-left text-sm px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-600 hover:border-primary hover:text-slate-900 cursor-pointer"
              >
                {s}
              </button>
            ))}
            <ConexaoMcp />
          </div>
        )}
        {mensagens.map((m, i) => (
          <div key={i} className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}>
            <p
              className={`max-w-[85%] px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap ${
                m.role === "user" ? "bg-primary/15 text-slate-900" : "bg-white border border-slate-100 text-slate-800"
              }`}
            >
              {m.texto.replace(/\*\*/g, "")}
            </p>
            {m.graficos?.map((g, j) => <GraficoCard key={j} grafico={g} />)}
            {m.propostas?.map((p, j) => (
              <PropostaCard key={j} proposta={p} status={p.status} onStatus={(s) => mudarStatus(i, j, s)} />
            ))}
          </div>
        ))}
        {ocupado && <p className="self-start px-4 py-2 text-slate-500 text-sm animate-pulse">{ocupado}</p>}
        <div ref={fimRef} />
      </div>

      {erro && (
        <p role="alert" className="text-sm text-red-600">
          {erro.texto}{" "}
          {erro.semSessao && (
            <button type="button" onClick={logout} className="underline font-medium cursor-pointer">
              Entrar de novo
            </button>
          )}
        </p>
      )}

      <form
        className="flex gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault()
          enviar(texto)
        }}
      >
        <button
          type="button"
          onClick={gravando ? parar : iniciar}
          disabled={!!ocupado}
          aria-label={gravando ? "Parar gravação" : "Gravar áudio"}
          className={`h-12 w-12 shrink-0 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-40 ${
            gravando ? "bg-red-500 text-white animate-pulse" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <span className="material-symbols-outlined">{gravando ? "stop" : "mic"}</span>
        </button>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              enviar(texto)
            }
          }}
          rows={Math.min(5, Math.max(1, texto.split("\n").length, Math.ceil(texto.length / 60)))}
          maxLength={4000}
          aria-label="Mensagem"
          placeholder={gravando ? "Gravando..." : "O que você comeu ou treinou?"}
          className="flex-1 min-h-12 px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <button
          type="submit"
          disabled={!!ocupado || !texto.trim()}
          aria-label="Enviar"
          className="h-12 w-12 shrink-0 rounded-xl bg-primary text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
        >
          <span className="material-symbols-outlined">send</span>
        </button>
      </form>
    </div>
  )
}
