import {
    AsyncSelect,
    type AsyncSelectOption,
} from '@/components/filters/async-select.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
    DashboardError,
    dashboardLabelClass,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'
import { adminApi } from '@/lib/admin-api.ts'
import { getPlayerImage } from '@/lib/images.ts'

interface PlayerMergeModalProps {
    actionError: string
    isOpen: boolean
    isSubmitting: boolean
    onClose: () => void
    onMerge: () => void
    onTargetIdChange: (targetId: null | string) => void
    onTargetOptionChange: (option: AsyncSelectOption | null) => void
    targetId: null | string
    targetOption: AsyncSelectOption | null
}

export function PlayerMergeModal({
    actionError,
    isOpen,
    isSubmitting,
    onClose,
    onMerge,
    onTargetIdChange,
    onTargetOptionChange,
    targetId,
    targetOption,
}: PlayerMergeModalProps) {
    return (
        <DashboardModal
            description="Moves summoners to the fandom player and deletes the manual record. The fandom player keeps its own slug and fandom data."
            footer={
                <>
                    <Button
                        className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                        onClick={onClose}
                        type="button"
                        variant="ghost">
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        disabled={isSubmitting}
                        onClick={onMerge}
                        type="button">
                        {isSubmitting ? 'Merging...' : 'Merge'}
                    </Button>
                </>
            }
            isOpen={isOpen}
            onClose={onClose}
            size="md"
            title="Merge into Fandom Player">
            <div className="space-y-2">
                <span className={dashboardLabelClass}>Fandom Player</span>
                <AsyncSelect
                    aria-label="Fandom Player"
                    loadOptions={async ({ search: term }) => {
                        const result = await adminApi.searchPlayersBySource(
                            term,
                            'fandom'
                        )
                        return result.map(player => ({
                            imageUrl: getPlayerImage(player.photo),
                            label: player.rosterName ?? player.slug,
                            subtitle: player.team?.name ?? player.slug,
                            value: String(player.id),
                        }))
                    }}
                    onChange={(value, option) => {
                        onTargetIdChange(
                            typeof value === 'string' ? value : null
                        )
                        onTargetOptionChange(
                            !Array.isArray(option) ? (option ?? null) : null
                        )
                    }}
                    placeholder="Find fandom player..."
                    queryKey={[
                        'admin',
                        'options',
                        'manual-player-merge-target',
                    ]}
                    selectedOptions={targetOption ? [targetOption] : []}
                    value={targetId}
                />
            </div>

            <DashboardError message={actionError} />
        </DashboardModal>
    )
}
