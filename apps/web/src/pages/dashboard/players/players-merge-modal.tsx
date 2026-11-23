import { Button } from '@heroui/react'
import { adminApi } from '@/lib/api.ts'
import { getPlayerImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { DashboardError, DashboardModal, dashboardLabelClass } from '@/components/dashboard-ui.tsx'
import { AsyncSelect, type AsyncSelectOption } from '@/components/async-select.tsx'

interface PlayerMergeModalProps {
    isOpen: boolean
    onClose: () => void
    onMerge: () => void
    isSubmitting: boolean
    actionError: string
    targetId: string | null
    targetOption: AsyncSelectOption | null
    onTargetIdChange: (targetId: string | null) => void
    onTargetOptionChange: (option: AsyncSelectOption | null) => void
}

export function PlayerMergeModal({
    isOpen,
    onClose,
    onMerge,
    isSubmitting,
    actionError,
    targetId,
    targetOption,
    onTargetIdChange,
    onTargetOptionChange,
}: PlayerMergeModalProps) {
    return (
        <DashboardModal
            isOpen={isOpen}
            onClose={onClose}
            title="Merge into Fandom Player"
            description="Moves summoners to the fandom player and deletes the manual record. The fandom player keeps its own slug and fandom data."
            size="md"
            footer={
                <>
                    <Button variant="ghost" className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60" onPress={onClose}>
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        isPending={isSubmitting}
                        onPress={onMerge}
                    >
                        {isSubmitting ? 'Merging...' : 'Merge'}
                    </Button>
                </>
            }
        >
            <div className="space-y-2">
                <span className={dashboardLabelClass}>Fandom Player</span>
                <AsyncSelect
                    queryKey={['admin', 'options', 'manual-player-merge-target']}
                    aria-label="Fandom Player"
                    placeholder="Find fandom player..."
                    value={targetId}
                    selectedOptions={targetOption ? [targetOption] : []}
                    onChange={(value, option) => {
                        onTargetIdChange(typeof value === 'string' ? value : null)
                        onTargetOptionChange(!Array.isArray(option) ? (option ?? null) : null)
                    }}
                    loadOptions={async ({ search: term }) => {
                        const result = await adminApi.searchPlayersBySource(term, 'fandom')
                        return result.map((player) => ({
                            value: String(player.id),
                            label: player.rosterName ?? player.slug,
                            subtitle: player.team?.name ?? player.slug,
                            imageUrl: getPlayerImage(player.photo, SMALL_IMAGE_WIDTH),
                        }))
                    }}
                />
            </div>

            <DashboardError message={actionError} />
        </DashboardModal>
    )
}
