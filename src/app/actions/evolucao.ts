"use server"

import { unstable_noStore as noStore } from "next/cache"
import prisma from "@/lib/prisma"
import { gerarComFallback } from "@/lib/gemini"
import type { CorUsuario } from "@/generated/prisma/client"
import {
    PARAMETROS_PADRAO, variacao, ritmoSemanal, previsaoMeta, imc, composicao, cruzarCalorias, type Ponto,
} from "@/utils/evolucao"

export interface ParametroEvolucao {
    id: number
    chave: string | null
    nome: string
    unidade: string
    meta: number | null
    ativo: boolean
    medicoes: (Ponto & { id: number })[]
}

export interface UsuarioEvolucao {
    id: number
    nome: string
    cor: CorUsuario
    altura: number | null
    parametros: ParametroEvolucao[]
    calorias: Ponto[] // kcal ingeridas por dia (só dias válidos)
}

export interface EvolucaoData {
    eu: UsuarioEvolucao | null
    parceiro: UsuarioEvolucao | null
}

const paraData = (key: string) => new Date(key + "T00:00:00.000Z")
const paraKey = (d: Date) => d.toISOString().slice(0, 10)

export async function getEvolucaoData(usuarioId: number | null): Promise<EvolucaoData> {
    noStore()
    if (!usuarioId) return { eu: null, parceiro: null }

    const desde = new Date(Date.now() - 365 * 86_400_000)
    // ponytail: o app é de 2 pessoas, então "parceiro" = o outro usuário (mesma lógica do dashboard)
    const usuarios = await prisma.usuario.findMany({
        orderBy: { id: "asc" },
        select: {
            id: true, nome: true, cor: true, altura: true,
            parametros: {
                orderBy: [{ ordem: "asc" }, { id: "asc" }],
                include: { medicoes: { orderBy: { data: "asc" } } },
            },
            caloriasDiarias: {
                where: { data: { gte: desde }, registroInvalido: false, caloriasIngeridas: { gt: 0 } },
                orderBy: { data: "asc" },
                select: { data: true, caloriasIngeridas: true },
            },
        },
    })

    const mapear = (u: (typeof usuarios)[number]): UsuarioEvolucao => ({
        id: u.id,
        nome: u.nome,
        cor: u.cor,
        altura: u.altura,
        parametros: u.parametros.map((p) => ({
            id: p.id, chave: p.chave, nome: p.nome, unidade: p.unidade, meta: p.meta, ativo: p.ativo,
            medicoes: p.medicoes.map((m) => ({ id: m.id, data: paraKey(m.data), valor: m.valor })),
        })),
        calorias: u.caloriasDiarias.map((c) => ({ data: paraKey(c.data), valor: c.caloriasIngeridas })),
    })

    const eu = usuarios.find((u) => u.id === usuarioId)
    const parceiro = usuarios.find((u) => u.id !== usuarioId)
    return { eu: eu ? mapear(eu) : null, parceiro: parceiro ? mapear(parceiro) : null }
}

// ==========================
// Parâmetros
// ==========================

export async function toggleParametro(usuarioId: number, chave: string) {
    const padrao = PARAMETROS_PADRAO.find((p) => p.chave === chave)
    if (!padrao) return
    const existente = await prisma.parametroUsuario.findFirst({ where: { usuarioId, chave } })
    if (existente) {
        await prisma.parametroUsuario.update({ where: { id: existente.id }, data: { ativo: !existente.ativo } })
    } else {
        await prisma.parametroUsuario.create({
            data: { usuarioId, chave, nome: padrao.nome, unidade: padrao.unidade, ordem: PARAMETROS_PADRAO.indexOf(padrao) },
        })
    }
}

export async function criarParametroCustom(usuarioId: number, nome: string, unidade: string) {
    if (!nome.trim() || !unidade.trim()) return
    await prisma.parametroUsuario.create({ data: { usuarioId, nome: nome.trim(), unidade: unidade.trim(), ordem: 100 } })
}

export async function atualizarMeta(usuarioId: number, parametroId: number, meta: number | null) {
    await prisma.parametroUsuario.updateMany({ where: { id: parametroId, usuarioId }, data: { meta } })
}

// Só personalizados são excluídos; os do catálogo apenas desativam (mantém o histórico)
export async function excluirParametroCustom(usuarioId: number, parametroId: number) {
    await prisma.parametroUsuario.deleteMany({ where: { id: parametroId, usuarioId, chave: null } })
}

export async function atualizarAltura(usuarioId: number, altura: number | null) {
    await prisma.usuario.update({ where: { id: usuarioId }, data: { altura } })
}

// ==========================
// Medições
// ==========================

// valor null = apaga a medição daquele dia
export async function salvarMedicoes(usuarioId: number, dataKey: string, valores: { parametroId: number; valor: number | null }[]) {
    const data = paraData(dataKey)
    const meus = await prisma.parametroUsuario.findMany({ where: { usuarioId }, select: { id: true } })
    const ids = new Set(meus.map((p) => p.id))

    await prisma.$transaction(
        valores
            .filter((v) => ids.has(v.parametroId) && (v.valor === null || Number.isFinite(v.valor)))
            .map(({ parametroId, valor }) =>
                valor === null
                    ? prisma.medicao.deleteMany({ where: { parametroId, data } })
                    : prisma.medicao.upsert({
                          where: { parametroId_data: { parametroId, data } },
                          create: { parametroId, data, valor },
                          update: { valor },
                      })
            )
    )
}

// ==========================
// Chat IA
// ==========================

const fmt = (n: number, casas = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas })

function resumoUsuario(u: UsuarioEvolucao): string {
    const linhas = [`## ${u.nome}${u.altura ? ` (altura ${u.altura} cm)` : ""}`]
    const ativos = u.parametros.filter((p) => p.ativo && p.medicoes.length)
    for (const p of ativos) {
        const m = p.medicoes
        const ultimo = m[m.length - 1]
        const partes = [`${p.nome}: ${fmt(ultimo.valor)} ${p.unidade} em ${ultimo.data} (${m.length} registros desde ${m[0].data})`]
        const v30 = variacao(m, 30)
        const total = variacao(m)
        const ritmo = ritmoSemanal(m)
        if (v30 !== null) partes.push(`Δ30d ${fmt(v30)}`)
        if (total !== null) partes.push(`Δtotal ${fmt(total)}`)
        if (ritmo !== null) partes.push(`ritmo ${fmt(ritmo, 2)}/sem`)
        if (p.meta !== null) partes.push(`meta ${fmt(p.meta)} (previsão: ${previsaoMeta(m, p.meta) ?? "fora do ritmo"})`)
        // Últimos registros crus para a IA ver a curva
        partes.push(`últimos: ${m.slice(-8).map((x) => `${x.data}=${fmt(x.valor)}`).join(", ")}`)
        linhas.push("- " + partes.join("; "))
    }
    if (!ativos.length) linhas.push("- Nenhuma medição registrada ainda.")

    const peso = u.parametros.find((p) => p.chave === "peso")?.medicoes ?? []
    const gordura = u.parametros.find((p) => p.chave === "gordura")?.medicoes ?? []
    const pesoAtual = peso.at(-1)?.valor
    if (pesoAtual && u.altura) linhas.push(`- IMC: ${fmt(imc(pesoAtual, u.altura))}`)
    if (pesoAtual && gordura.length) {
        const c = composicao(pesoAtual, gordura[gordura.length - 1].valor)
        linhas.push(`- Massa magra ${fmt(c.massaMagra)} kg, massa gorda ${fmt(c.massaGorda)} kg`)
    }
    const cal = u.calorias
    const media = (pts: Ponto[]) => (pts.length ? fmt(pts.reduce((s, c) => s + c.valor, 0) / pts.length, 0) : "sem dados")
    linhas.push(`- Calorias ingeridas: média 7d ${media(cal.slice(-7))} kcal, média 30d ${media(cal.slice(-30))} kcal`)
    const cruz = cruzarCalorias(peso, cal)
    if (cruz) linhas.push(`- Gasto calórico (TDEE) estimado pelos dados: ${fmt(cruz.tdee, 0)} kcal/dia (${cruz.dias} dias, ${cruz.diasComCalorias} com calorias registradas)`)
    return linhas.join("\n")
}

export interface MensagemChat {
    role: "user" | "model"
    texto: string
}

export async function perguntarEvolucao(
    usuarioId: number,
    incluirParceiro: boolean,
    historico: MensagemChat[],
    pergunta: string
): Promise<{ success: boolean; resposta?: string; error?: string }> {
    if (!process.env.GEMINI_API_KEY) return { success: false, error: "GEMINI_API_KEY não configurada" }
    if (!pergunta.trim()) return { success: false, error: "Digite uma pergunta" }

    try {
        const { eu, parceiro } = await getEvolucaoData(usuarioId)
        if (!eu) return { success: false, error: "Usuário não encontrado" }

        const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
        const contexto = [resumoUsuario(eu), incluirParceiro && parceiro ? resumoUsuario(parceiro) : ""].filter(Boolean).join("\n\n")

        const result = await gerarComFallback({
            systemInstruction: `Você é um coach de fitness e nutrição no app DuoFit, conversando com ${eu.nome}. Hoje é ${hoje}.
Responda em português do Brasil, de forma direta e curta (no máximo ~150 palavras, use listas quando ajudar).
Baseie-se nos dados abaixo; cite números. Se faltar dado, diga o que registrar. Não invente medições.
Não dê diagnóstico médico; sugira profissional quando for o caso.

DADOS:
${contexto}`,
            contents: [
                ...historico.slice(-10).map((m) => ({ role: m.role, parts: [{ text: m.texto }] })),
                { role: "user", parts: [{ text: pergunta.trim() }] },
            ],
        })
        return { success: true, resposta: result.response.text() }
    } catch (error) {
        console.error("Erro no chat de evolução:", error)
        return { success: false, error: error instanceof Error ? error.message : "Erro desconhecido" }
    }
}
