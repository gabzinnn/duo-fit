"use client"

import dynamic from "next/dynamic"
import type { GraficoAssistente } from "@/app/actions/assistente"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })

export function GraficoCard({ grafico }: { grafico: GraficoAssistente }) {
  const { titulo, tipo, unidade, categorias, series } = grafico
  const donut = tipo === "donut"
  const formatar = (v: number | null) =>
    v === null || v === undefined ? "sem dado" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unidade}`

  const options: ApexCharts.ApexOptions = {
    chart: { type: tipo, toolbar: { show: false }, zoom: { enabled: false }, fontFamily: "Lexend, sans-serif" },
    ...(donut ? { labels: categorias } : { colors: series.map((s) => s.cor) }),
    stroke: donut ? undefined : { curve: "smooth", width: tipo === "bar" ? 0 : 3 },
    markers: { size: tipo === "line" && categorias.length <= 31 ? 4 : 0, strokeColors: "#fff" },
    plotOptions: { bar: { borderRadius: 4, columnWidth: "60%" } },
    dataLabels: { enabled: donut },
    ...(donut ? {} : {
      xaxis: {
        categories: categorias,
        tickAmount: tipo === "bar" ? undefined : Math.min(10, categorias.length - 1),
        labels: { hideOverlappingLabels: true, rotate: -45, style: { colors: "#64748b", fontSize: "11px" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
        tooltip: { enabled: false },
      },
      yaxis: { labels: { style: { colors: "#94a3b8" }, formatter: (v: number) => v?.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) } },
      grid: { borderColor: "#e2e8f0", strokeDashArray: 4 },
    }),
    legend: { show: donut || series.length > 1, position: "bottom" },
    tooltip: { theme: "light", y: { formatter: formatar } },
  }

  return (
    <figure className="w-full bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
      <figcaption className="font-bold text-slate-900 text-sm mb-2">
        {titulo} <span className="font-normal text-slate-500">({unidade})</span>
      </figcaption>
      <Chart
        options={options}
        series={donut ? series[0].valores.map((v) => v ?? 0) : series.map((s) => ({ name: s.nome, data: s.valores }))}
        type={tipo}
        height={280}
        width="100%"
      />
    </figure>
  )
}
