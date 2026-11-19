import type { ManualPlayerListPage } from '@/lib/api.ts'

export type ManualPlayer = ManualPlayerListPage['data'][number]

export type SourceFilter = 'manual' | 'fandom' | 'all'
export type AccountsFilter = '' | 'with' | 'without'
