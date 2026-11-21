import { Button } from '@heroui/react'
import { Check, Download, Plus } from 'lucide-react'
import { SearchInput } from '@/components/search-input.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { loadRegionOptions } from '@/pages/dashboard/assign/assign-region-options.ts'

interface AssignFiltersProps {
    search: string
    onSearchChange: (search: string) => void
    showUnassigned: boolean
    onToggleUnassigned: () => void
    region: string
    onRegionChange: (region: string) => void
    exportUrl: string
    onAdd: () => void
}

export function AssignFilters({
    search,
    onSearchChange,
    showUnassigned,
    onToggleUnassigned,
    region,
    onRegionChange,
    exportUrl,
    onAdd,
}: AssignFiltersProps) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <SearchInput
                label="Search summoners"
                placeholder="Search summoner..."
                value={search}
                onChange={onSearchChange}
                className="md:w-72 md:flex-none"
            />

            <button
                type="button"
                onClick={onToggleUnassigned}
                className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                    showUnassigned ? 'border-brand-500/30 bg-brand-500/15 text-brand-500' : 'border-white/5 bg-pb-graydark text-white/70'
                }`}
            >
                <span
                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                        showUnassigned
                            ? 'border-brand-500/40 bg-brand-500/20 text-brand-500'
                            : 'border-white/15 bg-transparent text-transparent'
                    }`}
                >
                    <Check className="h-3 w-3" />
                </span>
                Unassigned only
            </button>

            <AsyncSelect
                queryKey={['admin', 'options', 'summoner-regions']}
                placeholder="All servers"
                value={region || null}
                selectedOptions={region ? [{ value: region, label: region }] : []}
                onChange={(value) => onRegionChange(typeof value === 'string' ? value : '')}
                className="md:w-52"
                loadOptions={loadRegionOptions}
            />

            <a
                href={exportUrl}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
            >
                <Download className="h-4 w-4" />
                Excel
            </a>

            <Button className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white" onPress={onAdd}>
                <Plus className="h-4 w-4" />
                Add Summoner
            </Button>
        </div>
    )
}
