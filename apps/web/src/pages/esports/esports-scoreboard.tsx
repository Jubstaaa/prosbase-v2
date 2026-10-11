import { EmptyState } from '@/components/empty-state.tsx'
import { useDdragonVersion } from '@/lib/ddragon.ts'

import { EsportsGoldChart } from './esports-gold-chart.tsx'
import { EsportsObjectives } from './esports-objectives.tsx'
import { EsportsSideTable } from './esports-side-table.tsx'
import type { EsportsScoreboardProps } from './esports.types.ts'

const WAITING_MESSAGES = {
    unstarted: 'Lineups and live stats appear once this game starts',
    inProgress: 'Waiting for the first live frames from the broadcast',
    completed: 'No stats were recorded for this game',
}

export function EsportsScoreboard({ game, teams }: EsportsScoreboardProps) {
    const { data: version } = useDdragonVersion()

    const snapshot = game.snapshot
    if (!snapshot) return <EmptyState message={WAITING_MESSAGES[game.state]} icon="clock" />
    if (!version) return <div className="h-96 animate-pulse rounded-2xl bg-pb-graymid" />

    const isLive = game.state === 'inProgress'
    const blueTeam = teams.find((team) => team.id === game.blueTeamId)
    const redTeam = teams.find((team) => team.id === game.redTeamId)

    return (
        <div className="flex flex-col gap-4">
            {snapshot.hasStats ? (
                <EsportsObjectives blue={snapshot.blue} red={snapshot.red} />
            ) : (
                <p className="rounded-2xl border border-white/5 bg-pb-graymid px-5 py-4 text-sm text-white/50">
                    Live stats are switched off for this game, so only the lineups are shown.
                </p>
            )}

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <EsportsSideTable side="blue" hasStats={snapshot.hasStats} isLive={isLive} team={blueTeam} data={snapshot.blue} />
                <EsportsSideTable side="red" hasStats={snapshot.hasStats} isLive={isLive} team={redTeam} data={snapshot.red} />
            </div>

            {game.state === 'completed' && snapshot.hasStats && <EsportsGoldChart gameId={game.id} />}

            {snapshot.patch && (
                <p className="text-right text-[11px] text-white/25">
                    Patch {snapshot.patch.split('.').slice(0, 2).join('.')}
                    {isLive && ' · Stats run about a minute behind the broadcast'}
                </p>
            )}
        </div>
    )
}
