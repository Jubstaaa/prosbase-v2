import type { EsportsEvent, EsportsEventTeam } from '@prosbase/shared/esports'

import { Link } from 'react-router'

import { LivePulse } from '@/components/shared/live-pulse.tsx'
import { isPlaceholderTeam } from '@/features/esports/esports.ts'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'

interface EsportsLiveCardProps {
    event: EsportsEvent
}

interface EsportsLiveCardTeamProps {
    team: EsportsEventTeam | undefined
}

export function EsportsLiveCard({ event }: EsportsLiveCardProps) {
    const { hideScores } = useEsportsPrefs()

    const [home, away] = event.teams

    return (
        <Link
            className="group relative flex min-w-[17rem] flex-col gap-4 overflow-hidden rounded-2xl border border-red-500/15 bg-pb-graymid p-5 transition-colors hover:border-red-500/30"
            to={`/esports/match/${event.matchId}`}>
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(239,68,68,0.10),transparent_60%)]" />
            <div className="relative flex items-center justify-between gap-3 text-2xs font-bold uppercase tracking-wider">
                <span className="flex items-center gap-1.5 text-red-400">
                    <LivePulse className="h-3 w-3" />
                    Live
                </span>
                <span className="truncate text-white/50">
                    {event.league.name}
                    {event.blockName ? ` · ${event.blockName}` : ''}
                </span>
            </div>

            <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                <LiveCardTeam team={home} />
                <div className="flex flex-col items-center gap-1">
                    {hideScores ? (
                        <span className="text-lg font-black text-white/70">
                            VS
                        </span>
                    ) : (
                        <span className="text-2xl font-black tabular-nums">
                            {home?.gameWins ?? 0}
                            <span className="px-1.5 text-white/50">:</span>
                            {away?.gameWins ?? 0}
                        </span>
                    )}
                    <span className="text-2xs font-semibold text-white/50">
                        Bo{event.bestOf}
                    </span>
                </div>
                <LiveCardTeam team={away} />
            </div>
        </Link>
    )
}

function LiveCardTeam({ team }: EsportsLiveCardTeamProps) {
    if (!team) return <div />

    return (
        <div className="flex min-w-0 flex-col items-center gap-2">
            {team.image && !isPlaceholderTeam(team) ? (
                <img
                    alt=""
                    className="h-12 w-12 object-contain"
                    referrerPolicy="no-referrer"
                    src={team.image}
                />
            ) : (
                <span className="h-12 w-12 rounded-xl bg-pb-graylight" />
            )}
            <span className="truncate text-sm font-bold">
                {isPlaceholderTeam(team) ? 'TBD' : team.code}
            </span>
        </div>
    )
}
