"use client"

import dynamic from "next/dynamic"
import { useMemo, useState } from "react"
import { diaNum, type Ponto } from "@/utils/evolucao"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })

export interface SerieEvolucao {
  nome: string
  cor: string
  pontos: Ponto[]
  tracejada?: boolean
}

interface EvolucaoChartProps {
  titulo: string
  unidade: string
  series: SerieEvolucao[]
  meta?: number | null
}

const PERIODOS = [
  { dias: 30, label: "30d" },
  { dias: 90, label: "90d" },
  { dias: 365, label: "1a" },
  { dias: 0, label: "Tudo" },
]

const DIA_MS = 86_400_000

export function EvolucaoChart({ titulo, unidade, series, meta }: EvolucaoChartProps) {
  const [periodo, setPeriodo] = useState(90)

  const ultimoDia = Math.max(0, ...series.flatMap((s) => s.pontos.map((p) => diaNum(p.data))))
  const minX = periodo ? (ultimoDia - periodo) * DIA_MS : undefined

  const visiveis = useMemo(
    () => series.map((s) => s.pontos.filter((p) => !minX || diaNum(p.data) * DIA_MS >= minX)),
    [series, minX]
  )
  // Y ajusta ao que está visível (e à meta), com folga, pra variações pequenas aparecerem
  const valores = visiveis.flat().map((p) => p.valor).concat(meta != null ? [meta] : [])
  const folga = Math.max(0.5, (Math.max(...valores) - Math.min(...valores)) * 0.15)

  const options: ApexCharts.ApexOptions = {
    chart: {
      type: "line",
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: "Lexend, sans-serif",
      animations: { enabled: true, speed: 300, dynamicAnimation: { enabled: false } },
    },
    colors: series.map((s) => s.cor),
    stroke: { curve: "smooth", width: series.map((s) => (s.tracejada ? 2 : 3)), dashArray: series.map((s) => (s.tracejada ? 5 : 0)) },
    markers: { size: series.map((s) => (s.tracejada ? 0 : 4)), strokeWidth: 2, strokeColors: "#fff", hover: { size: 6 } },
    xaxis: {
      type: "datetime",
      min: minX,
      labels: { datetimeUTC: true, format: "dd/MM", style: { colors: "#64748b", fontSize: "11px" } },
      axisBorder: { show: false },
      axisTicks: { show: false },
      tooltip: { enabled: false },
    },
    yaxis: {
      min: Math.min(...valores) - folga,
      max: Math.max(...valores) + folga,
      labels: { style: { colors: "#94a3b8", fontSize: "12px" }, formatter: (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) },
    },
    grid: { borderColor: "#e2e8f0", strokeDashArray: 4, padding: { left: 5, right: 15 } },
    legend: { show: false },
    annotations: meta != null ? {
      yaxis: [{
        y: meta,
        borderColor: "#22c55e",
        strokeDashArray: 6,
        label: { text: `Meta ${meta} ${unidade}`, style: { background: "#22c55e", color: "#fff", fontSize: "11px" } },
      }],
    } : undefined,
    tooltip: {
      theme: "light",
      shared: false,
      intersect: false,
      x: { format: "dd/MM/yyyy" },
      y: { formatter: (v) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} ${unidade}` },
    },
  }

  const apexSeries = series.map((s, i) => ({
    name: s.nome,
    data: visiveis[i].map((p) => [diaNum(p.data) * DIA_MS, p.valor] as [number, number]),
  }))

  const vazio = !visiveis.some((v) => v.length)

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm flex flex-col">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{titulo}</h3>
          <div className="flex flex-wrap gap-3 mt-1">
            {series.map((s) => (
              <span key={s.nome} className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <span className={`w-3 ${s.tracejada ? "h-0.5" : "h-3 rounded-full"}`} style={{ backgroundColor: s.cor }} />
                {s.nome}
              </span>
            ))}
          </div>
        </div>
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {PERIODOS.map((p) => (
            <button
              key={p.dias}
              onClick={() => setPeriodo(p.dias)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                periodo === p.dias ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {vazio ? (
        <div className="flex flex-col items-center justify-center min-h-[280px] text-slate-400">
          <span className="material-symbols-outlined text-4xl mb-2">show_chart</span>
          <p className="text-sm">Nenhuma medição neste período</p>
        </div>
      ) : (
        <Chart options={options} series={apexSeries} type="line" height={280} width="100%" />
      )}
    </div>
  )
}
