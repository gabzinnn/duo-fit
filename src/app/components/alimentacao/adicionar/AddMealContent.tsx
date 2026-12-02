"use client"

import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useAuth } from "@/context/AuthContext"
import { useDate } from "@/context/DateContext"
import { TipoRefeicao } from "@/generated/prisma/client"
import type { AlimentoNormalizado } from "@/utils/normalizar-alimento"
import { salvarRefeicao, salvarAlimentoAnalisado } from "@/app/actions/refeicao"
import { calcularMultiplicador } from "@/utils/calcular-multiplicador"
import { getAlimentacaoData, getRefeicaoParaEditar } from "@/app/actions/alimentacao"

import { MealTypeSelector } from "./MealTypeSelector"
import { MealIconPicker } from "./MealIconPicker"
import { DEFAULT_MEAL_ICON } from "@/app/components/alimentacao/mealIcons"
import { FoodSearchInput } from "./FoodSearchInput"
import { StagedFoodList } from "./StagedFoodList"
import { MealSummaryCard } from "./MealSummaryCard"
import { CreateFoodModal } from "./CreateFoodModal"
import { AiAnalyzer } from "./AiAnalyzer"
import type { StagedItem } from "./StagedFoodItem"
import type { AlimentoAnalisado } from "@/app/actions/analisar-foto"

export function AddMealContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { usuario } = useAuth()
  const { selectedDateKey, formatSelectedDate, isToday, isFuture } = useDate()

  // Get meal type from URL or default to lunch
  const tipoParam = searchParams.get("tipo") as TipoRefeicao | null
  const [mealType, setMealType] = useState<TipoRefeicao>(
    tipoParam || "ALMOCO"
  )

  // If arriving from an existing "Outra" meal card, pre-fill its name/icon/itens
  const refeicaoIdParam = searchParams.get("refeicaoId")
  const refeicaoId = refeicaoIdParam ? Number(refeicaoIdParam) : undefined
  const [mealNome, setMealNome] = useState("")
  const [mealIcone, setMealIcone] = useState(DEFAULT_MEAL_ICON)
  const [existingItems, setExistingItems] = useState<{ id: number; nome: string; quantidade: number; unidade: string; calorias: number }[]>([])
  const [existingTotals, setExistingTotals] = useState({ calorias: 0, proteinas: 0, carboidratos: 0, gorduras: 0 })
  const [stagedItems, setStagedItems] = useState<StagedItem[]>([])
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [metaCalorias, setMetaCalorias] = useState(2000)
  const [caloriasHoje, setCaloriasHoje] = useState(0)

  // Fetch user's daily data for the selected date
  useEffect(() => {
    async function fetchData() {
      if (usuario?.id) {
        const data = await getAlimentacaoData(usuario.id, selectedDateKey)
        setMetaCalorias(data.metaCalorias)
        setCaloriasHoje(data.caloriasIngeridas)
      }
    }
    fetchData()
  }, [usuario?.id, selectedDateKey])

  // Pre-fill name/icon/existing itens when adding more to an existing meal
  useEffect(() => {
    async function fetchRefeicao() {
      if (!refeicaoId) return
      const refeicao = await getRefeicaoParaEditar(refeicaoId)
      if (!refeicao) return
      setMealNome(refeicao.nome || "")
      setMealIcone(refeicao.icone || DEFAULT_MEAL_ICON)
      setExistingItems(refeicao.alimentos)
      setExistingTotals({
        calorias: refeicao.totalCalorias,
        proteinas: refeicao.totalProteinas,
        carboidratos: refeicao.totalCarbos,
        gorduras: refeicao.totalGorduras,
      })
    }
    fetchRefeicao()
  }, [refeicaoId])

  const handleAddFood = (
    alimento: AlimentoNormalizado,
    quantidade: number,
    unidade: string,
    pesoUnidade?: number | null
  ) => {
    const newItem: StagedItem = {
      id: `${Date.now()}-${Math.random()}`,
      alimentoId: alimento.id ?? 0,
      nome: alimento.nome,
      quantidade,
      unidade,
      calorias: alimento.calorias,
      proteinas: alimento.proteinas,
      carboidratos: alimento.carboidratos,
      gorduras: alimento.gorduras,
      pesoUnidade,
    }
    setStagedItems((prev) => [...prev, newItem])
  }

  const handleRemoveItem = (id: string) => {
    setStagedItems((prev) => prev.filter((item) => item.id !== id))
  }

  const handleUpdateItem = (id: string, updates: Partial<StagedItem>) => {
    setStagedItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    )
  }

  const handleFoodCreated = (alimento: {
    id: number
    nome: string
    calorias: number
    proteinas: number
    carboidratos: number
    gorduras: number
    pesoUnidade?: number | null
  }) => {
    // Add created food to staged items
    const newItem: StagedItem = {
      id: `${Date.now()}-${Math.random()}`,
      alimentoId: alimento.id,
      nome: alimento.nome,
      quantidade: 100,
      unidade: "g",
      calorias: alimento.calorias,
      proteinas: alimento.proteinas,
      carboidratos: alimento.carboidratos,
      gorduras: alimento.gorduras,
      pesoUnidade: alimento.pesoUnidade,
    }
    setStagedItems((prev) => [...prev, newItem])
  }

  const handleFoodsFromIA = async (foods: AlimentoAnalisado[]) => {
    const newItems: StagedItem[] = await Promise.all(
      foods.map(async (food, i) => {
        const baseId = `${Date.now()}-${Math.random()}-${i}-${food.nome}`

        // "Salvar no banco": cria alimento reutilizável (base 100g) e usa seu ID/valores
        if (food.salvarNoBanco) {
          const saved = await salvarAlimentoAnalisado({
            nome: food.nome,
            quantidade: food.quantidade,
            calorias: food.calorias,
            proteinas: food.proteinas,
            carboidratos: food.carboidratos,
            gorduras: food.gorduras,
          })
          return {
            id: baseId,
            alimentoId: saved.id,
            nome: saved.nome,
            quantidade: food.quantidade,
            unidade: food.unidade,
            calorias: saved.calorias, // valores base (por 100g)
            proteinas: saved.proteinas,
            carboidratos: saved.carboidratos,
            gorduras: saved.gorduras,
            pesoUnidade: saved.pesoUnidade,
            isPreCalculated: false,
          }
        }

        // Sem salvar: comportamento atual (valores totais já calculados)
        return {
          id: baseId,
          alimentoId: food.alimentoId ?? -Date.now() - i,
          nome: food.nome,
          quantidade: food.quantidade,
          unidade: food.unidade,
          calorias: food.calorias,
          proteinas: food.proteinas,
          carboidratos: food.carboidratos,
          gorduras: food.gorduras,
          isPreCalculated: true,
        }
      })
    )
    setStagedItems((prev) => [...prev, ...newItems])
  }

  const handleSave = async () => {
    if (saving || !usuario?.id || stagedItems.length === 0) return
    if (mealType === "OUTRO" && !mealNome.trim()) return

    setSaving(true)
    try {
      await salvarRefeicao(
        usuario.id,
        mealType,
        stagedItems.map((item) => {
          const isTempItem = item.alimentoId <= 0
          const isPreCalculated = item.isPreCalculated // Values are already Total for the quantity

          const payload: any = {
            alimentoId: item.alimentoId,
            quantidade: item.quantidade,
            unidade: item.unidade,
          }

          if (!isTempItem && !isPreCalculated) {
            payload.baseOverride = {
              calorias: item.calorias,
              proteinas: item.proteinas,
              carboidratos: item.carboidratos,
              gorduras: item.gorduras,
            }
          }

          if (isTempItem) {
            payload.nome = item.nome

            // Server expects TOTAL values for the quantity provided
            // It will then normalize to 100g base: (Total / Qty) * 100

            if (isPreCalculated) {
              // Item values are ALREADY totals
              payload.calorias = item.calorias
              payload.proteinas = item.proteinas
              payload.carboidratos = item.carboidratos
              payload.gorduras = item.gorduras
            } else {
              // Item values are BASE (per 100g or per unit)
              // We must convert to totals based on unit type
              const multiplier = calcularMultiplicador(item.quantidade, item.unidade, item.pesoUnidade)
              payload.calorias = item.calorias * multiplier
              payload.proteinas = item.proteinas * multiplier
              payload.carboidratos = item.carboidratos * multiplier
              payload.gorduras = item.gorduras * multiplier
            }
          }

          return payload
        }),
        selectedDateKey, // Pass the selected date to save meal on that day
        mealType === "OUTRO" ? mealNome.trim() : undefined,
        mealType === "OUTRO" ? mealIcone : undefined,
        refeicaoId
      )
    } catch (error) {
      console.error("Erro ao salvar refeição:", error)
    } finally {
      setSaving(false)
    }
    router.push("/alimentacao")
  }

  const handleCancel = () => {
    router.push("/alimentacao")
  }

  return (
    <div
      className="flex-1 flex flex-col h-full overflow-hidden"
      // Ctrl/Cmd+Enter em qualquer campo salva a refeição. Na fase de captura, para o Enter
      // dos campos (adicionar alimento, analisar texto) não disparar junto.
      onKeyDownCapture={(e) => {
        const alvo = e.target as HTMLElement
        if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || !alvo.matches("input, textarea, select")) return
        if (alvo.closest(".fixed")) return // ponytail: dentro dos modais (overlay fixed) o atalho não vale
        if (alvo.closest("form")) return // editando um item: o Enter confirma o item primeiro, senão a edição se perde
        e.preventDefault()
        e.stopPropagation()
        handleSave()
      }}
    >
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto">
          <Link
            href="/alimentacao"
            className="flex items-center gap-2 text-slate-400 text-sm mb-3 hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-lg">arrow_back</span>
            Voltar ao Diário
          </Link>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900">
            Adicionar Refeição
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-slate-500 text-base">
              {formatSelectedDate()}
            </p>
            {isFuture && (
              <span className="px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 rounded-full">
                Futuro
              </span>
            )}
            {!isToday && !isFuture && (
              <span className="px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded-full">
                Retroativo
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column - Input */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              <MealTypeSelector selected={mealType} onChange={setMealType} />
              {mealType === "OUTRO" && (
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Nome da refeição
                    </label>
                    <input
                      type="text"
                      value={mealNome}
                      onChange={(e) => setMealNome(e.target.value)}
                      placeholder="Ex: Ceia"
                      disabled={!!refeicaoId}
                      className="w-full px-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-primary focus:border-primary outline-none disabled:bg-slate-100 disabled:text-slate-500"
                      autoFocus={!refeicaoId}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Ícone
                    </label>
                    <MealIconPicker selected={mealIcone} onChange={setMealIcone} />
                  </div>
                </div>
              )}
              {existingItems.length > 0 && (
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Já registrado nesta refeição
                  </label>
                  <div className="space-y-2">
                    {existingItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between items-center p-3 bg-slate-50 rounded-xl text-sm"
                      >
                        <span className="text-slate-700">
                          {item.nome} • {item.quantidade} {item.unidade}
                        </span>
                        <span className="font-bold text-slate-600">
                          {Math.round(item.calorias)} kcal
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <AiAnalyzer onFoodsConfirmed={handleFoodsFromIA} />
              {usuario?.id && (
                <FoodSearchInput
                  usuarioId={usuario.id}
                  onSelect={handleAddFood}
                  onCreateClick={() => setShowCreateModal(true)}
                />
              )}
              <StagedFoodList
                items={stagedItems}
                onRemove={handleRemoveItem}
                onUpdate={handleUpdateItem}
                onManualAdd={() => setShowCreateModal(true)}
              />
            </div>

            {/* Right Column - Summary */}
            <div className="lg:col-span-5">
              <MealSummaryCard
                items={stagedItems}
                existingTotals={existingTotals}
                metaCalorias={metaCalorias}
                caloriasConsumidasHoje={caloriasHoje}
                onSave={handleSave}
                onCancel={handleCancel}
                saving={saving}
                disabled={mealType === "OUTRO" && !mealNome.trim()}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Create Food Modal */}
      <CreateFoodModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={handleFoodCreated}
      />
    </div>
  )
}
