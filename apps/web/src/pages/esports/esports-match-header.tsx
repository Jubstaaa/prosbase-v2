import { Link } from 'react-router-dom'
import { EsportsFollowButton } from '@/features/esports/esports-follow-button.tsx'
import { LivePulse } from '@/components/live-pulse.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { countdown, isPlaceholderTeam, kickoffDateTime, teamKey } from '@/features/esports/esports.ts'
import { cn } from '@/lib/utils.ts'

import type { EsportsEventTeam, EsportsMatch } from '@prosbase/shared'

interface EsportsHeaderTeamProps {
    isLoser: boolean
    align: 'left' | 'right'
    team: EsportsEventTeam | undefined
}

interface EsportsMatchHeaderProps {
    match: EsportsMatch
}

function HeaderTeam({ isLoser, align, team }: EsportsHeaderTeamProps) {
    if (!team) return <div />
    const placeholder = isPlaceholderTeam(team)
    const content = (
        <>
            {team.image && !placeholder ? (
                <img referrerPolicy="no-referrer" src={team.image} alt="" className="h-14 w-14 object-contain lg:h-20 lg:w-20" />
            ) : (
                <span className="h-14 w-14 rounded-2xl bg-pb-graylight lg:h-20 lg:w-20" />
            )}
            <span className="flex min-w-0 flex-col">
                <span className="truncate text-xl font-black tracking-tight lg:text-3xl">{placeholder ? 'TBD' : team.code}</span>
                {!placeholder && <span className="truncate text-xs font-semibold text-white/50">{team.name}</span>}
            </span>
        </>
    )
    const className = cn(
        'flex min-w-0 items-center gap-3 lg:gap-4',
        align === 'right' && 'flex-row-reverse text-right',
        isLoser && 'opacity-40',
    )

    return (
        <div className={cn('flex min-w-0 items-center gap-2', align === 'right' && 'flex-row-reverse')}>
            {team.prosbaseSlug ? (
                <Link to={`/teams/${team.prosbaseSlug}`} className={cn(className, 'transition-opacity hover:opacity-80')}>
                    {content}
                </Link>
            ) : (
                <div className={className}>{content}</div>
            )}
            {!placeholder && <EsportsFollowButton teamKey={teamKey(team)} teamName={team.name} className="hidden sm:flex" />}
        </div>
    )
}

export function EsportsMatchHeader({ match }: EsportsMatchHeaderProps) {
    const { hideScores } = useEsportsPrefs()

    const [home, away] = match.teams
    const isDone = match.state === 'completed'
    const showOutcome = isDone && !hideScores

    return (
        <div className="relative overflow-hidden rounded-[32px] border border-white/5 bg-pb-graymid p-5 lg:p-8">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-2xs font-bold uppercase tracking-[0.2em] text-white/50">
                {match.league.image && (
                    <img referrerPolicy="no-referrer" src={match.league.image} alt="" className="h-4 w-4 object-contain" />
                )}
                <span className="text-white/70">{match.league.name}</span>
                {match.blockName && <span>{match.blockName}</span>}
                <span>Bo{match.bestOf}</span>
            </div>

            <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 lg:gap-8">
                <HeaderTeam isLoser={showOutcome && home?.outcome === 'loss'} align="left" team={home} />
                <div className="flex flex-col items-center gap-2">
                    {match.state === 'unstarted' || hideScores ? (
                        <span className="text-lg font-black text-white/70 lg:text-2xl">VS</span>
                    ) : (
                        <span className="text-3xl font-black tabular-nums lg:text-5xl">
                            {home?.gameWins ?? 0}
                            <span className="px-2 text-white/50">:</span>
                            {away?.gameWins ?? 0}
                        </span>
                    )}
                    {match.state === 'inProgress' ? (
                        <span className="flex items-center gap-1.5 text-2xs font-black uppercase tracking-wider text-red-400">
                            <LivePulse className="h-3 w-3" />
                            Live
                        </span>
                    ) : (
                        <span className="text-center text-2xs font-semibold text-white/50">
                            {isDone ? 'Final' : match.startTime ? countdown(match.startTime) : 'Scheduled'}
                        </span>
                    )}
                </div>
                <HeaderTeam isLoser={showOutcome && away?.outcome === 'loss'} align="right" team={away} />
            </div>

            {match.startTime && <p className="mt-5 text-center text-xs text-white/50">{kickoffDateTime(match.startTime)}</p>}
        </div>
    )
}
