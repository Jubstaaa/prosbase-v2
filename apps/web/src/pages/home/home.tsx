import { Skeleton } from '@heroui/react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { LayoutOutletContext } from '@/components/layout/layout.types.ts'

import { Icon } from '@/components/icons.tsx'
import { ChampionIcon } from '@/components/lol/champion-icon.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { DataFreshness } from '@/components/ui/data-freshness.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { LeaderboardRow } from '@/features/leaderboard/leaderboard-row-cells.tsx'
import { PentakillVideoGrid } from '@/features/pentakills/pentakill-video-grid.tsx'
import { probuildQueries } from '@/features/probuilds/probuilds.queries.ts'
import { api } from '@/lib/api.ts'
import { timeAgo } from '@/lib/format.ts'
import { getPlayerImage } from '@/lib/images.ts'
import { matchEndedAt } from '@/lib/lol/match-ended-at.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'
import { leaderboardQueries } from '@/pages/leaderboard/leaderboard.queries.ts'
import { pentakillQueries } from '@/pages/pentakills/pentakills.queries.ts'
import { streamQueries } from '@/pages/streams/streams.queries.ts'

import { HomeEsports } from './home-esports.tsx'
import { HomeHero } from './home-hero.tsx'
import { HomeSection } from './home-section.tsx'

const TOP_PLAYERS = 5
const LIVE_STREAMS = 6
const LATEST_BUILDS = 5
const PENTAKILLS = 4
const POPULAR_CHAMPIONS = 8

export function HomePage() {
    const { openSearch } = useOutletContext<LayoutOutletContext>()

    const leaderboardQuery = useQuery(leaderboardQueries.top(TOP_PLAYERS))
    const streamsQuery = useQuery(streamQueries.live(LIVE_STREAMS))
    const buildsQuery = useQuery(probuildQueries.latest(LATEST_BUILDS))
    const pentakillsQuery = useQuery(pentakillQueries.latest(PENTAKILLS))
    const popularQuery = useQuery(popularChampionsQuery(POPULAR_CHAMPIONS))
    const { data: leaderboard, isLoading: isLoadingLeaderboard } =
        leaderboardQuery
    const { data: streams, isLoading: isLoadingStreams } = streamsQuery
    const { data: builds, isLoading: isLoadingBuilds } = buildsQuery
    const { data: pentakills, isLoading: isLoadingPentakills } = pentakillsQuery
    const { data: popular, isLoading: isLoadingPopular } = popularQuery

    const { data: championsByKey } = useChampionsByKey()

    const topPlayers = useMemo(() => leaderboard?.data ?? [], [leaderboard])
    const liveStreams = useMemo(() => streams?.data ?? [], [streams])

    const latestBuilds = useMemo(
        () =>
            (builds?.data ?? [])
                .slice()
                .sort(
                    (a, b) =>
                        matchEndedAt(
                            b.gameStartTime,
                            b.gameDurationMinutes,
                            b.gameDurationSeconds
                        ).getTime() -
                        matchEndedAt(
                            a.gameStartTime,
                            a.gameDurationMinutes,
                            a.gameDurationSeconds
                        ).getTime()
                ),
        [builds]
    )
    const pentakillRows = useMemo(() => pentakills?.data ?? [], [pentakills])

    const popularChampions = useMemo(
        () =>
            (popular?.data ?? []).map(entry => ({
                ...entry,
                champion: championsByKey?.get(entry.championId),
            })),
        [popular, championsByKey]
    )

    return (
        <div className="flex flex-col gap-14">
            <HomeHero onOpenSearch={openSearch} />

            <HomeEsports />

            <HomeSection icon="streams" title="Live Now" viewAllTo="/streams">
                {isLoadingStreams && <SectionSkeleton rows={2} />}
                <SectionError query={streamsQuery} />
                {!isLoadingStreams &&
                    !streamsQuery.isLoadingError &&
                    liveStreams.length === 0 && (
                        <p className="text-xs text-white/50">
                            No pro players are streaming right now.
                        </p>
                    )}
                {liveStreams.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {liveStreams.map(stream => (
                            <Link
                                className="flex items-center gap-3 rounded-xl border border-white/5 bg-pb-graymid px-3 py-2.5 transition-colors hover:border-brand-500/30"
                                key={stream.username}
                                to={`/player/${stream.player.slug}`}>
                                <img
                                    alt=""
                                    className="h-9 w-9 shrink-0 rounded-full bg-[#151515] object-cover object-top"
                                    referrerPolicy="no-referrer"
                                    src={getPlayerImage(stream.player.photo)}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[13px] font-bold">
                                        {stream.player.rosterName}
                                    </p>
                                    <p className="truncate text-2xs text-white/50">
                                        {stream.username}
                                    </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                                    {stream.viewerCount > 0 && (
                                        <span className="text-2xs tabular-nums text-white/50">
                                            {stream.viewerCount}
                                        </span>
                                    )}
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </HomeSection>

            <HomeSection
                icon="leaderboard"
                title="Top Ranked Pros"
                viewAllTo="/leaderboards">
                {isLoadingLeaderboard && <SectionSkeleton rows={TOP_PLAYERS} />}
                <SectionError query={leaderboardQuery} />
                {topPlayers.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                        {topPlayers.map((row, index) => (
                            <LeaderboardRow
                                index={index}
                                key={row.player.id}
                                row={row}
                                showLeague
                            />
                        ))}
                    </div>
                )}
            </HomeSection>

            <HomeSection
                icon="probuilds"
                title="Latest Pro Builds"
                viewAllTo="/probuilds">
                {isLoadingBuilds && <SectionSkeleton rows={LATEST_BUILDS} />}
                <SectionError query={buildsQuery} />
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
                                    <p className="text-2xs text-white/50">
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

            <HomeSection
                icon="champions"
                title="Most Played Champions"
                viewAllTo="/champions">
                {isLoadingPopular && <SectionSkeleton rows={2} />}
                <SectionError query={popularQuery} />
                {popularChampions.length > 0 && (
                    <>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                            {popularChampions.map(entry => (
                                <Link
                                    className="flex items-center gap-3 rounded-xl border border-white/5 bg-pb-graymid px-3 py-2.5 transition-colors hover:border-brand-500/30"
                                    key={entry.championId}
                                    to={
                                        entry.champion
                                            ? `/champions/${entry.champion.id}`
                                            : '/champions'
                                    }>
                                    <ChampionIcon
                                        championId={entry.championId}
                                        size="md"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[13px] font-bold">
                                            {entry.champion?.name ??
                                                `#${entry.championId}`}
                                        </p>
                                        <p className="text-2xs text-white/50">
                                            {entry.picks.toLocaleString(
                                                'en-US'
                                            )}{' '}
                                            games · {entry.share}%
                                        </p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                        <DataFreshness
                            freshness={popular?.meta.freshness ?? null}
                        />
                    </>
                )}
            </HomeSection>

            <HomeSection
                icon="baron"
                title="Recent Pentakills"
                viewAllTo="/pentakills">
                <SectionError query={pentakillsQuery} />
                {!pentakillsQuery.isLoadingError && (
                    <PentakillVideoGrid
                        emptyMessage="No pentakill videos yet."
                        isLoading={isLoadingPentakills}
                        rows={pentakillRows}
                        showPlayer
                    />
                )}
            </HomeSection>

            <section className="flex flex-col items-start gap-3 rounded-2xl border border-white/5 bg-pb-graymid px-6 py-8">
                <h2 className="text-sm font-black uppercase tracking-[0.15em] text-white">
                    Explore Prosbase
                </h2>
                <p className="max-w-2xl text-xs leading-relaxed text-white/50">
                    Browse every tracked professional player, their teams and
                    the leagues they compete in, or see how pros build each
                    champion.
                </p>
                <div className="flex flex-wrap gap-2">
                    {[
                        { icon: 'pros', label: 'Pro Players', to: '/pros' },
                        { icon: 'teams', label: 'Teams', to: '/teams' },
                        { icon: 'leagues', label: 'Leagues', to: '/leagues' },
                        {
                            icon: 'champions',
                            label: 'Champions',
                            to: '/champions',
                        },
                    ].map(link => (
                        <Link
                            className="flex items-center gap-2 rounded-xl border border-white/10 bg-pb-graydark px-3.5 py-2 text-xs font-semibold text-white/70 transition-colors hover:border-brand-500/40 hover:text-white"
                            key={link.to}
                            to={link.to}>
                            <Icon className="h-4 w-4" type={link.icon} />
                            {link.label}
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    )
}

function popularChampionsQuery(limit: number) {
    return queryOptions({
        queryFn: () => api.popularChampions(limit),
        queryKey: ['champion-stats', 'popular', limit],
    })
}

function SectionError({
    query,
}: {
    query: { isLoadingError: boolean; refetch: () => Promise<unknown> }
}) {
    if (!query.isLoadingError) return null
    return (
        <ErrorMessage
            className="py-6"
            message="Failed to load this section."
            onRetry={() => void query.refetch()}
        />
    )
}

function SectionSkeleton({ rows }: { rows: number }) {
    return (
        <div className="flex flex-col gap-2">
            {Array.from({ length: rows }).map((_, index) => (
                <Skeleton
                    animationType="pulse"
                    className="h-14 rounded-xl bg-white/5"
                    key={index}
                />
            ))}
        </div>
    )
}
