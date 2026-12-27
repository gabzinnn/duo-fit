import { AppLayout } from "@/app/components/layout"
import { AssistenteContent } from "@/app/components/assistente/AssistenteContent"

// As server actions do chat rodam nesta rota: buscas na web podem passar do limite padrão
export const maxDuration = 60

export default function AssistentePage() {
  return (
    <AppLayout>
      <AssistenteContent />
    </AppLayout>
  )
}
