"use server"

import { unstable_noStore as noStore } from "next/cache"
import prisma from "@/lib/prisma"
import type { CorUsuario } from "@/generated/prisma/client"
import { agoraBrasil, ETAPAS, limitesValidos, valeNoDia, type Etapa, type Limites, type SuplementoItem } from "@/utils/suplementos"

export interface UsuarioSuplementos {
    id: number
    nome: string
    cor: CorUsuario
    limites: Limites
    suplementos: SuplementoItem[]
}

export interface SuplementosData {
    eu: UsuarioSuplementos | null
    parceiro: UsuarioSuplementos | null
}

/** Mensagem de erro para mostrar, ou null se deu certo. */
type Resultado = Promise<string | null>

const paraData = (key: string) => new Date(key + "T00:00:00.000Z")
const paraKey = (d: Date) => d.toISOString().slice(0, 10)
const etapaValida = (e: string): e is Etapa => ETAPAS.some((x) => x.valor === e)

/** Suplementos que valeram entre os dias (inclusive), mais os em uso, com as marcações do período. */
export async function getSuplementos(usuarioId: number, de: string, ate: string): Promise<SuplementosData> {
    noStore()
    const usuarios = await prisma.usuario.findMany({
        orderBy: { id: "asc" },
        select: {
            id: true, nome: true, cor: true,
            limitesSuplemento: true,
            suplementos: {
                where: { OR: [{ fim: null }, { fim: { gt: paraData(de) } }] },
                orderBy: { id: "asc" },
                include: { tomados: { where: { data: { gte: paraData(de), lte: paraData(ate) } } } },
            },
        },
    })

    const mapear = (u: (typeof usuarios)[number]): UsuarioSuplementos => ({
        id: u.id,
        nome: u.nome,
        cor: u.cor,
        limites: Object.fromEntries(
            ETAPAS.map((e) => [e.valor, u.limitesSuplemento.find((l) => l.etapa === e.valor)?.hora ?? e.limitePadrao])
        ) as Limites,
        suplementos: u.suplementos.map((s) => ({
            id: s.id, nome: s.nome, dose: s.dose, etapa: s.etapa,
            inicio: paraKey(s.inicio),
            fim: s.fim && paraKey(s.fim),
            tomados: s.tomados.map((t) => paraKey(t.data)),
        })),
    })

    const eu = usuarios.find((u) => u.id === usuarioId)
    const parceiro = usuarios.find((u) => u.id !== usuarioId)
    return { eu: eu ? mapear(eu) : null, parceiro: parceiro ? mapear(parceiro) : null }
}

export async function marcarSuplemento(usuarioId: number, suplementoId: number, dia: string, tomou: boolean): Resultado {
    const s = await prisma.suplemento.findFirst({ where: { id: suplementoId, usuarioId } })
    if (!s || dia > agoraBrasil().dia || !valeNoDia({ inicio: paraKey(s.inicio), fim: s.fim && paraKey(s.fim) }, dia)) {
        return "Esse suplemento não vale para esse dia. Recarregue a página."
    }
    const chave = { suplementoId, data: paraData(dia) }
    if (tomou) await prisma.suplementoTomado.createMany({ data: [chave], skipDuplicates: true })
    else await prisma.suplementoTomado.deleteMany({ where: chave })
    return null
}

export async function adicionarSuplemento(usuarioId: number, nome: string, dose: string, etapas: Etapa[]): Resultado {
    if (!nome.trim()) return "Digite o nome do suplemento."
    if (!etapas.length || !etapas.every(etapaValida)) return "Escolha pelo menos um horário."
    const inicio = paraData(agoraBrasil().dia)
    await prisma.suplemento.createMany({
        data: [...new Set(etapas)].map((etapa) => ({ usuarioId, nome: nome.trim(), dose: dose.trim() || null, etapa, inicio })),
    })
    return null
}

/** Encerra a versão atual e abre outra a partir de hoje, levando a marcação de hoje junto. */
export async function editarSuplemento(usuarioId: number, id: number, nome: string, dose: string, etapa: Etapa): Resultado {
    if (!nome.trim()) return "Digite o nome do suplemento."
    if (!etapaValida(etapa)) return "Horário inválido."
    const hoje = paraData(agoraBrasil().dia)
    const novo = { nome: nome.trim(), dose: dose.trim() || null, etapa }

    return prisma.$transaction(async (tx) => {
        const s = await tx.suplemento.findFirst({ where: { id, usuarioId, fim: null } })
        if (!s) return "Suplemento não encontrado. Recarregue a página."
        if (s.nome === novo.nome && s.dose === novo.dose && s.etapa === novo.etapa) return null
        if (s.inicio >= hoje) {
            await tx.suplemento.update({ where: { id }, data: novo })
            return null
        }
        await tx.suplemento.update({ where: { id }, data: { fim: hoje } })
        const { id: novoId } = await tx.suplemento.create({ data: { ...novo, usuarioId, inicio: hoje } })
        await tx.suplementoTomado.updateMany({ where: { suplementoId: id, data: hoje }, data: { suplementoId: novoId } })
        return null
    })
}

/** Sai da lista a partir de hoje; os dias anteriores ficam no histórico. */
export async function removerSuplemento(usuarioId: number, id: number): Resultado {
    const hoje = paraData(agoraBrasil().dia)
    await prisma.$transaction([
        prisma.suplemento.deleteMany({ where: { id, usuarioId, inicio: { gte: hoje } } }),
        prisma.suplemento.updateMany({ where: { id, usuarioId, fim: null }, data: { fim: hoje } }),
    ])
    return null
}

export async function salvarLimites(usuarioId: number, limites: Limites): Resultado {
    if (!limitesValidos(limites)) return "Os horários precisam estar em ordem: jejum, almoço, janta e ceia, até 23:59."
    await prisma.$transaction(
        ETAPAS.map(({ valor: etapa }) =>
            prisma.limiteSuplemento.upsert({
                where: { usuarioId_etapa: { usuarioId, etapa } },
                create: { usuarioId, etapa, hora: limites[etapa] },
                update: { hora: limites[etapa] },
            })
        )
    )
    return null
}
