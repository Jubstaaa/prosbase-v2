import { Check, Download, Plus } from 'lucide-react'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { SearchInput } from '@/components/filters/search-input.tsx'
import { Button } from '@/components/ui/button.tsx'
import { loadRegionOptions } from '@/pages/dashboard/assign/assign-region-options.ts'

interface AssignFiltersProps {
    exportUrl: string
    onAdd: () => void
    onRegionChange: (region: string) => void
    onSearchChange: (search: string) => void
    onToggleUnassigned: () => void
    region: string
    search: string
    showUnassigned: boolean
}

export function AssignFilters({
    exportUrl,
    onAdd,
    onRegionChange,
    onSearchChange,
    onToggleUnassigned,
    region,
    search,
    showUnassigned,
}: AssignFiltersProps) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <SearchInput
                className="md:w-72 md:flex-none"
                label="Search summoners"
                onChange={onSearchChange}
                placeholder="Search summoner..."
                value={search}
            />

            <button
                className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                    showUnassigned
                        ? 'border-brand-500/30 bg-brand-500/15 text-brand-500'
                        : 'border-white/5 bg-pb-graydark text-white/70'
                }`}
                onClick={onToggleUnassigned}
                type="button">
                <span
                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                        showUnassigned
                            ? 'border-brand-500/40 bg-brand-500/20 text-brand-500'
                            : 'border-white/15 bg-transparent text-transparent'
                    }`}>
                    <Check className="h-3 w-3" />
                </span>
                Unassigned only
            </button>

            <AsyncSelect
                className="md:w-52"
                loadOptions={loadRegionOptions}
                onChange={value => {
                    onRegionChange(typeof value === 'string' ? value : '')
                }}
                placeholder="All servers"
                queryKey={['admin', 'options', 'summoner-regions']}
                selectedOptions={
                    region ? [{ label: region, value: region }] : []
                }
                value={region || null}
            />

            <a
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                href={exportUrl}>
                <Download className="h-4 w-4" />
                Excel
            </a>

            <Button
                className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                onClick={onAdd}
                type="button">
                <Plus className="h-4 w-4" />
                Add Summoner
            </Button>
        </div>
    )
}
