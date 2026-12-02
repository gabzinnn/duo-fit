"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/context/AuthContext"
import { useDate } from "@/context/DateContext"
import { Button } from "../ui"
import {
  getEvolucaoData, atualizarAltura, type EvolucaoData, type ParametroEvolucao, type UsuarioEvolucao,
} from "@/app/actions/evolucao"
import {
  variacao, ritmoSemanal, previsaoMeta, progressoMeta, mediaMovel, imc, faixaImc, composicao, cruzarCalorias,
} from "@/utils/evolucao"
import { EvolucaoChart, type SerieEvolucao } from "./EvolucaoChart"
import { EvolucaoChat } from "./EvolucaoChat"
import { BodyMap } from "./BodyMap"
import { MedicaoModal, ParametrosModal } from "./EvolucaoModais"

type Modo = "eu" | "parceiro" | "comparar"

const COR_HEX = { AMARELO: "#ffb900", ROXO: "#9333ea" } as const

// Identifica "o mesmo parâmetro" entre os dois usuários (catálogo pela chave, personalizado pelo nome)
const idComparavel = (p: ParametroEvolucao) => p.chave ?? `custom:${p.nome.trim().toLowerCase()}`

const fmt = (n: number, casas = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas })
const comSinal = (n: number, casas = 1) => `${n > 0 ? "+" : ""}${fmt(n, casas)}`
const dataBr = (key: string) => key.split("-").reverse().join("/")

export function EvolucaoContent() {
  const { usuario } = useAuth()
  const { selectedDateKey } = useDate()
  const [data, setData] = useState<EvolucaoData>({ eu: null, parceiro: null })
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [modo, setModo] = useState<Modo>("eu")
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [modal, setModal] = useState<"medicao" | "parametros" | null>(null)

  const refresh = () => setRefreshKey((k) => k + 1)

  useEffect(() => {
    getEvolucaoData(usuario?.id ?? null).then((r) => {
      setData(r)
      setLoading(false)
    })
  }, [usuario?.id, refreshKey])

  const { eu, parceiro } = data
  const alvo = modo === "parceiro" ? parceiro : eu
  const ativos = alvo?.parametros.filter((p) => p.ativo) ?? []
  const atual = ativos.find((p) => idComparavel(p) === selecionado) ?? ativos[0]

  const series: SerieEvolucao[] = []
  if (atual && alvo) {
    if (modo === "comparar") {
      for (const u of [eu, parceiro]) {
        const p = u?.parametros.find((x) => x.ativo && idComparavel(x) === idComparavel(atual))
        if (u && p) series.push({ nome: u.nome, cor: COR_HEX[u.cor], pontos: p.medicoes })
      }
    } else {
      series.push({ nome: atual.nome, cor: COR_HEX[alvo.cor], pontos: atual.medicoes })
      if (atual.medicoes.length >= 3) series.push({ nome: "Média 7 dias", cor: "#94a3b8", pontos: mediaMovel(atual.medicoes), tracejada: true })
    }
  }

  const modos: { valor: Modo; label: string }[] = [
    { valor: "eu", label: "Eu" },
    { valor: "parceiro", label: parceiro?.nome ?? "Parceiro" },
    { valor: "comparar", label: "Comparar" },
  ]

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Evolução</h2>
            <p className="text-slate-500 text-sm">Medidas corporais, tendências e metas</p>
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {modos.map((m) => (
                <button
                  key={m.valor}
                  onClick={() => setModo(m.valor)}
                  disabled={m.valor !== "eu" && !parceiro}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all cursor-pointer disabled:opacity-40 ${
                    modo === m.valor ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {modo === "eu" && eu && (
              <>
                <Button variant="secondary" onClick={() => setModal("parametros")} leftIcon={<span className="material-symbols-outlined text-xl">tune</span>}>
                  Parâmetros
                </Button>
                <Button
                  onClick={() => setModal("medicao")}
                  disabled={!ativos.length}
                  leftIcon={<span className="material-symbols-outlined text-xl">add</span>}
                >
                  Registrar
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          {loading ? (
            <div className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
          ) : !alvo ? null : !ativos.length ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-100 shadow-sm flex flex-col items-center text-center gap-3">
              <span className="material-symbols-outlined text-5xl text-slate-300">monitoring</span>
              {modo === "eu" ? (
                <>
                  <p className="text-slate-600">Escolha o que você quer acompanhar: peso, % de gordura, medidas…</p>
                  <Button onClick={() => setModal("parametros")}>Escolher parâmetros</Button>
                </>
              ) : (
                <p className="text-slate-600">{alvo.nome} ainda não acompanha nenhuma medida.</p>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {ativos.map((p) => (
                  <StatCard
                    key={p.id}
                    parametro={p}
                    ativo={p === atual}
                    cor={COR_HEX[alvo.cor]}
                    onClick={() => setSelecionado(idComparavel(p))}
                  />
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 flex flex-col gap-6">
                  {atual && (
                    <EvolucaoChart
                      titulo={modo === "comparar" ? `${atual.nome}: comparativo` : atual.nome}
                      unidade={atual.unidade}
                      series={series}
                      meta={modo === "comparar" ? null : atual.meta}
                    />
                  )}
                  <div className="grid md:grid-cols-2 gap-6">
                    {(modo === "comparar" ? [eu, parceiro] : [alvo]).map((u) =>
                      u ? <ResumoCards key={u.id} u={u} editavel={u.id === eu?.id} mostrarNome={modo === "comparar"} onMudou={refresh} /> : null
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-6">
                  <BodyMap
                    usuarios={(modo === "comparar" ? [eu, parceiro] : [alvo]).filter((u) => !!u)}
                    selecionado={atual ? idComparavel(atual) : null}
                    onSelect={setSelecionado}
                  />
                  {usuario && <EvolucaoChat usuarioId={usuario.id} incluirParceiro={modo !== "eu"} />}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {modal === "medicao" && eu && (
        <MedicaoModal
          usuarioId={eu.id}
          parametros={eu.parametros.filter((p) => p.ativo)}
          dataInicial={selectedDateKey}
          onClose={() => setModal(null)}
          onSalvo={() => {
            setModal(null)
            refresh()
          }}
        />
      )}
      {modal === "parametros" && eu && (
        <ParametrosModal usuarioId={eu.id} parametros={eu.parametros} onClose={() => setModal(null)} onMudou={refresh} />
      )}
    </div>
  )
}

function StatCard({ parametro: p, ativo, cor, onClick }: { parametro: ParametroEvolucao; ativo: boolean; cor: string; onClick: () => void }) {
  const m = p.medicoes
  const ultimo = m[m.length - 1]
  const v30 = variacao(m, 30)
  const ritmo = ritmoSemanal(m)
  const progresso = p.meta !== null ? progressoMeta(m, p.meta) : null
  const previsao = p.meta !== null ? previsaoMeta(m, p.meta) : null
  // Sem meta não dá pra saber se subir é bom; com meta, verde = indo na direção dela
  const corDelta =
    v30 === null || v30 === 0 || p.meta === null || !ultimo
      ? "text-slate-500"
      : Math.sign(v30) === Math.sign(p.meta - ultimo.valor + v30) ? "text-emerald-600" : "text-red-500"

  return (
    <button
      onClick={onClick}
      className={`text-left bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer ${
        ativo ? "border-2" : "border-slate-100 hover:border-slate-300"
      }`}
      style={ativo ? { borderColor: cor } : undefined}
    >
      <p className="text-xs font-medium text-slate-500 truncate">{p.nome}</p>
      <p className="text-2xl font-black text-slate-900 mt-1">
        {ultimo ? fmt(ultimo.valor) : "—"} <span className="text-sm font-medium text-slate-400">{p.unidade}</span>
      </p>
      <div className="flex flex-wrap gap-x-2 text-xs mt-1">
        {v30 !== null && <span className={`font-semibold ${corDelta}`}>{comSinal(v30)} em 30d</span>}
        {ritmo !== null && <span className="text-slate-400">{comSinal(ritmo, 2)}/sem</span>}
        {!ultimo && <span className="text-slate-400">sem registros</span>}
      </div>
      {progresso !== null && (
        <div className="mt-3">
          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progresso * 100}%` }} />
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Meta {fmt(p.meta!)} · {progresso >= 1 ? "atingida!" : previsao ? `previsão ${dataBr(previsao)}` : "fora do ritmo"}
          </p>
        </div>
      )}
    </button>
  )
}

function ResumoCards({ u, editavel, mostrarNome, onMudou }: { u: UsuarioEvolucao; editavel: boolean; mostrarNome: boolean; onMudou: () => void }) {
  const peso = u.parametros.find((p) => p.chave === "peso")?.medicoes ?? []
  const gordura = u.parametros.find((p) => p.chave === "gordura")?.medicoes ?? []
  const pesoAtual = peso.at(-1)?.valor
  const gorduraAtual = gordura.at(-1)?.valor
  const valorImc = pesoAtual && u.altura ? imc(pesoAtual, u.altura) : null
  const comp = pesoAtual && gorduraAtual !== undefined ? composicao(pesoAtual, gorduraAtual) : null
  const cruz = cruzarCalorias(peso, u.calorias)
  const cor = COR_HEX[u.cor]

  return (
    <>
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          {mostrarNome && <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cor }} />}
          Composição {mostrarNome && <span className="font-medium text-slate-500">· {u.nome}</span>}
        </h3>
        {!pesoAtual ? (
          <p className="text-sm text-slate-500 mt-3">Ative e registre o <b>Peso</b> para ver IMC e composição.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 mt-4 text-sm">
            <div>
              <dt className="text-slate-500 text-xs">IMC</dt>
              <dd className="font-bold text-slate-900">
                {valorImc ? <>{fmt(valorImc)} <span className="text-xs font-medium text-slate-500">{faixaImc(valorImc)}</span></> : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 text-xs">Altura</dt>
              <dd>
                {editavel ? (
                  <input
                    type="number"
                    placeholder="cm"
                    defaultValue={u.altura ?? ""}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const v = e.target.value ? Number(e.target.value) : null
                      if (v !== u.altura && (v === null || (v > 50 && v < 250))) atualizarAltura(u.id, v).then(onMudou)
                    }}
                    className="w-20 px-2 py-0.5 rounded-md border border-slate-200 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                ) : (
                  <span className="font-bold text-slate-900">{u.altura ? `${u.altura} cm` : "—"}</span>
                )}
              </dd>
            </div>
            {comp ? (
              <>
                <div>
                  <dt className="text-slate-500 text-xs">Massa magra</dt>
                  <dd className="font-bold text-slate-900">{fmt(comp.massaMagra)} kg</dd>
                </div>
                <div>
                  <dt className="text-slate-500 text-xs">Massa gorda</dt>
                  <dd className="font-bold text-slate-900">{fmt(comp.massaGorda)} kg</dd>
                </div>
              </>
            ) : (
              <p className="col-span-2 text-xs text-slate-400">Registre a % de gordura para ver massa magra e gorda.</p>
            )}
          </dl>
        )}
      </div>

      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          {mostrarNome && <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cor }} />}
          Calorias × Peso <span className="text-xs font-medium text-slate-400">30 dias</span>
        </h3>
        {!cruz ? (
          <p className="text-sm text-slate-500 mt-3">Precisa de pelo menos 2 pesagens e calorias registradas no período.</p>
        ) : (
          <dl className="grid grid-cols-3 gap-3 mt-4 text-sm">
            <div>
              <dt className="text-slate-500 text-xs">Média ingerida</dt>
              <dd className="font-bold text-slate-900">{fmt(cruz.mediaCalorias, 0)} kcal</dd>
            </div>
            <div>
              <dt className="text-slate-500 text-xs">Δ peso</dt>
              <dd className="font-bold text-slate-900">{comSinal(cruz.deltaPeso)} kg</dd>
            </div>
            <div>
              <dt className="text-slate-500 text-xs">Gasto estimado</dt>
              <dd className="font-bold text-slate-900">{fmt(cruz.tdee, 0)} kcal</dd>
            </div>
            <p className="col-span-3 text-[11px] text-slate-400">
              Estimativa pelos seus dados ({cruz.diasComCalorias} dias com refeições registradas em {cruz.dias}). Fica mais precisa com registros consistentes.
            </p>
          </dl>
        )}
      </div>
    </>
  )
}
