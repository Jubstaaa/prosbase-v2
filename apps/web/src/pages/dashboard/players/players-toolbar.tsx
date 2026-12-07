import { Download, Plus } from 'lucide-react'

import type {
    AccountsFilter,
    SourceFilter,
} from '@/pages/dashboard/players/players.types.ts'

import {
    OptionSelect,
    type SelectOption,
} from '@/components/filters/option-select.tsx'
import { SearchInput } from '@/components/filters/search-input.tsx'
import { Button } from '@/components/ui/button.tsx'

const SOURCE_OPTIONS: SelectOption<SourceFilter>[] = [
    { label: 'Manual', value: 'manual' },
    { label: 'Leaguepedia', value: 'fandom' },
    { label: 'All players', value: 'all' },
]

const ACCOUNT_OPTIONS: SelectOption<AccountsFilter>[] = [
    { label: 'Any accounts', value: '' },
    { label: 'With accounts', value: 'with' },
    { label: 'Without accounts', value: 'without' },
]

interface PlayersToolbarProps {
    accountsFilter: AccountsFilter
    exportHref: string
    onAccountsFilterChange: (accounts: AccountsFilter) => void
    onAdd: () => void
    onSearchChange: (search: string) => void
    onSourceFilterChange: (source: SourceFilter) => void
    search: string
    sourceFilter: SourceFilter
    total: number
}

export function PlayersToolbar({
    accountsFilter,
    exportHref,
    onAccountsFilterChange,
    onAdd,
    onSearchChange,
    onSourceFilterChange,
    search,
    sourceFilter,
    total,
}: PlayersToolbarProps) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <SearchInput
                    className="md:w-80 md:flex-none"
                    label="Search players"
                    onChange={onSearchChange}
                    placeholder="Search player..."
                    value={search}
                />
                <OptionSelect
                    className="md:w-44"
                    label="Source"
                    onChange={value => {
                        onSourceFilterChange(value ?? 'manual')
                    }}
                    options={SOURCE_OPTIONS}
                    placeholder="Manual"
                    value={sourceFilter}
                />
                <OptionSelect
                    className="md:w-48"
                    label="Accounts"
                    onChange={value => {
                        onAccountsFilterChange(value ?? '')
                    }}
                    options={ACCOUNT_OPTIONS}
                    placeholder="Any accounts"
                    value={accountsFilter}
                />
                <a
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                    href={exportHref}>
                    <Download className="h-4 w-4" />
                    Excel
                </a>
                <Button
                    className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                    onClick={onAdd}
                    type="button">
                    <Plus className="h-4 w-4" />
                    Add Player
                </Button>
            </div>
            <span className="text-sm text-white/50">{total} players</span>
        </div>
    )
}
