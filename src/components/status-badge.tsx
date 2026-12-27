import { Badge } from '@/components/ui/badge'
import type { SermonStatus } from '@/lib/types'

export const SERMON_STATUS: Record<SermonStatus, { label: string; variant: 'default' | 'gold' | 'secondary' | 'outline' | 'success' | 'warning' }> = {
  RASCUNHO: { label: 'Rascunho', variant: 'secondary' },
  EM_ELABORACAO: { label: 'Em elaboração', variant: 'warning' },
  EM_REVISAO: { label: 'Em revisão', variant: 'gold' },
  PRONTO: { label: 'Pronto', variant: 'success' },
  MINISTRADO: { label: 'Ministrado', variant: 'default' },
  ARQUIVADO: { label: 'Arquivado', variant: 'outline' },
}

export const SERMON_TYPES: Record<string, string> = {
  EXPOSITIVO: 'Expositivo',
  TEMATICO: 'Temático',
  TEXTUAL: 'Textual',
  EVANGELISTICO: 'Evangelístico',
  DOUTRINARIO: 'Doutrinário',
  DEVOCIONAL: 'Devocional',
  ESTUDO_BIBLICO: 'Estudo bíblico',
  OUTROS: 'Outros',
}

export function StatusBadge({ status }: { status: SermonStatus }) {
  const config = SERMON_STATUS[status] ?? { label: status, variant: 'secondary' as const }
  return <Badge variant={config.variant}>{config.label}</Badge>
}
