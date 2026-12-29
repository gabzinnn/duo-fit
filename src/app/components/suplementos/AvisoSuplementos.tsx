"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useAuth } from "@/context/AuthContext"
import { getSuplementos, marcarSuplemento, type UsuarioSuplementos } from "@/app/actions/suplementos"
import { agoraBrasil, atrasados } from "@/utils/suplementos"

export function AvisoSuplementos() {
  const { usuario } = useAuth()
  const usuarioId = usuario?.id
  const [eu, setEu] = useState<UsuarioSuplementos | null>(null)
  const [agora, setAgora] = useState(agoraBrasil)
  const [erro, setErro] = useState<string | null>(null)

  // Sem lembrete é melhor do que derrubar a home, então falha de carga só vai para o console
  const carregar = useCallback(() => {
    if (!usuarioId) return
    return getSuplementos(usuarioId, agora.dia, agora.dia)
      .then((r) => setEu(r.eu))
      .catch((e) => console.error("Erro ao carregar suplementos:", e))
  }, [usuarioId, agora.dia])

  useEffect(() => {
    carregar()
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return
      setAgora(agoraBrasil())
      carregar()
    }
    const relogio = setInterval(() => setAgora(agoraBrasil()), 60_000)
    document.addEventListener("visibilitychange", aoVoltar)
    return () => {
      clearInterval(relogio)
      document.removeEventListener("visibilitychange", aoVoltar)
    }
  }, [carregar])

  const grupos = eu ? atrasados(eu.suplementos, eu.limites, agora) : []
  if (!eu || !grupos.length) return null

  const tomar = async (ids: number[]) => {
    setErro(null)
    const erros = await Promise.all(
      ids.map((id) => marcarSuplemento(eu.id, id, agora.dia, true).catch(() => "Não foi possível salvar. Tente de novo."))
    )
    setErro(erros.find((e) => e) ?? null)
    await carregar()
  }

  return (
    <section aria-label="Suplementos atrasados" className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="material-symbols-outlined text-amber-600">pill</span>
        <h3 className="font-bold text-slate-900 flex-1">Hora dos suplementos</h3>
        <Link href="/suplementos" className="text-sm font-medium text-primary hover:underline">Ver todos</Link>
      </div>
      {grupos.map(({ etapa, itens }) => (
        <div key={etapa.valor} className="flex items-center justify-between gap-3">
          <p className="text-sm text-slate-700 min-w-0">
            <b>{etapa.label}</b> <span className="text-slate-500">(até {eu.limites[etapa.valor]})</span>:{" "}
            {itens.map((i) => (i.dose ? `${i.nome} (${i.dose})` : i.nome)).join(", ")}
          </p>
          <BotaoTomei etapa={etapa.label} onClick={() => tomar(itens.map((i) => i.id))} />
        </div>
      ))}
      {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
    </section>
  )
}

function BotaoTomei({ etapa, onClick }: { etapa: string; onClick: () => Promise<void> }) {
  const [salvando, setSalvando] = useState(false)
  return (
    <button
      disabled={salvando}
      aria-label={`Marcar ${etapa} como tomado`}
      onClick={async () => {
        setSalvando(true)
        await onClick()
        setSalvando(false)
      }}
      className="shrink-0 h-10 px-4 rounded-lg bg-white border border-amber-300 text-sm font-bold text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-50"
    >
      {salvando ? "..." : "Tomei"}
    </button>
  )
}
