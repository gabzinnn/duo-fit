"use client"

import { useState } from "react"
import { getConexaoMcp } from "@/app/actions/assistente"

function Copiavel({ rotulo, valor, segredo }: { rotulo: string; valor: string; segredo?: boolean }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div>
      <p className="text-xs font-medium text-slate-500 mb-1">{rotulo}</p>
      <div className="flex gap-2">
        <input
          readOnly
          type={segredo ? "password" : "text"}
          value={valor}
          aria-label={rotulo}
          className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-100 text-xs text-slate-700"
        />
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(valor).then(() => setCopiado(true))}
          className="px-3 rounded-lg bg-slate-100 text-slate-700 text-xs hover:bg-slate-200 cursor-pointer"
        >
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
    </div>
  )
}

export function ConexaoMcp() {
  const [conexao, setConexao] = useState<{ url: string; token: string } | null>(null)
  const [erro, setErro] = useState(false)

  const carregar = () => {
    if (conexao) return
    getConexaoMcp().then((c) => (c ? setConexao(c) : setErro(true))).catch(() => setErro(true))
  }

  return (
    <details onToggle={(e) => e.currentTarget.open && carregar()} className="bg-white border border-slate-100 rounded-2xl px-4 py-3">
      <summary className="text-sm font-medium text-slate-600 cursor-pointer">Usar pelo Claude ou outro app (MCP)</summary>
      <div className="flex flex-col gap-3 mt-3">
        {erro && <p className="text-xs text-red-600">Não consegui gerar a conexão. Saia e entre de novo.</p>}
        {conexao && (
          <>
            <Copiavel rotulo="URL do servidor" valor={conexao.url} />
            <Copiavel rotulo="Cabeçalho Authorization" valor={`Bearer ${conexao.token}`} segredo />
            <Copiavel
              rotulo="Comando para o Claude Code"
              valor={`claude mcp add --transport http duofit ${conexao.url} --header "Authorization: Bearer ${conexao.token}"`}
              segredo
            />
            <p className="text-xs text-slate-500">
              No Claude, adicione um conector personalizado com a URL e o cabeçalho acima. Quem tiver esse token registra e lê dados em seu nome.
            </p>
          </>
        )}
      </div>
    </details>
  )
}
