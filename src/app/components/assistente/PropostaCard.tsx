"use client"

import { useState } from "react"
import { confirmarProposta, type PropostaAssistente } from "@/app/actions/assistente"

export type StatusProposta = "pendente" | "salvo" | "descartado"

interface PropostaCardProps {
  proposta: PropostaAssistente
  status: StatusProposta
  onStatus: (status: StatusProposta) => void
}

export function PropostaCard({ proposta, status, onStatus }: PropostaCardProps) {
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const { previa } = proposta

  const confirmar = async () => {
    setSalvando(true)
    setErro(null)
    try {
      const r = await confirmarProposta(proposta.ferramenta, proposta.args)
      if (r.success) onStatus("salvo")
      else setErro(r.error ?? "Não foi possível salvar")
    } catch {
      setErro("Sem resposta do servidor. Confira no histórico se foi salvo antes de tentar de novo.")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="w-full bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
      <h3 className="font-bold text-slate-900 text-sm mb-3">{previa.titulo}</h3>
      <ul className="flex flex-col gap-2">
        {previa.linhas.map((l, i) => (
          <li key={i} className="text-sm">
            <p className="text-slate-900 font-medium">{l.texto}</p>
            <p className="text-xs text-slate-500">
              {l.detalhe}
              {l.url && (
                <>
                  {" · "}
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    fonte
                  </a>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
      {previa.total && <p className="mt-3 pt-3 border-t border-slate-100 text-sm font-bold text-slate-900">Total: {previa.total}</p>}

      {status === "pendente" ? (
        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={confirmar}
            disabled={salvando}
            className="flex-1 h-10 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary-dark transition-colors cursor-pointer disabled:opacity-50"
          >
            {salvando ? "Salvando..." : "Confirmar"}
          </button>
          <button
            type="button"
            onClick={() => onStatus("descartado")}
            disabled={salvando}
            className="px-4 h-10 rounded-xl bg-slate-100 text-slate-600 text-sm hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            Descartar
          </button>
        </div>
      ) : (
        <p role="status" className={`mt-3 text-sm font-medium ${status === "salvo" ? "text-green-700" : "text-slate-500"}`}>
          {status === "salvo" ? "Salvo" : "Descartado"}
        </p>
      )}
      {erro && <p role="alert" className="mt-2 text-xs text-red-600">{erro}</p>}
    </section>
  )
}
