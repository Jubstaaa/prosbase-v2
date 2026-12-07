import type { EsportsEventTeam, EsportsMatch } from '@prosbase/shared/esports'

import { Link } from 'react-router'

import { LivePulse } from '@/components/shared/live-pulse.tsx'
import { EsportsFollowButton } from '@/features/esports/esports-follow-button.tsx'
import {
    countdown,
    isPlaceholderTeam,
    kickoffDateTime,
    teamKey,
} from '@/features/esports/esports.ts'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { cn } from '@/lib/cn.ts'

interface EsportsHeaderTeamProps {
    align: 'left' | 'right'
    isLoser: boolean
    team: EsportsEventTeam | undefined
}

interface EsportsMatchHeaderProps {
    match: EsportsMatch
}

export function EsportsMatchHeader({ match }: EsportsMatchHeaderProps) {
    const { hideScores } = useEsportsPrefs()

    const [home, away] = match.teams
    const isDone = match.state === 'completed'
    const showOutcome = isDone && !hideScores

    return (
        <div className="relative overflow-hidden rounded-[32px] border border-white/5 bg-pb-graymid p-5 lg:p-8">
            <MatchLeagueLine match={match} />

            <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 lg:gap-8">
                <HeaderTeam
                    align="left"
                    isLoser={showOutcome && home?.outcome === 'loss'}
                    team={home}
                />
                <MatchScore
                    away={away}
                    hideScores={hideScores}
                    home={home}
                    match={match}
                />
                <HeaderTeam
                    align="right"
                    isLoser={showOutcome && away?.outcome === 'loss'}
                    team={away}
                />
            </div>

            {match.startTime && (
                <p className="mt-5 text-center text-xs text-white/50">
                    {kickoffDateTime(match.startTime)}
                </p>
            )}
        </div>
    )
}

function HeaderTeam({ align, isLoser, team }: EsportsHeaderTeamProps) {
    if (!team) return <div />
    const placeholder = isPlaceholderTeam(team)
    const content = (
        <>
            {team.image && !placeholder ? (
                <img
                    alt=""
                    className="h-14 w-14 object-contain lg:h-20 lg:w-20"
                    referrerPolicy="no-referrer"
                    src={team.image}
                />
            ) : (
                <span className="h-14 w-14 rounded-2xl bg-pb-graylight lg:h-20 lg:w-20" />
            )}
            <span className="flex min-w-0 flex-col">
                <span className="truncate text-xl font-black tracking-tight lg:text-3xl">
                    {placeholder ? 'TBD' : team.code}
                </span>
                {!placeholder && (
                    <span className="truncate text-xs font-semibold text-white/50">
                        {team.name}
                    </span>
                )}
            </span>
        </>
    )
    const className = cn(
        'flex min-w-0 items-center gap-3 lg:gap-4',
        align === 'right' && 'flex-row-reverse text-right',
        isLoser && 'opacity-40'
    )

    return (
        <div
            className={cn(
                'flex min-w-0 items-center gap-2',
                align === 'right' && 'flex-row-reverse'
            )}>
            {team.prosbaseSlug ? (
                <Link
                    className={cn(
                        className,
                        'transition-opacity hover:opacity-80'
                    )}
                    to={`/teams/${team.prosbaseSlug}`}>
                    {content}
                </Link>
            ) : (
                <div className={className}>{content}</div>
            )}
            {!placeholder && (
                <EsportsFollowButton
                    className="hidden sm:flex"
                    teamKey={teamKey(team)}
                    teamName={team.name}
                />
            )}
        </div>
    )
}

function MatchLeagueLine({ match }: { match: EsportsMatch }) {
    return (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-2xs font-bold uppercase tracking-[0.2em] text-white/50">
            {match.league.image && (
                <img
                    alt=""
                    className="h-4 w-4 object-contain"
                    referrerPolicy="no-referrer"
                    src={match.league.image}
                />
            )}
            <span className="text-white/70">{match.league.name}</span>
            {match.blockName && <span>{match.blockName}</span>}
            <span>Bo{match.bestOf}</span>
        </div>
    )
}

function MatchScore({
    away,
    hideScores,
    home,
    match,
}: {
    away: EsportsEventTeam | undefined
    hideScores: boolean
    home: EsportsEventTeam | undefined
    match: EsportsMatch
}) {
    const isDone = match.state === 'completed'

    return (
        <div className="flex flex-col items-center gap-2">
            {match.state === 'unstarted' || hideScores ? (
                <span className="text-lg font-black text-white/70 lg:text-2xl">
                    VS
                </span>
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
                    {isDone
                        ? 'Final'
                        : match.startTime
                          ? countdown(match.startTime)
                          : 'Scheduled'}
                </span>
            )}
        </div>
    )
}
