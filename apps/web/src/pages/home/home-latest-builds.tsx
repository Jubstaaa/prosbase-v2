import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { ChampionIcon } from '@/components/lol/champion-icon.tsx'
import { timeAgo } from '@/lib/format.ts'
import {
    matchEndedAt,
    sortByMostRecentlyEnded,
} from '@/lib/lol/match-ended-at.ts'

import { HomeSection } from './home-section.tsx'
import { SectionError, SectionSkeleton } from './home-status.tsx'
import { homeQueries, LATEST_BUILDS } from './home.queries.ts'

export function HomeLatestBuilds() {
    const query = useQuery(homeQueries.latestBuilds())
    const { data: builds } = query
    const latestBuilds = useMemo(
        () => sortByMostRecentlyEnded(builds?.data ?? []),
        [builds]
    )

    return (
        <HomeSection
            icon="probuilds"
            title="Latest Pro Builds"
            viewAllTo="/probuilds">
            {query.isLoading && <SectionSkeleton rows={LATEST_BUILDS} />}
            <SectionError query={query} />
            {latestBuilds.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                    {latestBuilds.map(build => (
                        <Link
                            className="flex items-center gap-3 border-b border-white/5 px-4 py-3 transition-colors last:border-b-0 hover:bg-white/[0.03]"
                            key={`${build.matchId}-${build.matchInfoId}`}
                            to={`/player/${build.playerSlug}/probuilds`}>
                            <ChampionIcon
                                championId={build.championId}
                                size="md"
                            />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-bold">
                                    {build.rosterName}
                                </p>
                                <p
                                    className="text-2xs text-white/50"
                                    suppressHydrationWarning>
                                    {timeAgo(
                                        matchEndedAt(
                                            build.gameStartTime,
                                            build.gameDurationMinutes,
                                            build.gameDurationSeconds
                                        )
                                    )}
                                </p>
                            </div>
                            {build.teamPosition && (
                                <RoleIcon
                                    className="h-4 w-4 shrink-0 fill-white/40"
                                    role={build.teamPosition}
                                />
                            )}
                            <span className="shrink-0 text-2xs font-semibold tabular-nums text-white/50">
                                {build.kills ?? 0}/{build.deaths ?? 0}/
                                {build.assists ?? 0}
                            </span>
                            <span
                                className={`shrink-0 text-2xs font-bold ${build.win ? 'text-emerald-400' : 'text-red-400'}`}>
                                {build.win ? 'W' : 'L'}
                            </span>
                        </Link>
                    ))}
                </div>
            )}
        </HomeSection>
    )
}
