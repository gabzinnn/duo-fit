"use client"

import { useState } from "react"
import { Button, Modal } from "../ui"
import {
  adicionarSuplemento, editarSuplemento, removerSuplemento, salvarLimites, type UsuarioSuplementos,
} from "@/app/actions/suplementos"
import { ETAPAS, type Etapa, type SuplementoItem } from "@/utils/suplementos"

const inputCls = "w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/40"

interface GerenciarModalProps {
  eu: UsuarioSuplementos
  onClose: () => void
  onMudou: () => Promise<void>
}

export function GerenciarModal({ eu, onClose, onMudou }: GerenciarModalProps) {
  const [form, setForm] = useState<{ id: number | null; nome: string; dose: string; etapas: Etapa[] }>(FORM_VAZIO)
  const [limites, setLimites] = useState(eu.limites)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const emUso = eu.suplementos.filter((s) => s.fim === null)
  const limitesMudaram = ETAPAS.some((e) => limites[e.valor] !== eu.limites[e.valor])

  const executar = async (acao: () => Promise<string | null>) => {
    setSalvando(true)
    setErro(null)
    const falha = await acao().catch(() => "Não foi possível salvar. Tente de novo.")
    setErro(falha)
    if (!falha) await onMudou()
    setSalvando(false)
    return !falha
  }

  const salvarForm = async () => {
    const { id, nome, dose, etapas } = form
    const ok = await executar(() =>
      id === null ? adicionarSuplemento(eu.id, nome, dose, etapas) : editarSuplemento(eu.id, id, nome, dose, etapas[0])
    )
    // Mantém os horários escolhidos: costuma-se cadastrar vários da mesma etapa em sequência
    if (ok) setForm({ ...FORM_VAZIO, etapas: id === null ? etapas : [] })
  }

  const remover = async (s: SuplementoItem) => {
    if ((await executar(() => removerSuplemento(eu.id, s.id))) && form.id === s.id) setForm(FORM_VAZIO)
  }

  const escolherEtapa = (e: Etapa) =>
    setForm((f) => ({
      ...f,
      // Editando, o item é de uma etapa só; adicionando, pode marcar várias
      etapas: f.id !== null ? [e] : f.etapas.includes(e) ? f.etapas.filter((x) => x !== e) : [...f.etapas, e],
    }))

  return (
    <Modal titulo="Gerenciar suplementos" onClose={onClose}>
      <div className="flex flex-col gap-6">
        {erro && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{erro}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            salvarForm()
          }}
          className="flex flex-col gap-3"
        >
          <h4 className="text-sm font-bold text-slate-900">{form.id === null ? "Adicionar" : "Editar"}</h4>
          <div className="flex gap-2">
            <input
              aria-label="Nome"
              placeholder="Nome (ex.: Creatina)"
              required
              maxLength={80}
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              className={inputCls}
            />
            <input
              aria-label="Dose (opcional)"
              placeholder="Dose"
              maxLength={40}
              value={form.dose}
              onChange={(e) => setForm({ ...form, dose: e.target.value })}
              className={`${inputCls} max-w-28`}
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {ETAPAS.map((e) => (
              <button
                key={e.valor}
                type="button"
                aria-pressed={form.etapas.includes(e.valor)}
                onClick={() => escolherEtapa(e.valor)}
                className={`h-10 rounded-lg text-sm font-medium border cursor-pointer ${
                  form.etapas.includes(e.valor) ? "border-primary bg-primary/10 text-primary" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={salvando || !form.nome.trim() || !form.etapas.length} fullWidth>
              {form.id === null ? "Adicionar" : "Salvar"}
            </Button>
            {form.id !== null && <Button type="button" size="sm" variant="ghost" onClick={() => setForm(FORM_VAZIO)}>Cancelar</Button>}
          </div>
        </form>

        {emUso.length > 0 && (
          <section className="flex flex-col gap-3">
            <h4 className="text-sm font-bold text-slate-900">Em uso</h4>
            {ETAPAS.map((e) => {
              const itens = emUso.filter((s) => s.etapa === e.valor)
              if (!itens.length) return null
              return (
                <div key={e.valor}>
                  <p className="text-xs font-medium text-slate-500">{e.label}</p>
                  {itens.map((s) => (
                    <div key={s.id} className="flex items-center gap-1 text-sm text-slate-900">
                      <span className="flex-1 min-w-0 truncate">
                        {s.nome} {s.dose && <span className="text-slate-500">{s.dose}</span>}
                      </span>
                      <button
                        aria-label={`Editar ${s.nome} (${e.label})`}
                        disabled={salvando}
                        onClick={() => setForm({ id: s.id, nome: s.nome, dose: s.dose ?? "", etapas: [s.etapa] })}
                        className="p-2 flex rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                      >
                        <span className="material-symbols-outlined text-xl">edit</span>
                      </button>
                      <button
                        aria-label={`Remover ${s.nome} (${e.label})`}
                        disabled={salvando}
                        onClick={() => remover(s)}
                        className="p-2 flex rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer disabled:opacity-40"
                      >
                        <span className="material-symbols-outlined text-xl">delete</span>
                      </button>
                    </div>
                  ))}
                </div>
              )
            })}
            <p className="text-xs text-slate-500">Mudanças valem a partir de hoje. Os dias anteriores não mudam.</p>
          </section>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            executar(() => salvarLimites(eu.id, limites))
          }}
          className="flex flex-col gap-3"
        >
          <h4 className="text-sm font-bold text-slate-900">Avisar na home depois de</h4>
          <div className="grid grid-cols-2 gap-3">
            {ETAPAS.map((e) => (
              <label key={e.valor} className="flex flex-col gap-1 text-xs font-medium text-slate-500">
                {e.label}
                <input
                  type="time"
                  required
                  value={limites[e.valor]}
                  onChange={(ev) => setLimites({ ...limites, [e.valor]: ev.target.value })}
                  className={inputCls}
                />
              </label>
            ))}
          </div>
          <Button type="submit" size="sm" variant="secondary" disabled={salvando || !limitesMudaram}>Salvar horários</Button>
        </form>
      </div>
    </Modal>
  )
}

const FORM_VAZIO = { id: null, nome: "", dose: "", etapas: [] as Etapa[] }
