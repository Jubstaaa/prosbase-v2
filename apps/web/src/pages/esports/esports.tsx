import { useCallback, useMemo, useState } from 'react'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EsportsMatchRow } from '@/features/esports/esports-match-row.tsx'
import { EsportsPreferences } from '@/pages/esports/esports-preferences.tsx'
import { Loading } from '@/components/loading.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'
import { involvesTeam } from '@/features/esports/esports.ts'
import { cn } from '@/lib/cn.ts'

import { EsportsLeagueFilter } from './esports-league-filter.tsx'
import { EsportsLiveCard } from './esports-live-card.tsx'
import { ALL_LEAGUES, FOLLOWING, groupByDay } from './esports.utils.ts'
import type { EsportsEvent } from '@prosbase/shared'
import type { EsportsTab } from './esports.types.ts'

const ESPORTS_TABS: { id: EsportsTab; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'results', label: 'Results' },
]

const EMPTY_MESSAGES: Record<EsportsTab, string> = {
    live: 'No matches are live right now',
    upcoming: 'No upcoming matches scheduled',
    results: 'No recent results',
}

export function EsportsPage() {
    const { followedTeams } = useEsportsPrefs()

    const [league, setLeague] = useState(ALL_LEAGUES)
    const [tab, setTab] = useState<EsportsTab | null>(null)

    const { data: schedule, isLoading, refetch } = useEsportsSchedule()

    const activeTab: EsportsTab = tab ?? (schedule?.live.length ? 'live' : 'upcoming')

    const filtered = useMemo(() => {
        const inLeague = <T extends { league: { slug: string }; teams: EsportsEvent['teams'] }>(events: T[]) => {
            if (league === ALL_LEAGUES) return events
            if (league === FOLLOWING) return events.filter((event) => involvesTeam(event.teams, followedTeams))
            return events.filter((event) => event.league.slug === league)
        }
        return {
            live: inLeague(schedule?.live ?? []),
            upcoming: inLeague(schedule?.upcoming ?? []),
            results: inLeague(schedule?.recent ?? []),
        }
    }, [schedule, league, followedTeams])

    const dayGroups = useMemo(() => groupByDay(filtered[activeTab]), [filtered, activeTab])
    const freshness = useMemo(() => (schedule ? { updatedAt: schedule.updatedAt } : null), [schedule])

    const handleTabChange = useCallback((next: EsportsTab) => setTab(next), [])

    if (isLoading) return <Loading />
    // A failed poll keeps the schedule already shown; only a first load with nothing to show is an error.
    if (!schedule)
        return <ErrorMessage message="Esports data is not available right now. Please try again shortly." onRetry={() => void refetch()} />

    return (
        <PageContent
            title="Esports"
            subtitle="Live scores, schedule and results from the major League of Legends leagues"
            freshness={freshness}
            filters={
                <EsportsLeagueFilter
                    selected={league}
                    followingCount={followedTeams.length}
                    leagues={schedule.leagues}
                    onChange={setLeague}
                />
            }
        >
            {filtered.live.length > 0 && (
                <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                    {filtered.live.map((event) => (
                        <EsportsLiveCard key={event.matchId} event={event} />
                    ))}
                </div>
            )}

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex w-full rounded-xl bg-pb-graymid p-1 lg:w-fit">
                    {ESPORTS_TABS.map((option) => (
                        <button
                            key={option.id}
                            type="button"
                            aria-pressed={activeTab === option.id}
                            className={cn(
                                'flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors lg:flex-none',
                                activeTab === option.id ? 'bg-pb-graylight text-white' : 'text-white/50 hover:text-white',
                            )}
                            onClick={() => handleTabChange(option.id)}
                        >
                            {option.label}
                            <span className="text-xs tabular-nums text-white/50">{filtered[option.id].length}</span>
                        </button>
                    ))}
                </div>
                <EsportsPreferences />
            </div>

            {dayGroups.length === 0 ? (
                <EmptyState message={EMPTY_MESSAGES[activeTab]} icon="leagues" />
            ) : (
                dayGroups.map((group) => (
                    <section key={group.key} className="flex flex-col gap-2">
                        <h2 className="px-2 text-xs font-black uppercase tracking-[0.15em] text-white/50">{group.label}</h2>
                        <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                            {group.events.map((event) => (
                                <EsportsMatchRow key={event.matchId} event={event} />
                            ))}
                        </div>
                    </section>
                ))
            )}
        </PageContent>
    )
}
