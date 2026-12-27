"use server"

import { revalidatePath } from "next/cache"
import { unstable_noStore as noStore } from "next/cache"
import prisma from "@/lib/prisma"
import { calcularSequencia } from "@/utils/sequencia"
import type { TipoExercicio } from "@/generated/prisma/client"

export interface ExercicioData {
    id: number
    tipo: TipoExercicio
    nome: string
    descricao: string | null
    duracao: number
    pontos: number
    data: Date
    usuarioId: number
    nomeUsuario: string
    corUsuario: string
    avatarUsuario: string | null
}

export async function getExercicios(): Promise<ExercicioData[]> {
    noStore() // Disable caching to always fetch fresh data

    const exercicios = await prisma.exercicio.findMany({
        include: {
            usuario: {
                select: {
                    nome: true,
                    cor: true,
                    avatar: true,
                },
            },
        },
        orderBy: { data: "desc" },
    })

    return exercicios.map((e) => ({
        id: e.id,
        tipo: e.tipo,
        nome: e.nome,
        descricao: e.descricao,
        duracao: e.duracao,
        pontos: e.pontos,
        data: e.data,
        usuarioId: e.usuarioId,
        nomeUsuario: e.usuario.nome,
        corUsuario: e.usuario.cor,
        avatarUsuario: e.usuario.avatar,
    }))
}

export async function createExercicio(data: {
    usuarioId: number
    tipo: TipoExercicio
    nome: string
    descricao?: string
    duracao: number
    dateKey?: string // Optional: YYYY-MM-DD format, defaults to today
}) {
    // Calculate points based on type
    let pontos = 0
    if (data.tipo === "ACADEMIA") {
        pontos = 2
    } else if (data.tipo === "CARDIO") {
        pontos = Math.floor(data.duracao / 30)
    } else {
        pontos = 1
    }

    // Determine the date for the exercise - always use Brazil timezone
    const todayBrazil = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
    const targetDateKey = data.dateKey || todayBrazil

    // Get current time in Brazil timezone
    const nowBrazilTime = new Date().toLocaleTimeString("en-GB", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    })

    // Create the exercise datetime as Brazil timezone (UTC-3)
    // Format: YYYY-MM-DDTHH:mm:ss-03:00
    const exerciseDateTime = new Date(`${targetDateKey}T${nowBrazilTime}-03:00`)

    const exercicio = await prisma.exercicio.create({
        data: {
            usuarioId: data.usuarioId,
            tipo: data.tipo,
            nome: data.nome,
            descricao: data.descricao,
            duracao: data.duracao,
            pontos,
            data: exerciseDateTime,
        },
    })

    // Update daily points using the target date (UTC midnight for @db.Date)
    const hoje = new Date(targetDateKey + "T00:00:00.000Z") // UTC midnight for @db.Date

    await prisma.pontuacaoDiaria.upsert({
        where: {
            usuarioId_data: {
                usuarioId: data.usuarioId,
                data: hoje,
            },
        },
        update: {
            pontosExercicios: { increment: pontos },
            pontosTotais: { increment: pontos },
        },
        create: {
            usuarioId: data.usuarioId,
            data: hoje,
            pontosExercicios: pontos,
            pontosTotais: pontos,
        },
    })

    // Recalcula a sequência pelos dias com exercício, para que registrar um dia passado não a zere
    const exerciciosDoUsuario = await prisma.exercicio.findMany({
        where: { usuarioId: data.usuarioId },
        select: { data: true },
    })
    const { atual, maior, ultimoDia } = calcularSequencia(
        exerciciosDoUsuario.map((e) => e.data.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))
    )
    const anterior = await prisma.sequencia.findUnique({ where: { usuarioId: data.usuarioId } })
    const sequencia = {
        sequenciaAtual: atual,
        maiorSequencia: Math.max(maior, anterior?.maiorSequencia ?? 0),
        ultimaData: new Date(ultimoDia + "T00:00:00.000Z"),
    }
    await prisma.sequencia.upsert({
        where: { usuarioId: data.usuarioId },
        create: { usuarioId: data.usuarioId, ...sequencia },
        update: sequencia,
    })

    // Revalidate cache for exercises page
    revalidatePath("/exercicios")

    return exercicio
}

export async function deleteExercicio(id: number, usuarioId: number) {
    // Find the exercise first
    const exercicio = await prisma.exercicio.findUnique({
        where: { id },
    })

    if (!exercicio) {
        throw new Error("Exercício não encontrado")
    }

    if (exercicio.usuarioId !== usuarioId) {
        throw new Error("Você não tem permissão para excluir este exercício")
    }

    // Get the date key for the exercise (use Brazil timezone)
    const exerciseDate = new Date(exercicio.data)
    const dateKey = exerciseDate.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
    const databaseDate = new Date(dateKey + "T00:00:00.000Z")

    // Delete the exercise
    await prisma.exercicio.delete({
        where: { id },
    })

    // Revert points from daily score
    await prisma.pontuacaoDiaria.update({
        where: {
            usuarioId_data: {
                usuarioId,
                data: databaseDate,
            },
        },
        data: {
            pontosExercicios: { decrement: exercicio.pontos },
            pontosTotais: { decrement: exercicio.pontos },
        },
    })

    revalidatePath("/exercicios")
    revalidatePath("/home")

    return { success: true }
}

export async function updateExercicio(
    id: number,
    usuarioId: number,
    data: {
        tipo: TipoExercicio
        nome: string
        descricao?: string
        duracao: number
    }
) {
    // Find the existing exercise
    const exercicio = await prisma.exercicio.findUnique({
        where: { id },
    })

    if (!exercicio) {
        throw new Error("Exercício não encontrado")
    }

    if (exercicio.usuarioId !== usuarioId) {
        throw new Error("Você não tem permissão para editar este exercício")
    }

    // Calculate new points
    let novosPontos = 0
    if (data.tipo === "ACADEMIA") {
        novosPontos = 2
    } else if (data.tipo === "CARDIO") {
        novosPontos = Math.floor(data.duracao / 30)
    } else {
        novosPontos = 1
    }

    const diferencaPontos = novosPontos - exercicio.pontos

    // Update the exercise
    const updated = await prisma.exercicio.update({
        where: { id },
        data: {
            tipo: data.tipo,
            nome: data.nome,
            descricao: data.descricao,
            duracao: data.duracao,
            pontos: novosPontos,
        },
    })

    // Update daily points if there's a difference
    if (diferencaPontos !== 0) {
        const exerciseDate = new Date(exercicio.data)
        const dateKey = exerciseDate.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
        const databaseDate = new Date(dateKey + "T00:00:00.000Z")

        await prisma.pontuacaoDiaria.update({
            where: {
                usuarioId_data: {
                    usuarioId,
                    data: databaseDate,
                },
            },
            data: {
                pontosExercicios: { increment: diferencaPontos },
                pontosTotais: { increment: diferencaPontos },
            },
        })
    }

    revalidatePath("/exercicios")
    revalidatePath("/home")

    return updated
}
