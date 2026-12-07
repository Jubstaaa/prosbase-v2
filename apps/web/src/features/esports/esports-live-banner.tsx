import { useMemo } from 'react'
import { Link } from 'react-router'

import { LivePulse } from '@/components/shared/live-pulse.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'

interface EsportsLiveBannerProps {
    teamSlug: null | string | undefined
}

export function EsportsLiveBanner({ teamSlug }: EsportsLiveBannerProps) {
    const { hideScores } = useEsportsPrefs()
    const { data: schedule } = useEsportsSchedule()

    const event = useMemo(
        () =>
            teamSlug
                ? schedule?.live.find(item =>
                      item.teams.some(team => team.prosbaseSlug === teamSlug)
                  )
                : undefined,
        [schedule, teamSlug]
    )

    if (!event) return null
    const [home, away] = event.teams

    return (
        <Link
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-red-500/20 bg-red-500/5 px-5 py-3.5 transition-colors hover:border-red-500/40"
            to={`/esports/match/${event.matchId}`}>
            <span className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.15em] text-red-400">
                <LivePulse className="h-3 w-3" />
                On stage now
            </span>
            <span className="text-sm font-bold">
                {home?.code}{' '}
                <span className="tabular-nums text-white/60">
                    {hideScores
                        ? 'vs'
                        : `${home?.gameWins ?? 0}–${away?.gameWins ?? 0}`}
                </span>{' '}
                {away?.code}
            </span>
            <span className="text-xs text-white/50">
                {event.league.name}
                {event.blockName ? ` · ${event.blockName}` : ''}
            </span>
            <span className="ml-auto text-xs font-semibold text-white/50">
                Watch live →
            </span>
        </Link>
    )
}
