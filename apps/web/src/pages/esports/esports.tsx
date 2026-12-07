import type { EsportsEvent } from '@prosbase/shared/esports'

import { useCallback, useMemo, useState } from 'react'

import type { EsportsTab } from '@/features/esports/esports.types.ts'

import { EmptyState } from '@/components/shared/empty-state.tsx'
import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { Loading } from '@/components/shared/loading.tsx'
import { PageContent } from '@/components/shared/page-content.tsx'
import { EsportsLiveCard } from '@/features/esports/esports-live-card.tsx'
import { EsportsMatchRow } from '@/features/esports/esports-match-row.tsx'
import { involvesTeam } from '@/features/esports/esports.ts'
import {
    ALL_LEAGUES,
    FOLLOWING,
    groupByDay,
} from '@/features/esports/esports.utils.ts'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { useEsportsSchedule } from '@/features/esports/use-esports-schedule.ts'
import { cn } from '@/lib/cn.ts'
import { EsportsPreferences } from '@/pages/esports/esports-preferences.tsx'

import { EsportsLeagueFilter } from './esports-league-filter.tsx'

const ESPORTS_TABS: { id: EsportsTab; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'results', label: 'Results' },
]

const EMPTY_MESSAGES: Record<EsportsTab, string> = {
    live: 'No matches are live right now',
    results: 'No recent results',
    upcoming: 'No upcoming matches scheduled',
}

export function EsportsPage() {
    const { followedTeams } = useEsportsPrefs()

    const [league, setLeague] = useState(ALL_LEAGUES)
    const [tab, setTab] = useState<EsportsTab | null>(null)

    const { data: schedule, isLoading, refetch } = useEsportsSchedule()

    const activeTab: EsportsTab =
        tab ?? (schedule?.live.length ? 'live' : 'upcoming')

    const filtered = useFilteredEvents(schedule, league, followedTeams)

    const dayGroups = useMemo(
        () => groupByDay(filtered[activeTab]),
        [filtered, activeTab]
    )
    const freshness = useMemo(
        () => (schedule ? { updatedAt: schedule.updatedAt } : null),
        [schedule]
    )

    const handleTabChange = useCallback((next: EsportsTab) => {
        setTab(next)
    }, [])

    if (isLoading) return <Loading />

    if (!schedule)
        return (
            <ErrorMessage
                message="Esports data is not available right now. Please try again shortly."
                onRetry={() => void refetch()}
            />
        )

    return (
        <PageContent
            filters={
                <EsportsLeagueFilter
                    followingCount={followedTeams.length}
                    leagues={schedule.leagues}
                    onChange={setLeague}
                    selected={league}
                />
            }
            freshness={freshness}
            subtitle="Live scores, schedule and results from the major League of Legends leagues"
            title="Esports">
            {filtered.live.length > 0 && (
                <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                    {filtered.live.map(event => (
                        <EsportsLiveCard event={event} key={event.matchId} />
                    ))}
                </div>
            )}

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <TabSwitch
                    activeTab={activeTab}
                    counts={{
                        live: filtered.live.length,
                        results: filtered.results.length,
                        upcoming: filtered.upcoming.length,
                    }}
                    onChange={handleTabChange}
                />
                <EsportsPreferences />
            </div>

            {dayGroups.length === 0 ? (
                <EmptyState
                    icon="leagues"
                    message={EMPTY_MESSAGES[activeTab]}
                />
            ) : (
                dayGroups.map(group => (
                    <section className="flex flex-col gap-2" key={group.key}>
                        <h2 className="px-2 text-xs font-black uppercase tracking-[0.15em] text-white/50">
                            {group.label}
                        </h2>
                        <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                            {group.events.map(event => (
                                <EsportsMatchRow
                                    event={event}
                                    key={event.matchId}
                                />
                            ))}
                        </div>
                    </section>
                ))
            )}
        </PageContent>
    )
}

function TabSwitch({
    activeTab,
    counts,
    onChange,
}: {
    activeTab: EsportsTab
    counts: Record<EsportsTab, number>
    onChange: (tab: EsportsTab) => void
}) {
    return (
        <div className="flex w-full rounded-xl bg-pb-graymid p-1 lg:w-fit">
            {ESPORTS_TABS.map(option => (
                <button
                    aria-pressed={activeTab === option.id}
                    className={cn(
                        'flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors lg:flex-none',
                        activeTab === option.id
                            ? 'bg-pb-graylight text-white'
                            : 'text-white/50 hover:text-white'
                    )}
                    key={option.id}
                    onClick={() => {
                        onChange(option.id)
                    }}
                    type="button">
                    {option.label}
                    <span className="text-xs tabular-nums text-white/50">
                        {counts[option.id]}
                    </span>
                </button>
            ))}
        </div>
    )
}

function useFilteredEvents(
    schedule: ReturnType<typeof useEsportsSchedule>['data'],
    league: string,
    followedTeams: string[]
) {
    return useMemo(() => {
        const inLeague = <
            T extends {
                league: { slug: string }
                teams: EsportsEvent['teams']
            },
        >(
            events: T[]
        ) => {
            if (league === ALL_LEAGUES) return events
            if (league === FOLLOWING)
                return events.filter(event =>
                    involvesTeam(event.teams, followedTeams)
                )
            return events.filter(event => event.league.slug === league)
        }
        return {
            live: inLeague(schedule?.live ?? []),
            results: inLeague(schedule?.recent ?? []),
            upcoming: inLeague(schedule?.upcoming ?? []),
        }
    }, [schedule, league, followedTeams])
}
