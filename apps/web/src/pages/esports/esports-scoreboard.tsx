import type { EsportsEventTeam, EsportsGame } from '@prosbase/shared/esports'

import { Skeleton } from '@heroui/react'

import { EmptyState } from '@/components/ui/empty-state.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { useDdragonVersion } from '@/lib/lol/use-ddragon.ts'

import { EsportsObjectives } from '../../features/esports/esports-objectives.tsx'
import { EsportsSideTable } from '../../features/esports/esports-side-table.tsx'
import { EsportsEventLog } from './esports-event-log.tsx'
import { EsportsGoldChart } from './esports-gold-chart.tsx'

interface EsportsScoreboardProps {
    game: EsportsGame
    teams: EsportsEventTeam[]
}

const WAITING_MESSAGES = {
    completed: 'No stats were recorded for this game',
    inProgress: 'Waiting for the first live frames from the broadcast',
    unstarted: 'Lineups and live stats appear once this game starts',
}

export function EsportsScoreboard({ game, teams }: EsportsScoreboardProps) {
    const { hideScores } = useEsportsPrefs()
    const { data: version } = useDdragonVersion()

    const snapshot = game.snapshot
    if (!snapshot)
        return (
            <EmptyState icon="clock" message={WAITING_MESSAGES[game.state]} />
        )
    if (!version)
        return (
            <Skeleton
                animationType="pulse"
                className="h-96 rounded-2xl bg-pb-graymid"
            />
        )

    const isLive = game.state === 'inProgress'
    const showStats = snapshot.hasStats && !hideScores
    const blueTeam = teams.find(team => team.id === game.blueTeamId)
    const redTeam = teams.find(team => team.id === game.redTeamId)
    const isBlueLeft = game.blueTeamId !== teams[1]?.id
    const blueCode = blueTeam?.code ?? 'Blue'
    const redCode = redTeam?.code ?? 'Red'

    return (
        <div className="flex flex-col gap-4">
            <ObjectivesOrNotice
                blueCode={blueCode}
                hideScores={hideScores}
                isBlueLeft={isBlueLeft}
                redCode={redCode}
                showStats={showStats}
                snapshot={snapshot}
            />

            <div className="flex flex-col gap-4">
                <EsportsSideTable
                    data={snapshot.blue}
                    hasStats={showStats}
                    isLive={isLive}
                    side="blue"
                    team={blueTeam}
                />
                <EsportsSideTable
                    data={snapshot.red}
                    hasStats={showStats}
                    isLive={isLive}
                    side="red"
                    team={redTeam}
                />
            </div>

            {showStats && (
                <EsportsEventLog
                    blueCode={blueCode}
                    events={game.events ?? []}
                    redCode={redCode}
                />
            )}

            {game.state === 'completed' && showStats && (
                <EsportsGoldChart
                    blueCode={blueCode}
                    gameId={game.id}
                    isBlueLeft={isBlueLeft}
                    redCode={redCode}
                />
            )}

            {snapshot.patch && (
                <PatchNote isLive={isLive} patch={snapshot.patch} />
            )}
        </div>
    )
}

function ObjectivesOrNotice({
    blueCode,
    hideScores,
    isBlueLeft,
    redCode,
    showStats,
    snapshot,
}: {
    blueCode: string
    hideScores: boolean
    isBlueLeft: boolean
    redCode: string
    showStats: boolean
    snapshot: NonNullable<EsportsGame['snapshot']>
}) {
    return showStats ? (
        <EsportsObjectives
            blue={snapshot.blue}
            blueCode={blueCode}
            blueWinProbability={snapshot.blueWinProbability ?? null}
            isBlueLeft={isBlueLeft}
            red={snapshot.red}
            redCode={redCode}
        />
    ) : (
        <p className="rounded-2xl border border-white/5 bg-pb-graymid px-5 py-4 text-sm text-white/50">
            {hideScores
                ? 'Scores are hidden, so only the lineups are shown.'
                : 'Live stats are switched off for this game, so only the lineups are shown.'}
        </p>
    )
}

function PatchNote({ isLive, patch }: { isLive: boolean; patch: string }) {
    return (
        <p className="text-right text-2xs text-white/50">
            Patch {patch.split('.').slice(0, 2).join('.')}
            {isLive && ' · Stats run about a minute behind the broadcast'}
        </p>
    )
}
