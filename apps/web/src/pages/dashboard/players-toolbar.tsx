import { Button } from '@heroui/react'
import { Download, Plus } from 'lucide-react'
import { dashboardInputClass } from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import type { AccountsFilter, SourceFilter } from '@/pages/dashboard/players.types.ts'

const SOURCE_OPTIONS = [
    { value: 'manual', label: 'Manual' },
    { value: 'fandom', label: 'Leaguepedia' },
    { value: 'all', label: 'All players' },
]

const ACCOUNT_OPTIONS = [
    { value: 'with', label: 'With accounts' },
    { value: 'without', label: 'Without accounts' },
]

interface PlayersToolbarProps {
    search: string
    onSearchChange: (search: string) => void
    sourceFilter: SourceFilter
    onSourceFilterChange: (source: SourceFilter) => void
    accountsFilter: AccountsFilter
    onAccountsFilterChange: (accounts: AccountsFilter) => void
    exportHref: string
    onAdd: () => void
    total: number
}

export function PlayersToolbar({
    search,
    onSearchChange,
    sourceFilter,
    onSourceFilterChange,
    accountsFilter,
    onAccountsFilterChange,
    exportHref,
    onAdd,
    total,
}: PlayersToolbarProps) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <input
                    type="text"
                    placeholder="Search player..."
                    className={`${dashboardInputClass} md:w-80`}
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                />
                <AsyncSelect
                    queryKey={['admin', 'options', 'player-source']}
                    placeholder="Manual"
                    value={sourceFilter}
                    selectedOptions={SOURCE_OPTIONS.filter((option) => option.value === sourceFilter)}
                    onChange={(value) => onSourceFilterChange((typeof value === 'string' ? value : 'manual') as SourceFilter)}
                    className="md:w-44"
                    loadOptions={async () => ({ data: SOURCE_OPTIONS })}
                />
                <AsyncSelect
                    queryKey={['admin', 'options', 'player-accounts']}
                    placeholder="Any accounts"
                    value={accountsFilter || null}
                    selectedOptions={ACCOUNT_OPTIONS.filter((option) => option.value === accountsFilter)}
                    onChange={(value) => onAccountsFilterChange((typeof value === 'string' ? value : '') as AccountsFilter)}
                    className="md:w-48"
                    loadOptions={async () => ({ data: ACCOUNT_OPTIONS })}
                />
                <a
                    href={exportHref}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                >
                    <Download className="h-4 w-4" />
                    Excel
                </a>
                <Button className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white" onClick={onAdd}>
                    <Plus className="h-4 w-4" />
                    Add Player
                </Button>
            </div>
            <span className="text-sm text-white/50">{total} players</span>
        </div>
    )
}
