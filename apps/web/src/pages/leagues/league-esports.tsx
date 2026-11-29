import type { EsportsEvent } from '@prosbase/shared/esports'
import type { ComponentProps } from 'react'

import { Skeleton } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { EsportsMatchRow } from '@/features/esports/esports-match-row.tsx'
import { esportsQueries } from '@/features/esports/esports.queries.ts'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'
import { cn } from '@/lib/cn.ts'
import { EsportsStandings } from '@/pages/leagues/esports-standings.tsx'

interface LeagueEsportsProps {
    leagueSlug: string
}

const MATCH_LIMIT = 5
const TOURNAMENT_LIMIT = 4

export function LeagueEsports({ leagueSlug }: LeagueEsportsProps) {
    const [tournamentId, setTournamentId] = useState<null | string>(null)
    const [openedAt] = useState(() => Date.now())

    const { data: catalog } = useQuery(esportsQueries.tournaments())
    const { data: schedule } = useEsportsSchedule()

    const entry = useMemo(
        () =>
            catalog?.find(item => item.prosbaseSlugs.includes(leagueSlug)) ??
            null,
        [catalog, leagueSlug]
    )
    const tournaments = useMemo(
        () => entry?.tournaments.slice(0, TOURNAMENT_LIMIT) ?? [],
        [entry]
    )

    const activeTournamentId =
        tournamentId ??
        tournaments.find(
            tournament => new Date(tournament.startDate).getTime() <= openedAt
        )?.id ??
        tournaments[0]?.id ??
        null

    const { data: standings } = useQuery({
        ...esportsQueries.standings(activeTournamentId ?? ''),
        enabled: !!activeTournamentId,
    })

    const matches = useMemo(() => {
        if (!entry || !schedule) return { next: [], recent: [] }
        const inLeague = (events: typeof schedule.live) =>
            events.filter(event => event.league.slug === entry.league.slug)
        return {
            next: [
                ...inLeague(schedule.live),
                ...inLeague(schedule.upcoming),
            ].slice(0, MATCH_LIMIT),
            recent: inLeague(schedule.recent).slice(0, MATCH_LIMIT),
        }
    }, [entry, schedule])

    if (!entry) return null

    return (
        <section className="flex flex-col gap-5">
            <div className="flex items-end justify-between gap-4">
                <h2 className="text-pb-white text-xl sm:text-[32px] font-bold">
                    <span className="text-brand-500">Esports</span>{' '}
                    {entry.league.name}
                </h2>
                <Link
                    className="shrink-0 text-xs font-semibold text-white/50 transition-colors hover:text-brand-500"
                    to="/esports">
                    All esports →
                </Link>
            </div>

            {(matches.next.length > 0 || matches.recent.length > 0) && (
                <MatchBlocks matches={matches} />
            )}

            {tournaments.length > 0 && (
                <StandingsSection
                    activeTournamentId={activeTournamentId}
                    setTournamentId={setTournamentId}
                    standings={standings}
                    tournaments={tournaments}
                />
            )}
        </section>
    )
}

function MatchBlocks({
    matches,
}: {
    matches: { next: EsportsEvent[]; recent: EsportsEvent[] }
}) {
    return (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {[
                { events: matches.next, title: 'Live & upcoming' },
                { events: matches.recent, title: 'Recent results' },
            ].map(
                block =>
                    block.events.length > 0 && (
                        <div className="flex flex-col gap-2" key={block.title}>
                            <h3 className="px-2 text-xs font-black uppercase tracking-[0.15em] text-white/50">
                                {block.title}
                            </h3>
                            <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                                {block.events.map(event => (
                                    <EsportsMatchRow
                                        event={event}
                                        key={event.matchId}
                                        showDate
                                        showLeague={false}
                                    />
                                ))}
                            </div>
                        </div>
                    )
            )}
        </div>
    )
}

function StandingsSection({
    activeTournamentId,
    setTournamentId,
    standings,
    tournaments,
}: {
    activeTournamentId: null | string
    setTournamentId: (id: string) => void
    standings: ComponentProps<typeof EsportsStandings>['standings'] | undefined
    tournaments: { id: string; label: string }[]
}) {
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
                {tournaments.map(tournament => (
                    <button
                        aria-pressed={activeTournamentId === tournament.id}
                        className={cn(
                            'h-9 rounded-full border px-3.5 text-xs font-bold transition-colors',
                            activeTournamentId === tournament.id
                                ? 'border-brand-500/40 bg-brand-500/15 text-white'
                                : 'border-white/8 bg-pb-graylight text-white/50 hover:text-white'
                        )}
                        key={tournament.id}
                        onClick={() => {
                            setTournamentId(tournament.id)
                        }}
                        type="button">
                        {tournament.label}
                    </button>
                ))}
            </div>
            {standings ? (
                <EsportsStandings standings={standings} />
            ) : (
                <Skeleton
                    animationType="pulse"
                    className="h-40 rounded-2xl bg-pb-graymid"
                />
            )}
        </div>
    )
}
