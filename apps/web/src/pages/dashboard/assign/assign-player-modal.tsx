import { useState } from 'react'

import type { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import {
    DashboardError,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'
import { getErrorMessage } from '@/lib/api-core.ts'

import type { Summoner } from './assign-summoner-row.tsx'

import { loadAdminPlayerOptions } from '../admin-player-options.ts'

interface AssignPlayerModalProps {
    assign: ReturnType<typeof useSummonerMutations>['assign']
    onClose: () => void
    summoner: Summoner
}

export function AssignPlayerModal({
    assign,
    onClose,
    summoner,
}: AssignPlayerModalProps) {
    const [playerLabel, setPlayerLabel] = useState(
        summoner.player?.rosterName ?? ''
    )
    const [error, setError] = useState('')

    const handleAssign = async (playerId: number) => {
        setError('')
        try {
            await assign.mutateAsync({ playerId, summonerId: summoner.puuid })
            onClose()
        } catch (failure) {
            setError(getErrorMessage(failure, 'Failed to assign player'))
        }
    }

    return (
        <DashboardModal
            description="Search and select a player."
            isOpen
            onClose={onClose}
            size="sm"
            title={`Assign Player to ${summoner.gameName}#${summoner.tagLine}`}>
            <AsyncSelect
                loadOptions={loadAdminPlayerOptions}
                onChange={(value, option) => {
                    if (typeof value !== 'string') return
                    const nextOption =
                        option && !Array.isArray(option) ? option : null
                    setPlayerLabel(nextOption?.label ?? '')
                    void handleAssign(Number(value))
                }}
                placeholder="Search player..."
                queryKey={['admin', 'options', 'assign-player-select']}
                renderValue={() => playerLabel || 'Select player'}
                value={summoner.player ? String(summoner.player.id) : null}
            />
            <DashboardError message={error} />
        </DashboardModal>
    )
}
