import type { PlayerOverview, PlayerProfile } from '@prosbase/shared/player'

import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router'

import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { cn } from '@/lib/cn.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { getStreamSource } from '@/pages/player/player.utils.ts'
import { usePlayerQuery } from '@/pages/player/use-player.ts'

import { OverviewSummaryCard } from './overview-summary-card.tsx'
import { PlayerStreamCard } from './player-stream-card.tsx'

export function PlayerOverviewTab() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    const {
        data: overview,
        isLoadingError: isOverviewError,
        refetch: refetchOverview,
    } = useQuery({ ...playerQueries.overview(slug ?? ''), enabled: !!slug })

    const {
        hasAccounts,
        selectedAccount,
        selectedSummoner,
        setSelectedAccountId,
        sortedAccounts,
    } = useAccountSelection(player, overview)
    const streamSource = getStreamSource(player)
    const hasStreamCard = !!streamSource

    if (!player) return null

    return (
        <div
            className={cn(
                'items-start gap-6',
                hasAccounts && hasStreamCard
                    ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px]'
                    : 'flex flex-col'
            )}>
            <div className="flex flex-col gap-6">
                {hasAccounts && (
                    <div className="bg-pb-graymid rounded-[28px] border border-white/5 p-5 lg:p-6">
                        {isOverviewError && (
                            <ErrorMessage
                                className="py-4"
                                message="Failed to load this player's ranked overview."
                                onRetry={() => void refetchOverview()}
                            />
                        )}
                        <OverviewSummaryCard
                            onSelectAccount={setSelectedAccountId}
                            overview={overview}
                            player={player}
                            selectedAccount={selectedAccount}
                            selectedSummoner={selectedSummoner}
                            sortedAccounts={sortedAccounts}
                        />
                    </div>
                )}
            </div>

            {hasStreamCard && (
                <div className="flex flex-col gap-6">
                    <PlayerStreamCard source={streamSource} />
                </div>
            )}
        </div>
    )
}

function useAccountSelection(
    player: PlayerProfile | undefined,
    overview: PlayerOverview | undefined
) {
    const sortedAccounts = useMemo(
        () =>
            [...(player?.summoners ?? [])].sort(
                (a, b) => (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)
            ),
        [player?.summoners]
    )
    const hasAccounts = sortedAccounts.length > 0
    const defaultAccountId =
        overview?.summary.selectedAccountId ?? sortedAccounts[0]?.id ?? null
    const [selectedAccountId, setSelectedAccountId] = useState<null | string>(
        defaultAccountId
    )

    const [appliedDefaultAccountId, setAppliedDefaultAccountId] =
        useState(defaultAccountId)
    if (appliedDefaultAccountId !== defaultAccountId) {
        setAppliedDefaultAccountId(defaultAccountId)
        setSelectedAccountId(defaultAccountId)
    }

    const selectedSummoner =
        sortedAccounts.find(account => account.id === selectedAccountId) ??
        sortedAccounts[0] ??
        null
    const selectedAccount =
        overview?.accounts.find(account => account.id === selectedAccountId) ??
        overview?.accounts.find(
            account => account.id === selectedSummoner?.id
        ) ??
        overview?.accounts[0]

    return {
        hasAccounts,
        selectedAccount,
        selectedSummoner,
        setSelectedAccountId,
        sortedAccounts,
    }
}
