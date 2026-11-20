import { EmptyState } from '@/components/empty-state.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { useDdragonVersion } from '@/lib/use-ddragon.ts'

import { EsportsEventLog } from './esports-event-log.tsx'
import { EsportsGoldChart } from './esports-gold-chart.tsx'
import { EsportsObjectives } from './esports-objectives.tsx'
import { EsportsSideTable } from './esports-side-table.tsx'
import { Skeleton } from '@heroui/react'
import type { EsportsGame, EsportsEventTeam } from '@prosbase/shared'

interface EsportsScoreboardProps {
    game: EsportsGame
    teams: EsportsEventTeam[]
}

const WAITING_MESSAGES = {
    unstarted: 'Lineups and live stats appear once this game starts',
    inProgress: 'Waiting for the first live frames from the broadcast',
    completed: 'No stats were recorded for this game',
}

export function EsportsScoreboard({ game, teams }: EsportsScoreboardProps) {
    const { hideScores } = useEsportsPrefs()
    const { data: version } = useDdragonVersion()

    const snapshot = game.snapshot
    if (!snapshot) return <EmptyState message={WAITING_MESSAGES[game.state]} icon="clock" />
    if (!version) return <Skeleton animationType="pulse" className="h-96 rounded-2xl bg-pb-graymid" />

    const isLive = game.state === 'inProgress'
    const showStats = snapshot.hasStats && !hideScores
    const blueTeam = teams.find((team) => team.id === game.blueTeamId)
    const redTeam = teams.find((team) => team.id === game.redTeamId)
    const isBlueLeft = game.blueTeamId !== teams[1]?.id
    const blueCode = blueTeam?.code ?? 'Blue'
    const redCode = redTeam?.code ?? 'Red'

    return (
        <div className="flex flex-col gap-4">
            {showStats ? (
                <EsportsObjectives
                    isBlueLeft={isBlueLeft}
                    blueWinProbability={snapshot.blueWinProbability ?? null}
                    blueCode={blueCode}
                    redCode={redCode}
                    blue={snapshot.blue}
                    red={snapshot.red}
                />
            ) : (
                <p className="rounded-2xl border border-white/5 bg-pb-graymid px-5 py-4 text-sm text-white/50">
                    {hideScores
                        ? 'Scores are hidden, so only the lineups are shown.'
                        : 'Live stats are switched off for this game, so only the lineups are shown.'}
                </p>
            )}

            <div className="flex flex-col gap-4">
                <EsportsSideTable hasStats={showStats} isLive={isLive} side="blue" team={blueTeam} data={snapshot.blue} />
                <EsportsSideTable hasStats={showStats} isLive={isLive} side="red" team={redTeam} data={snapshot.red} />
            </div>

            {showStats && <EsportsEventLog blueCode={blueCode} redCode={redCode} events={game.events ?? []} />}

            {game.state === 'completed' && showStats && (
                <EsportsGoldChart isBlueLeft={isBlueLeft} blueCode={blueCode} redCode={redCode} gameId={game.id} />
            )}

            {snapshot.patch && (
                <p className="text-right text-2xs text-white/50">
                    Patch {snapshot.patch.split('.').slice(0, 2).join('.')}
                    {isLive && ' · Stats run about a minute behind the broadcast'}
                </p>
            )}
        </div>
    )
}
