"use client"

import type { UsuarioEvolucao } from "@/app/actions/evolucao"
import { variacao, imc } from "@/utils/evolucao"
import { ativarComTeclado } from "@/utils/teclado"

// Onde cada medida do catálogo fica no boneco (viewBox 320×420, corpo centrado em x=160).
// cx/cy/rx = "fita métrica" em volta da parte; lado = de que lado fica o rótulo.
const PARTES = [
  { chave: "peito", cx: 160, cy: 118, rx: 42, lado: "dir" },
  { chave: "braco", cx: 104, cy: 140, rx: 12, lado: "esq" },
  { chave: "abdomen", cx: 160, cy: 172, rx: 34, lado: "dir" },
  { chave: "cintura", cx: 160, cy: 200, rx: 28, lado: "esq" },
  { chave: "quadril", cx: 160, cy: 234, rx: 41, lado: "dir" },
  { chave: "coxa", cx: 141, cy: 282, rx: 18, lado: "esq" },
  { chave: "panturrilha", cx: 182, cy: 348, rx: 12, lado: "dir" },
] as const

const COR_HEX = { AMARELO: "#ffb900", ROXO: "#9333ea" } as const
// Amarelo puro some em texto sobre branco; nos números usa um âmbar mais escuro
const COR_TEXTO = { AMARELO: "#d97706", ROXO: "#9333ea" } as const
const CORPO = "#e2e8f0"
const fmt = (n: number, casas = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas })

// Cabelo ruivo cacheado da JuuJ: um monte de "cachinhos" (círculos) em volta da cabeça (centro 160,42)
type Cacho = { x: number; y: number; r: number }
const CACHOS_ATRAS: Cacho[] = [
  { x: 160, y: 18, r: 16 }, { x: 145, y: 24, r: 14 }, { x: 175, y: 24, r: 14 },
  // laterais caindo até os ombros, abrindo um pouco
  ...[34, 46, 58, 70, 82].flatMap((y, i) => [
    { x: 160 - 23 - i * 2.2, y, r: 9 + i * 0.4 },
    { x: 160 + 23 + i * 2.2, y, r: 9 + i * 0.4 },
  ]),
]
// massa de cabelo por trás da cabeça, pra os cachos do contorno não ficarem "soltos"
const MASSA_CABELO = "M138,92 Q130,60 138,30 Q160,4 182,30 Q190,60 182,92 Q160,98 138,92 Z"
// franja: arco de cachos sobre o topo da testa, sem cobrir o rosto
const CACHOS_FRENTE: Cacho[] = [-168, -145, -122, -100, -80, -58, -35, -12].map((graus, i) => {
  const a = (graus * Math.PI) / 180
  return { x: 160 + Math.cos(a) * 20, y: 40 + Math.sin(a) * 21, r: i % 2 ? 7 : 7.8 }
})

function Cachos({ cachos, massa }: { cachos: Cacho[]; massa?: boolean }) {
  return (
    <g>
      {massa && <path d={MASSA_CABELO} fill="#b4410f" />}
      {cachos.map((c, i) => (
        <g key={i}>
          <circle cx={c.x} cy={c.y} r={c.r} fill="#c2410c" />
          {/* "molinha" do cacho, discreta e só em metade deles */}
          {i % 2 === 0 && (
            <path
              d={`M${c.x - c.r * 0.4},${c.y + c.r * 0.15} a${c.r * 0.4},${c.r * 0.4} 0 1 1 ${c.r * 0.55},${c.r * 0.3}`}
              fill="none" stroke="#ea7a3c" strokeWidth="1.2" strokeLinecap="round"
            />
          )}
        </g>
      ))}
    </g>
  )
}

interface BodyMapProps {
  usuarios: UsuarioEvolucao[] // 1 (individual) ou 2 (comparar)
  selecionado?: string | null // chave do parâmetro em foco
  onSelect: (chave: string) => void
}

export function BodyMap({ usuarios, selecionado, onSelect }: BodyMapProps) {
  const medida = (u: UsuarioEvolucao, chave: string) => {
    const p = u.parametros.find((x) => x.ativo && x.chave === chave)
    return p?.medicoes.length ? { nome: p.nome, unidade: p.unidade, atual: p.medicoes.at(-1)!.valor, v30: variacao(p.medicoes, 30) } : null
  }

  const partes = PARTES.map((parte) => ({ ...parte, valores: usuarios.map((u) => medida(u, parte.chave)) })).filter((p) =>
    p.valores.some(Boolean)
  )
  const comparar = usuarios.length > 1
  const corPrincipal = COR_HEX[usuarios[0].cor]
  // ponytail: o boneco é da 1ª pessoa (no comparar, de quem está logado); app de 2 pessoas, então nome fixo basta
  const cacheada = usuarios[0].nome.trim().toLowerCase() === "juuj"

  // Chips de corpo inteiro (não têm lugar no boneco)
  const chips = usuarios.flatMap((u) => {
    const peso = medida(u, "peso")
    const gordura = medida(u, "gordura")
    const cor = COR_HEX[u.cor]
    return [
      peso && { label: "Peso", valor: `${fmt(peso.atual)} kg`, cor, chave: "peso" },
      gordura && { label: "Gordura", valor: `${fmt(gordura.atual)}%`, cor, chave: "gordura" },
      peso && u.altura && { label: "IMC", valor: fmt(imc(peso.atual, u.altura)), cor, chave: null },
    ].filter((c) => !!c)
  })

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-bold text-slate-900">Medidas</h3>
        {comparar && (
          <div className="flex gap-3">
            {usuarios.map((u) => (
              <span key={u.id} className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COR_HEX[u.cor] }} />
                {u.nome}
              </span>
            ))}
          </div>
        )}
      </div>

      <svg viewBox={comparar ? "-45 0 410 420" : "0 0 320 420"} className={`w-full mx-auto block ${comparar ? "max-w-[460px]" : "max-w-[380px]"}`} role="img" aria-label="Mapa de medidas corporais">
        <defs>
          <linearGradient id="corpo-grad" x1="0" x2="1">
            <stop offset="0" stopColor="#f1f5f9" />
            <stop offset="0.5" stopColor={CORPO} />
            <stop offset="1" stopColor="#f1f5f9" />
          </linearGradient>
        </defs>

        {cacheada && <Cachos cachos={CACHOS_ATRAS} massa />}

        {/* Boneco: formas simples com a mesma cor se fundem numa silhueta */}
        <g fill="url(#corpo-grad)" stroke={CORPO} strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="160" cy="42" rx="20" ry="24" stroke="none" />
          <rect x="151" y="60" width="18" height="20" rx="6" stroke="none" />
          <path d="M120,84 Q160,74 200,84 Q207,92 204,112 L198,160 Q190,188 188,206 Q201,224 201,250 L119,250 Q119,224 132,206 Q130,188 122,160 L116,112 Q113,92 120,84 Z" stroke="none" />
          <polyline points="116,92 104,160 98,232" fill="none" strokeWidth="20" />
          <polyline points="204,92 216,160 222,232" fill="none" strokeWidth="20" />
          <polyline points="141,248 139,318" fill="none" strokeWidth="34" />
          <polyline points="179,248 181,318" fill="none" strokeWidth="34" />
          <polyline points="139,318 137,396" fill="none" strokeWidth="23" />
          <polyline points="181,318 183,396" fill="none" strokeWidth="23" />
          <ellipse cx="133" cy="404" rx="14" ry="6" stroke="none" fill={CORPO} />
          <ellipse cx="187" cy="404" rx="14" ry="6" stroke="none" fill={CORPO} />
        </g>

        {cacheada && <Cachos cachos={CACHOS_FRENTE} />}

        {partes.map((p) => {
          const ativo = selecionado === p.chave
          const esq = p.lado === "esq"
          const xBorda = esq ? p.cx - p.rx : p.cx + p.rx
          const xTexto = esq ? 84 : 236
          const ancora = esq ? "end" : "start"
          const nome = p.valores.find(Boolean)!.nome
          const unidade = p.valores.find(Boolean)!.unidade
          return (
            <g
              key={p.chave}
              onClick={() => onSelect(p.chave)}
              onKeyDown={ativarComTeclado(() => onSelect(p.chave))}
              role="button"
              tabIndex={0}
              aria-pressed={ativo}
              aria-label={`${nome}: ${p.valores.map((v) => (v ? `${fmt(v.atual)} ${unidade}` : "sem registro")).join(" e ")}`}
              className="cursor-pointer group outline-none"
            >
              {/* área de clique maior que o texto */}
              <rect x={esq ? -45 : xBorda} y={p.cy - 22} width={esq ? xBorda + 45 : 365 - xBorda} height="44" fill="transparent" />
              <ellipse
                cx={p.cx} cy={p.cy} rx={p.rx} ry={Math.max(4, p.rx * 0.18)}
                fill="none" stroke={corPrincipal} strokeWidth={ativo ? 3 : 2} strokeDasharray="4 3"
                className="group-focus-visible:[stroke-width:4]"
                opacity={ativo ? 1 : 0.75}
              />
              <line
                x1={xBorda} y1={p.cy} x2={esq ? xTexto + 4 : xTexto - 4} y2={p.cy}
                stroke={ativo ? corPrincipal : "#cbd5e1"} strokeWidth="1"
              />
              <circle cx={xBorda} cy={p.cy} r="2.5" fill={corPrincipal} />
              <text x={xTexto} y={p.cy - 5} textAnchor={ancora} className="fill-slate-500 group-hover:fill-slate-800" fontSize="10.5" fontWeight="500">
                {nome}
              </text>
              <text x={xTexto} y={p.cy + 10} textAnchor={ancora} fontSize="13" fontWeight="800">
                {p.valores.map((v, i) => (
                  <tspan key={i} fill={comparar ? COR_TEXTO[usuarios[i].cor] : "#0f172a"}>
                    {i > 0 && <tspan fill="#cbd5e1"> · </tspan>}
                    {v ? fmt(v.atual) : "—"}
                  </tspan>
                ))}
                <tspan fill="#94a3b8" fontSize="10" fontWeight="500"> {unidade}</tspan>
              </text>
              {!comparar && p.valores[0]?.v30 != null && p.valores[0].v30 !== 0 && (
                <text x={xTexto} y={p.cy + 22} textAnchor={ancora} fontSize="9.5" fill="#94a3b8">
                  {p.valores[0].v30 > 0 ? "▲" : "▼"} {fmt(Math.abs(p.valores[0].v30))} em 30d
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {!partes.length && (
        <p className="text-sm text-slate-500 text-center -mt-2 mb-2">
          Ative medidas como cintura, braço ou coxa em <b>Parâmetros</b> para vê-las no corpo.
        </p>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2 mt-3">
          {chips.map((c, i) => (
            <button
              key={i}
              onClick={() => c.chave && onSelect(c.chave)}
              className={`px-3 py-1.5 rounded-full border text-xs flex items-center gap-1.5 ${
                c.chave ? "cursor-pointer hover:border-slate-300" : "cursor-default"
              } ${selecionado === c.chave ? "border-slate-400" : "border-slate-200"}`}
            >
              {comparar && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.cor }} />}
              <span className="text-slate-500">{c.label}</span>
              <span className="font-bold text-slate-900">{c.valor}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
