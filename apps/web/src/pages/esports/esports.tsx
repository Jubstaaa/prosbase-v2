import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Loading } from '@/components/loading.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { api } from '@/lib/api.ts'
import { cn } from '@/lib/utils.ts'

import { EsportsLeagueFilter } from './esports-league-filter.tsx'
import { EsportsLiveCard } from './esports-live-card.tsx'
import { EsportsMatchRow } from './esports-match-row.tsx'
import { ALL_LEAGUES, ESPORTS_TABS, SCHEDULE_REFETCH_MS } from './esports.constants.ts'
import { groupByDay } from './esports.utils.ts'
import type { EsportsTab } from './esports.types.ts'

const EMPTY_MESSAGES: Record<EsportsTab, string> = {
    live: 'No matches are live right now',
    upcoming: 'No upcoming matches scheduled',
    results: 'No recent results',
}

export function EsportsPage() {
    const [league, setLeague] = useState(ALL_LEAGUES)
    const [tab, setTab] = useState<EsportsTab | null>(null)

    const { data: schedule, isLoading, isError } = useQuery({
        queryKey: ['esports-schedule'],
        queryFn: api.esportsSchedule,
        refetchInterval: SCHEDULE_REFETCH_MS,
    })

    const activeTab: EsportsTab = tab ?? (schedule?.live.length ? 'live' : 'upcoming')

    const filtered = useMemo(() => {
        const inLeague = <T extends { league: { slug: string } }>(events: T[]) =>
            league === ALL_LEAGUES ? events : events.filter((event) => event.league.slug === league)
        return {
            live: inLeague(schedule?.live ?? []),
            upcoming: inLeague(schedule?.upcoming ?? []),
            results: inLeague(schedule?.recent ?? []),
        }
    }, [schedule, league])

    const dayGroups = useMemo(() => groupByDay(filtered[activeTab]), [filtered, activeTab])
    const freshness = useMemo(() => (schedule ? { updatedAt: schedule.updatedAt } : null), [schedule])

    const handleTabChange = useCallback((next: EsportsTab) => setTab(next), [])

    if (isLoading) return <Loading />
    if (isError || !schedule) return <ErrorMessage message="Esports data is not available right now. Please try again shortly." />

    return (
        <PageContent
            title="Esports"
            subtitle="Live scores, schedule and results from the major League of Legends leagues"
            freshness={freshness}
            filters={<EsportsLeagueFilter selected={league} leagues={schedule.leagues} onChange={setLeague} />}
        >
            {filtered.live.length > 0 && (
                <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                    {filtered.live.map((event) => <EsportsLiveCard key={event.matchId} event={event} />)}
                </div>
            )}

            <div className="flex w-full rounded-xl bg-pb-graymid p-1 lg:w-fit">
                {ESPORTS_TABS.map((option) => (
                    <button
                        key={option.id}
                        type="button"
                        aria-pressed={activeTab === option.id}
                        className={cn(
                            'flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors lg:flex-none',
                            activeTab === option.id ? 'bg-pb-graylight text-white' : 'text-white/40 hover:text-white',
                        )}
                        onClick={() => handleTabChange(option.id)}
                    >
                        {option.label}
                        <span className="text-xs tabular-nums text-white/30">{filtered[option.id].length}</span>
                    </button>
                ))}
            </div>

            {dayGroups.length === 0 ? (
                <EmptyState message={EMPTY_MESSAGES[activeTab]} icon="leagues" />
            ) : (
                dayGroups.map((group) => (
                    <section key={group.key} className="flex flex-col gap-2">
                        <h2 className="px-2 text-xs font-black uppercase tracking-[0.15em] text-white/40">{group.label}</h2>
                        <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                            {group.events.map((event) => <EsportsMatchRow key={event.matchId} event={event} />)}
                        </div>
                    </section>
                ))
            )}
        </PageContent>
    )
}
