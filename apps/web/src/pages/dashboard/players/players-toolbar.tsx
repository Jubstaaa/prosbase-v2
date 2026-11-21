import { Button } from '@heroui/react'
import { SearchInput } from '@/components/search-input.tsx'
import { Download, Plus } from 'lucide-react'
import { OptionSelect, type SelectOption } from '@/components/option-select.tsx'
import type { AccountsFilter, SourceFilter } from '@/pages/dashboard/players/players.types.ts'

const SOURCE_OPTIONS: SelectOption<SourceFilter>[] = [
    { value: 'manual', label: 'Manual' },
    { value: 'fandom', label: 'Leaguepedia' },
    { value: 'all', label: 'All players' },
]

const ACCOUNT_OPTIONS: SelectOption<AccountsFilter>[] = [
    { value: '', label: 'Any accounts' },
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
                <SearchInput
                    label="Search players"
                    placeholder="Search player..."
                    value={search}
                    onChange={onSearchChange}
                    className="md:w-80 md:flex-none"
                />
                <OptionSelect
                    label="Source"
                    placeholder="Manual"
                    options={SOURCE_OPTIONS}
                    value={sourceFilter}
                    onChange={(value) => onSourceFilterChange(value ?? 'manual')}
                    className="md:w-44"
                />
                <OptionSelect
                    label="Accounts"
                    placeholder="Any accounts"
                    options={ACCOUNT_OPTIONS}
                    value={accountsFilter}
                    onChange={(value) => onAccountsFilterChange(value ?? '')}
                    className="md:w-48"
                />
                <a
                    href={exportHref}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                >
                    <Download className="h-4 w-4" />
                    Excel
                </a>
                <Button className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white" onPress={onAdd}>
                    <Plus className="h-4 w-4" />
                    Add Player
                </Button>
            </div>
            <span className="text-sm text-white/50">{total} players</span>
        </div>
    )
}
