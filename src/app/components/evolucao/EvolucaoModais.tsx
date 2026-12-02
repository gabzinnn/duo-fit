"use client"

import { useState, type ReactNode } from "react"
import { Button } from "../ui"
import {
  salvarMedicoes, toggleParametro, criarParametroCustom, atualizarMeta, excluirParametroCustom,
  type ParametroEvolucao,
} from "@/app/actions/evolucao"
import { PARAMETROS_PADRAO } from "@/utils/evolucao"
import { useEscape } from "@/utils/teclado"

const inputCls = "w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/40"

// Aceita "80,5" e "80.5"; vazio = null
const parseNum = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")))

function Modal({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-900">{titulo}</h3>
          <button onClick={onClose} aria-label="Fechar" className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}

// ==========================
// Registrar medição
// ==========================

interface MedicaoModalProps {
  usuarioId: number
  parametros: ParametroEvolucao[] // só os ativos
  dataInicial: string
  onClose: () => void
  onSalvo: () => void
}

export function MedicaoModal({ usuarioId, parametros, dataInicial, onClose, onSalvo }: MedicaoModalProps) {
  const valoresDoDia = (data: string) =>
    Object.fromEntries(parametros.map((p) => [p.id, String(p.medicoes.find((m) => m.data === data)?.valor ?? "")]))

  const [data, setData] = useState(dataInicial)
  const [valores, setValores] = useState<Record<number, string>>(() => valoresDoDia(dataInicial))
  const [salvando, setSalvando] = useState(false)

  const invalido = parametros.some((p) => {
    const n = parseNum(valores[p.id] ?? "")
    return n !== null && !Number.isFinite(n)
  })

  const salvar = async () => {
    setSalvando(true)
    const existentes = valoresDoDia(data)
    await salvarMedicoes(
      usuarioId,
      data,
      parametros
        .filter((p) => (valores[p.id] ?? "") !== existentes[p.id]) // só o que mudou
        .map((p) => ({ parametroId: p.id, valor: parseNum(valores[p.id] ?? "") }))
    )
    setSalvando(false)
    onSalvo()
  }

  return (
    <Modal titulo="Registrar medição" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Data
          <input
            type="date"
            value={data}
            onChange={(e) => {
              setData(e.target.value)
              setValores(valoresDoDia(e.target.value))
            }}
            className={inputCls}
          />
        </label>
        {parametros.map((p, i) => (
          <label key={p.id} className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            {p.nome} <span className="sr-only">em</span>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                placeholder="—"
                value={valores[p.id] ?? ""}
                onChange={(e) => setValores((v) => ({ ...v, [p.id]: e.target.value }))}
                autoFocus={i === 0}
                onKeyDown={(e) => e.key === "Enter" && !invalido && !salvando && salvar()}
                className={`${inputCls} pr-12`}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{p.unidade}</span>
            </div>
          </label>
        ))}
        <p className="text-xs text-slate-400">Deixe em branco para não registrar (ou apagar o valor daquele dia).</p>
        <Button onClick={salvar} isLoading={salvando} disabled={invalido} fullWidth>
          Salvar
        </Button>
      </div>
    </Modal>
  )
}

// ==========================
// Gerenciar parâmetros
// ==========================

interface ParametrosModalProps {
  usuarioId: number
  parametros: ParametroEvolucao[] // todos, inclusive inativos
  onClose: () => void
  onMudou: () => void
}

export function ParametrosModal({ usuarioId, parametros, onClose, onMudou }: ParametrosModalProps) {
  const [novoNome, setNovoNome] = useState("")
  const [novaUnidade, setNovaUnidade] = useState("cm")
  const [ocupado, setOcupado] = useState(false)

  const executar = async (acao: () => Promise<unknown>) => {
    setOcupado(true)
    await acao()
    setOcupado(false)
    onMudou()
  }

  const linhaMeta = (p: ParametroEvolucao) => (
    <input
      type="text"
      inputMode="decimal"
      placeholder="Meta"
      defaultValue={p.meta ?? ""}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onBlur={(e) => {
        const meta = parseNum(e.target.value)
        if (meta !== p.meta && (meta === null || Number.isFinite(meta))) executar(() => atualizarMeta(usuarioId, p.id, meta))
      }}
      className="w-20 px-2 py-1 rounded-md border border-slate-200 text-xs text-right focus:outline-none focus:ring-2 focus:ring-primary/40"
    />
  )

  const customs = parametros.filter((p) => p.chave === null)

  return (
    <Modal titulo="Parâmetros acompanhados" onClose={onClose}>
      <div className={`flex flex-col gap-6 ${ocupado ? "opacity-60 pointer-events-none" : ""}`}>
        <section className="flex flex-col gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Catálogo</h4>
          {PARAMETROS_PADRAO.map((padrao) => {
            const p = parametros.find((x) => x.chave === padrao.chave)
            const ativo = !!p?.ativo
            return (
              <div key={padrao.chave} className="flex items-center gap-3 py-1">
                <label className="flex items-center gap-3 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ativo}
                    onChange={() => executar(() => toggleParametro(usuarioId, padrao.chave))}
                    className="w-4 h-4 accent-primary"
                  />
                  <span className="text-sm text-slate-800">{padrao.nome}</span>
                  <span className="text-xs text-slate-400">{padrao.unidade}</span>
                </label>
                {ativo && p && linhaMeta(p)}
              </div>
            )
          })}
        </section>

        <section className="flex flex-col gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Personalizados</h4>
          {customs.map((p) => (
            <div key={p.id} className="flex items-center gap-3 py-1">
              <span className="text-sm text-slate-800 flex-1">
                {p.nome} <span className="text-xs text-slate-400">{p.unidade}</span>
              </span>
              {linhaMeta(p)}
              <button
                onClick={() => confirm(`Excluir "${p.nome}" e todas as medições?`) && executar(() => excluirParametroCustom(usuarioId, p.id))}
                aria-label={`Excluir ${p.nome}`}
                className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">delete</span>
              </button>
            </div>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!novoNome.trim()) return
              executar(() => criarParametroCustom(usuarioId, novoNome, novaUnidade)).then(() => setNovoNome(""))
            }}
          >
            <input placeholder="Ex: Antebraço" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} className={inputCls} />
            <input placeholder="un." value={novaUnidade} onChange={(e) => setNovaUnidade(e.target.value)} className={`${inputCls} w-20`} />
            <Button type="submit" size="sm" variant="secondary">Criar</Button>
          </form>
        </section>
      </div>
    </Modal>
  )
}
