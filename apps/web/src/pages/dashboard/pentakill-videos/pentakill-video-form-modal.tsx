import { useState } from 'react'
import { Button } from '@heroui/react'
import { getChampionIcon, type DdragonChampion } from '@/lib/ddragon.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import { DashboardError, DashboardModal, dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'
import type { usePentakillVideoMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { loadAdminPlayerOptions } from '../admin-player-options.ts'

export interface PentakillVideoForm {
    id: number | null
    playerId: number | null
    playerLabel: string
    championId: string
    url: string
}

interface PentakillVideoFormModalProps {
    /** The entry to edit, or an empty form for a new one. Mount it per opening so it starts fresh. */
    initial: PentakillVideoForm
    champions: DdragonChampion[]
    save: ReturnType<typeof usePentakillVideoMutations>['save']
    onClose: () => void
}

export function PentakillVideoFormModal({ initial, champions, save, onClose }: PentakillVideoFormModalProps) {
    const [form, setForm] = useState(initial)
    const selectedChampion = champions.find((champion) => champion.key === form.championId) ?? null
    const isIncomplete = !form.playerId || !form.championId || !form.url.trim()

    const close = () => {
        onClose()
        save.reset()
    }

    const submit = () => {
        const video = { playerId: Number(form.playerId), championId: Number(form.championId), url: form.url.trim() }
        save.mutate({ id: form.id, video }, { onSuccess: close })
    }

    return (
        <DashboardModal
            isOpen
            onClose={close}
            size="md"
            title={form.id ? 'Edit Entry' : 'Add Entry'}
            description="Select a player, champion, and YouTube URL."
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                        onPress={close}
                    >
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        isDisabled={isIncomplete || save.isPending}
                        onPress={submit}
                    >
                        {form.id ? 'Save Changes' : 'Create Entry'}
                    </Button>
                </>
            }
        >
            <div className="space-y-3">
                <div className="space-y-2">
                    <span className={dashboardLabelClass}>Player</span>
                    <AsyncSelect
                        queryKey={['admin', 'options', 'pentakill-video-players']}
                        aria-label="Player"
                        placeholder="Search player..."
                        value={form.playerId ? String(form.playerId) : null}
                        onChange={(value, option) => {
                            const nextValue = typeof value === 'string' ? value : null
                            const nextOption = option && !Array.isArray(option) ? option : null
                            setForm((prev) =>
                                nextValue
                                    ? { ...prev, playerId: Number(nextValue), playerLabel: nextOption?.label ?? prev.playerLabel }
                                    : { ...prev, playerId: null, playerLabel: '' },
                            )
                        }}
                        loadOptions={loadAdminPlayerOptions}
                        renderValue={() => form.playerLabel || 'Selected player'}
                    />
                </div>

                <div className="space-y-2">
                    <span className={dashboardLabelClass}>Champion</span>
                    <AsyncSelect
                        queryKey={['admin', 'options', 'pentakill-video-champions']}
                        aria-label="Champion"
                        placeholder="Select champion"
                        value={form.championId || null}
                        onChange={(value) => setForm((prev) => ({ ...prev, championId: typeof value === 'string' ? value : '' }))}
                        loadOptions={({ search }) => ({
                            data: champions
                                .filter((champion) => !search.trim() || champion.name.toLowerCase().includes(search.trim().toLowerCase()))
                                .map((champion) => ({
                                    value: champion.key,
                                    label: champion.name,
                                    imageUrl: getChampionIcon(champion.image.full),
                                })),
                        })}
                        renderValue={() => selectedChampion?.name ?? 'Selected champion'}
                    />
                </div>

                <div className="space-y-2">
                    <label className={dashboardLabelClass} htmlFor="pentakill-video-url">
                        YouTube URL
                    </label>
                    <input
                        id="pentakill-video-url"
                        type="text"
                        value={form.url}
                        onChange={(e) => setForm((prev) => ({ ...prev, url: e.target.value }))}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className={dashboardInputClass}
                    />
                </div>

                <DashboardError message={save.error?.message} />
            </div>
        </DashboardModal>
    )
}
