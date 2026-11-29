import { Button } from '@heroui/react'
import { useState } from 'react'

import type { usePentakillVideoMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import {
    DashboardError,
    dashboardInputClass,
    dashboardLabelClass,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'
import { type DdragonChampion, getChampionIcon } from '@/lib/lol/ddragon.ts'

import { loadAdminPlayerOptions } from '../admin-player-options.ts'

export interface PentakillVideoForm {
    championId: string
    id: null | number
    playerId: null | number
    playerLabel: string
    url: string
}

interface PentakillVideoFormModalProps {
    champions: DdragonChampion[]
    initial: PentakillVideoForm
    onClose: () => void
    save: ReturnType<typeof usePentakillVideoMutations>['save']
}

export function PentakillVideoFormModal({
    champions,
    initial,
    onClose,
    save,
}: PentakillVideoFormModalProps) {
    const [form, setForm] = useState(initial)
    const selectedChampion =
        champions.find(champion => champion.key === form.championId) ?? null
    const isIncomplete = !form.playerId || !form.championId || !form.url.trim()

    const close = () => {
        onClose()
        save.reset()
    }

    const submit = () => {
        const video = {
            championId: Number(form.championId),
            playerId: Number(form.playerId),
            url: form.url.trim(),
        }
        save.mutate({ id: form.id, video }, { onSuccess: close })
    }

    return (
        <DashboardModal
            description="Select a player, champion, and YouTube URL."
            footer={
                <>
                    <Button
                        className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                        onPress={close}
                        variant="ghost">
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        isDisabled={isIncomplete || save.isPending}
                        onPress={submit}>
                        {form.id ? 'Save Changes' : 'Create Entry'}
                    </Button>
                </>
            }
            isOpen
            onClose={close}
            size="md"
            title={form.id ? 'Edit Entry' : 'Add Entry'}>
            <div className="space-y-3">
                <div className="space-y-2">
                    <span className={dashboardLabelClass}>Player</span>
                    <AsyncSelect
                        aria-label="Player"
                        loadOptions={loadAdminPlayerOptions}
                        onChange={(value, option) => {
                            const nextValue =
                                typeof value === 'string' ? value : null
                            const nextOption =
                                option && !Array.isArray(option) ? option : null
                            setForm(prev =>
                                nextValue
                                    ? {
                                          ...prev,
                                          playerId: Number(nextValue),
                                          playerLabel:
                                              nextOption?.label ??
                                              prev.playerLabel,
                                      }
                                    : {
                                          ...prev,
                                          playerId: null,
                                          playerLabel: '',
                                      }
                            )
                        }}
                        placeholder="Search player..."
                        queryKey={[
                            'admin',
                            'options',
                            'pentakill-video-players',
                        ]}
                        renderValue={() =>
                            form.playerLabel || 'Selected player'
                        }
                        value={form.playerId ? String(form.playerId) : null}
                    />
                </div>

                <div className="space-y-2">
                    <span className={dashboardLabelClass}>Champion</span>
                    <AsyncSelect
                        aria-label="Champion"
                        loadOptions={({ search }) => ({
                            data: champions
                                .filter(
                                    champion =>
                                        !search.trim() ||
                                        champion.name
                                            .toLowerCase()
                                            .includes(
                                                search.trim().toLowerCase()
                                            )
                                )
                                .map(champion => ({
                                    imageUrl: getChampionIcon(
                                        champion.image.full
                                    ),
                                    label: champion.name,
                                    value: champion.key,
                                })),
                        })}
                        onChange={value => {
                            setForm(prev => ({
                                ...prev,
                                championId:
                                    typeof value === 'string' ? value : '',
                            }))
                        }}
                        placeholder="Select champion"
                        queryKey={[
                            'admin',
                            'options',
                            'pentakill-video-champions',
                        ]}
                        renderValue={() =>
                            selectedChampion?.name ?? 'Selected champion'
                        }
                        value={form.championId || null}
                    />
                </div>

                <div className="space-y-2">
                    <label
                        className={dashboardLabelClass}
                        htmlFor="pentakill-video-url">
                        YouTube URL
                    </label>
                    <input
                        className={dashboardInputClass}
                        id="pentakill-video-url"
                        onChange={e => {
                            setForm(prev => ({ ...prev, url: e.target.value }))
                        }}
                        placeholder="https://www.youtube.com/watch?v=..."
                        type="text"
                        value={form.url}
                    />
                </div>

                <DashboardError message={save.error?.message} />
            </div>
        </DashboardModal>
    )
}
