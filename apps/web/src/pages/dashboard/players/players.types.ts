import type { ManualPlayerListPage } from '@/lib/api.ts'

export type AccountsFilter = '' | 'with' | 'without'

export type ManualPlayer = ManualPlayerListPage['data'][number]
export type SourceFilter = 'all' | 'fandom' | 'manual'
