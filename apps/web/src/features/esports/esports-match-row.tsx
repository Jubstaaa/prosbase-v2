import type { EsportsEvent } from '@prosbase/shared/esports'

import { Link } from 'react-router'

import { LivePulse } from '@/components/shared/live-pulse.tsx'
import { kickoffDay, kickoffTime } from '@/features/esports/esports.ts'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { cn } from '@/lib/cn.ts'

import { EsportsTeamLabel } from './esports-team-label.tsx'

interface EsportsMatchRowProps {
    event: EsportsEvent
    showDate?: boolean
    showLeague?: boolean
}

export function EsportsMatchRow({
    event,
    showDate = false,
    showLeague = true,
}: EsportsMatchRowProps) {
    const { hideScores } = useEsportsPrefs()

    const isLive = event.state === 'inProgress'
    const isDone = event.state === 'completed'

    return (
        <Link
            className={cn(
                'grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03] lg:px-6',
                showLeague && 'sm:grid-cols-[6rem_minmax(0,1fr)_10rem]'
            )}
            to={`/esports/match/${event.matchId}`}>
            <div className="flex flex-col gap-0.5 text-xs font-semibold">
                {isLive ? (
                    <span className="flex items-center gap-1.5 font-black uppercase tracking-wider text-red-400">
                        <LivePulse className="h-3 w-3" />
                        Live
                    </span>
                ) : (
                    <span
                        className={cn(
                            isDone ? 'text-white/50' : 'text-white/70'
                        )}>
                        {isDone ? 'Final' : kickoffTime(event.startTime)}
                    </span>
                )}
                <span className="text-white/50">
                    {showDate && !isLive
                        ? `${kickoffDay(event.startTime)} · `
                        : ''}
                    Bo{event.bestOf}
                </span>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
                {event.teams.map((team, index) => {
                    const isLoser =
                        isDone && !hideScores && team.outcome === 'loss'
                    return (
                        <div
                            className="flex items-center justify-between gap-3"
                            key={`${team.code}-${index}`}>
                            <EsportsTeamLabel
                                dimmed={isLoser}
                                showName
                                team={team}
                            />
                            <span className="flex shrink-0 items-center gap-3 tabular-nums">
                                {team.record && !hideScores && (
                                    <span className="hidden text-2xs font-semibold text-white/50 sm:inline">
                                        {team.record.wins}–{team.record.losses}
                                    </span>
                                )}
                                {event.state !== 'unstarted' && (
                                    <span
                                        className={cn(
                                            'w-3 text-right text-sm font-black',
                                            isLoser
                                                ? 'text-white/50'
                                                : 'text-white'
                                        )}>
                                        {hideScores ? '•' : team.gameWins}
                                    </span>
                                )}
                            </span>
                        </div>
                    )
                })}
            </div>

            {showLeague && (
                <div className="hidden min-w-0 flex-col items-end gap-0.5 text-right sm:flex">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-white/70">
                        {event.league.image && (
                            <img
                                alt=""
                                className="h-4 w-4 object-contain"
                                referrerPolicy="no-referrer"
                                src={event.league.image}
                            />
                        )}
                        {event.league.name}
                    </span>
                    {event.blockName && (
                        <span className="truncate text-2xs text-white/50">
                            {event.blockName}
                        </span>
                    )}
                </div>
            )}
        </Link>
    )
}
