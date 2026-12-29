"use client"

import { useCallback, useEffect, useState } from "react"
import { useAuth } from "@/context/AuthContext"
import { Button } from "../ui"
import { getSuplementos, marcarSuplemento, type SuplementosData } from "@/app/actions/suplementos"
import { agoraBrasil, ETAPAS, statusDoDia, valeNoDia, type StatusDia, type SuplementoItem } from "@/utils/suplementos"
import { GerenciarModal } from "./GerenciarModal"

const CORES_STATUS: Record<NonNullable<StatusDia>, { cor: string; label: string }> = {
  tudo: { cor: "bg-emerald-100 text-emerald-800", label: "Tomou tudo" },
  parte: { cor: "bg-amber-100 text-amber-800", label: "Tomou parte" },
  nada: { cor: "bg-red-100 text-red-800", label: "Não tomou" },
}

// Meio-dia UTC: somar dias ou formatar nunca muda a data
const paraDate = (dia: string) => new Date(dia + "T12:00:00Z")
const formatar = (dia: string, opcoes: Intl.DateTimeFormatOptions) =>
  paraDate(dia).toLocaleDateString("pt-BR", { ...opcoes, timeZone: "UTC" })
const somarDias = (dia: string, n: number) => new Date(paraDate(dia).getTime() + n * 86_400_000).toISOString().slice(0, 10)
const diasNoMes = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate()
const diaDoMes = (mes: string, n: number) => `${mes}-${String(n).padStart(2, "0")}`

export function SuplementosContent() {
  const { usuario } = useAuth()
  const usuarioId = usuario?.id
  const { dia: hoje } = agoraBrasil()
  const [dia, setDia] = useState(hoje)
  const [data, setData] = useState<SuplementosData | null>(null)
  const [mesCarregado, setMesCarregado] = useState<string | null>(null)
  const [verParceiro, setVerParceiro] = useState(false)
  const [gerenciando, setGerenciando] = useState(false)
  const [salvando, setSalvando] = useState<number[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const mes = dia.slice(0, 7)

  const carregar = useCallback(async () => {
    if (!usuarioId) return
    try {
      return await getSuplementos(usuarioId, diaDoMes(mes, 1), diaDoMes(mes, diasNoMes(mes)))
    } catch (e) {
      console.error("Erro ao carregar suplementos:", e)
      setErro("Não foi possível carregar os suplementos. Recarregue a página.")
    }
  }, [usuarioId, mes])

  const atualizar = async () => {
    const r = await carregar()
    if (r) setData(r)
  }

  useEffect(() => {
    let cancelado = false // trocar de mês rápido não pode deixar a resposta antiga por cima
    carregar().then((r) => {
      if (cancelado || !r) return
      setData(r)
      setMesCarregado(mes)
    })
    return () => {
      cancelado = true
    }
  }, [carregar, mes])

  const alvo = verParceiro ? data?.parceiro : data?.eu
  const pronto = mesCarregado === mes
  const suplementos = alvo?.suplementos ?? []
  const doDia = suplementos.filter((s) => valeNoDia(s, dia))
  const tomados = doDia.filter((s) => s.tomados.includes(dia)).length

  const marcar = async (s: SuplementoItem) => {
    if (!usuarioId) return
    setErro(null)
    setSalvando((ids) => [...ids, s.id])
    const falha = await marcarSuplemento(usuarioId, s.id, dia, !s.tomados.includes(dia)).catch(
      () => "Não foi possível salvar. Tente de novo."
    )
    if (falha) setErro(falha)
    else await atualizar()
    setSalvando((ids) => ids.filter((id) => id !== s.id))
  }

  const irPara = (novo: string) => {
    setErro(null)
    setDia(novo > hoje ? hoje : novo)
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Suplementos</h2>
            <p className="text-slate-500 text-sm">O que tomar em cada horário do dia</p>
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {[false, true].map((parceiro) => (
                <button
                  key={String(parceiro)}
                  onClick={() => setVerParceiro(parceiro)}
                  disabled={parceiro && !data?.parceiro}
                  aria-pressed={verParceiro === parceiro}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all cursor-pointer disabled:opacity-40 ${
                    verParceiro === parceiro ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {parceiro ? (data?.parceiro?.nome ?? "Parceiro") : "Eu"}
                </button>
              ))}
            </div>
            {!verParceiro && data?.eu && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => setGerenciando(true)}
                leftIcon={<span className="material-symbols-outlined text-xl">tune</span>}
              >
                Gerenciar
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-col gap-4">
          {erro && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{erro}</p>}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <BotaoSeta icone="chevron_left" label="Dia anterior" onClick={() => irPara(somarDias(dia, -1))} />
                <div className="text-center">
                  <p className="font-bold text-slate-900">
                    {dia === hoje ? "Hoje, " : ""}
                    {formatar(dia, { weekday: dia === hoje ? undefined : "long", day: "numeric", month: "long" })}
                  </p>
                  {pronto && doDia.length > 0 && <p className="text-xs text-slate-500">{tomados} de {doDia.length} tomados</p>}
                </div>
                <BotaoSeta icone="chevron_right" label="Próximo dia" onClick={() => irPara(somarDias(dia, 1))} disabled={dia >= hoje} />
              </div>

              {!pronto ? (
                !erro && <div className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
              ) : !doDia.length ? (
                <div className="bg-white rounded-2xl p-10 border border-slate-100 shadow-sm flex flex-col items-center text-center gap-3">
                  <span className="material-symbols-outlined text-5xl text-slate-300">pill</span>
                  <p className="text-slate-600">
                    {dia === hoje && !verParceiro ? "Adicione os suplementos que você precisa tomar." : "Nenhum suplemento na lista desse dia."}
                  </p>
                  {dia === hoje && !verParceiro && <Button size="md" onClick={() => setGerenciando(true)}>Adicionar suplementos</Button>}
                </div>
              ) : (
                ETAPAS.map((e) => {
                  const itens = doDia.filter((s) => s.etapa === e.valor)
                  if (!itens.length) return null
                  return (
                    <section key={e.valor} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-sm">
                      <h3 className="flex items-center gap-2 font-bold text-slate-900 mb-2">
                        <span className="material-symbols-outlined text-primary">{e.icone}</span>
                        {e.label}
                        <span className="text-xs font-medium text-slate-500 ml-auto">até {alvo?.limites[e.valor]}</span>
                      </h3>
                      {itens.map((s) => {
                        const tomou = s.tomados.includes(dia)
                        return (
                          <label
                            key={s.id}
                            className={`flex items-center gap-3 px-2 py-3 rounded-lg ${verParceiro ? "" : "cursor-pointer hover:bg-slate-50"}`}
                          >
                            <input
                              type="checkbox"
                              checked={tomou}
                              disabled={verParceiro || salvando.includes(s.id)}
                              onChange={() => marcar(s)}
                              className="w-5 h-5 accent-emerald-600"
                            />
                            <span className={tomou ? "text-slate-400 line-through" : "text-slate-900"}>{s.nome}</span>
                            {s.dose && <span className="text-sm text-slate-500 ml-auto">{s.dose}</span>}
                          </label>
                        )
                      })}
                    </section>
                  )
                })
              )}
            </div>

            <Calendario
              dia={dia}
              hoje={hoje}
              carregando={!pronto}
              status={(d) => (pronto ? statusDoDia(suplementos, d, hoje) : null)}
              onDia={irPara}
            />
          </div>
        </div>
      </div>

      {gerenciando && data?.eu && (
        <GerenciarModal eu={data.eu} onClose={() => setGerenciando(false)} onMudou={atualizar} />
      )}
    </div>
  )
}

function BotaoSeta({ icone, label, onClick, disabled }: { icone: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer disabled:opacity-20 disabled:cursor-default"
    >
      <span className="material-symbols-outlined">{icone}</span>
    </button>
  )
}

interface CalendarioProps {
  dia: string
  hoje: string
  carregando: boolean
  status: (dia: string) => StatusDia
  onDia: (dia: string) => void
}

function Calendario({ dia, hoje, carregando, status, onDia }: CalendarioProps) {
  const mes = dia.slice(0, 7)
  const primeiro = diaDoMes(mes, 1)
  const total = diasNoMes(mes)
  const proximoMes = somarDias(diaDoMes(mes, total), 1)

  return (
    <section aria-label="Calendário" className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <BotaoSeta icone="chevron_left" label="Mês anterior" onClick={() => onDia(somarDias(primeiro, -1))} />
        <p className="font-bold text-slate-900 first-letter:uppercase">{formatar(dia, { month: "long", year: "numeric" })}</p>
        <BotaoSeta
          icone="chevron_right"
          label="Próximo mês"
          onClick={() => onDia(proximoMes.slice(0, 7) === hoje.slice(0, 7) ? hoje : proximoMes)}
          disabled={mes >= hoje.slice(0, 7)}
        />
      </div>
      <div className={`grid grid-cols-7 gap-1 transition-opacity ${carregando ? "opacity-40" : ""}`}>
        {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
          <span key={i} aria-hidden className="text-center text-xs font-medium text-slate-400 py-1">{d}</span>
        ))}
        {Array.from({ length: total }, (_, i) => {
          const d = diaDoMes(mes, i + 1)
          const s = status(d)
          return (
            <button
              key={d}
              onClick={() => onDia(d)}
              disabled={d > hoje}
              aria-label={`${formatar(d, { day: "numeric", month: "long" })}${s ? `: ${CORES_STATUS[s].label}` : ""}`}
              aria-current={d === hoje ? "date" : undefined}
              aria-pressed={d === dia}
              style={i === 0 ? { gridColumnStart: paraDate(primeiro).getUTCDay() + 1 } : undefined}
              className={`h-10 rounded-lg text-sm cursor-pointer disabled:cursor-default disabled:text-slate-300 ${
                s ? CORES_STATUS[s].cor : "text-slate-600 enabled:hover:bg-slate-100"
              } ${d === dia ? "ring-2 ring-primary" : ""} ${d === hoje ? "font-black" : "font-medium"}`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-xs text-slate-500">
        {Object.values(CORES_STATUS).map((c) => (
          <span key={c.label} className="flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded ${c.cor}`} /> {c.label}
          </span>
        ))}
      </div>
    </section>
  )
}
