import { useState } from 'react'
import { getErrorMessage } from '@/lib/api.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import { DashboardError, DashboardModal } from '@/components/dashboard-ui.tsx'
import type { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { loadAdminPlayerOptions } from '../admin-player-options.ts'
import type { Summoner } from './assign-summoner-row.tsx'

interface AssignPlayerModalProps {
    /** Mount it per summoner so the picker starts from that summoner's player. */
    summoner: Summoner
    assign: ReturnType<typeof useSummonerMutations>['assign']
    onClose: () => void
}

// Picking a player assigns it at once; there is nothing else to fill in.
export function AssignPlayerModal({ summoner, assign, onClose }: AssignPlayerModalProps) {
    const [playerLabel, setPlayerLabel] = useState(summoner.player?.rosterName ?? '')
    const [error, setError] = useState('')

    const handleAssign = async (playerId: number) => {
        setError('')
        try {
            await assign.mutateAsync({ summonerId: summoner.puuid, playerId })
            onClose()
        } catch (failure) {
            setError(getErrorMessage(failure, 'Failed to assign player'))
        }
    }

    return (
        <DashboardModal
            isOpen
            onClose={onClose}
            size="sm"
            title={`Assign Player to ${summoner.gameName}#${summoner.tagLine}`}
            description="Search and select a player."
        >
            <AsyncSelect
                queryKey={['admin', 'options', 'assign-player-select']}
                placeholder="Search player..."
                value={summoner.player ? String(summoner.player.id) : null}
                onChange={(value, option) => {
                    if (typeof value !== 'string') return
                    const nextOption = option && !Array.isArray(option) ? option : null
                    setPlayerLabel(nextOption?.label ?? '')
                    void handleAssign(Number(value))
                }}
                loadOptions={loadAdminPlayerOptions}
                renderValue={() => playerLabel || 'Select player'}
            />
            <DashboardError message={error} />
        </DashboardModal>
    )
}
