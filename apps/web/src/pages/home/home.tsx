import { useMemo } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { DataFreshness } from '@/components/data-freshness.tsx'
import { Icon } from '@/components/icons.tsx'
import { LeaderboardRow } from '@/components/leaderboard-row-cells.tsx'
import { PentakillVideoGrid } from '@/components/pentakill-video-grid.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { api } from '@/lib/api.ts'
import { fetchChampions } from '@/lib/ddragon.ts'
import { getPlayerImage, kdaString, matchEndedAt, timeAgo } from '@/lib/utils.ts'
import type { LayoutOutletContext } from '@/components/layout.types.ts'
import { HomeEsports } from './home-esports.tsx'
import { HomeHero } from './home-hero.tsx'
import { HomeSection } from './home-section.tsx'

const TOP_PLAYERS = 5
const LIVE_STREAMS = 6
const LATEST_BUILDS = 5
const PENTAKILLS = 4
const POPULAR_CHAMPIONS = 8

function SectionSkeleton({ rows }: { rows: number }) {
    return (
        <div className="flex flex-col gap-2">
            {Array.from({ length: rows }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-white/5" />
            ))}
        </div>
    )
}

export function HomePage() {
    const { openSearch } = useOutletContext<LayoutOutletContext>()

    const { data: leaderboard, isLoading: isLoadingLeaderboard } = useQuery({
        queryKey: ['home-leaderboard'],
        queryFn: () => api.leaderboard({ page: '1', limit: String(TOP_PLAYERS) }),
    })

    const { data: streams, isLoading: isLoadingStreams } = useQuery({
        queryKey: ['home-streams'],
        queryFn: () => api.streams({ page: '1', limit: String(LIVE_STREAMS) }),
    })

    const { data: builds, isLoading: isLoadingBuilds } = useQuery({
        queryKey: ['home-probuilds'],
        queryFn: () => api.probuilds({ page: 1, limit: LATEST_BUILDS }),
    })

    const { data: pentakills, isLoading: isLoadingPentakills } = useQuery({
        queryKey: ['home-pentakills'],
        queryFn: () => api.pentakillVideos({ page: 1, limit: PENTAKILLS }),
    })

    const { data: popular, isLoading: isLoadingPopular } = useQuery({
        queryKey: ['home-popular-champions'],
        queryFn: () => api.popularChampions(POPULAR_CHAMPIONS),
    })

    const { data: ddragonChampions } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const topPlayers = useMemo(() => leaderboard?.data ?? [], [leaderboard])
    const liveStreams = useMemo(() => streams?.data ?? [], [streams])
    // Same reason as the probuilds feed: rows come back ordered by kickoff while each row
    // is labelled by when the game ended, so they are re-sorted by end time to match.
    const latestBuilds = useMemo(
        () => (builds?.data ?? [])
            .slice()
            .sort((a: any, b: any) =>
                matchEndedAt(b.gameStartTime, b.gameDurationMinutes, b.gameDurationSeconds).getTime()
                - matchEndedAt(a.gameStartTime, a.gameDurationMinutes, a.gameDurationSeconds).getTime()),
        [builds],
    )
    const pentakillRows = useMemo(() => pentakills?.data ?? [], [pentakills])

    // The API returns numeric champion ids; ddragon keys them by name, so build a
    // lookup to resolve each id to its display name and route slug.
    const championsById = useMemo(() => {
        const map = new Map<number, { id: string; name: string }>()
        for (const champion of Object.values(ddragonChampions ?? {})) {
            map.set(Number(champion.key), { id: champion.id, name: champion.name })
        }
        return map
    }, [ddragonChampions])

    const popularChampions = useMemo(
        () => (popular?.data ?? []).map(entry => ({ ...entry, champion: championsById.get(entry.championId) })),
        [popular, championsById],
    )

    return (
        <div className="flex flex-col gap-14">
            <HomeHero onOpenSearch={openSearch} />

            <HomeEsports />

            <HomeSection icon="streams" title="Live Now" viewAllTo="/streams">
                {isLoadingStreams && <SectionSkeleton rows={2} />}
                {!isLoadingStreams && liveStreams.length === 0 && (
                    <p className="text-xs text-white/30">No pro players are streaming right now.</p>
                )}
                {liveStreams.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {liveStreams.map((stream: any) => (
                            <Link
                                key={stream.username}
                                to={`/player/${stream.player?.slug}`}
                                className="flex items-center gap-3 rounded-xl border border-white/5 bg-pb-graymid px-3 py-2.5 transition-colors hover:border-brand-500/30"
                            >
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getPlayerImage(stream.player?.photo)}
                                    alt={stream.player?.rosterName ?? ''}
                                    className="h-9 w-9 shrink-0 rounded-full bg-[#151515] object-cover object-top"
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[13px] font-bold">{stream.player?.rosterName}</p>
                                    <p className="truncate text-[11px] text-white/40">{stream.username}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]" />
                                    {stream.viewerCount > 0 && (
                                        <span className="text-[11px] tabular-nums text-white/50">{stream.viewerCount}</span>
                                    )}
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </HomeSection>

            <HomeSection icon="leaderboard" title="Top Ranked Pros" viewAllTo="/leaderboards">
                {isLoadingLeaderboard && <SectionSkeleton rows={TOP_PLAYERS} />}
                {topPlayers.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                        {topPlayers.map((row: any, index: number) => (
                            <LeaderboardRow key={row.id ?? index} row={row} index={index} showLeague />
                        ))}
                    </div>
                )}
            </HomeSection>

            <HomeSection icon="probuilds" title="Latest Pro Builds" viewAllTo="/probuilds">
                {isLoadingBuilds && <SectionSkeleton rows={LATEST_BUILDS} />}
                {latestBuilds.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                        {latestBuilds.map((build: any) => (
                            <Link
                                key={`${build.matchId}-${build.matchInfoId}`}
                                to={`/player/${build.playerSlug}/probuilds`}
                                className="flex items-center gap-3 border-b border-white/5 px-4 py-3 transition-colors last:border-b-0 hover:bg-white/[0.03]"
                            >
                                <ChampionIcon championId={build.championId} size="md" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[13px] font-bold">{build.rosterName}</p>
                                    <p className="text-[11px] text-white/40">{timeAgo(matchEndedAt(build.gameStartTime, build.gameDurationMinutes, build.gameDurationSeconds))}</p>
                                </div>
                                {build.teamPosition && (
                                    <RoleIcon role={build.teamPosition} className="h-4 w-4 shrink-0 fill-white/40" />
                                )}
                                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/50">
                                    {kdaString(build.kills, build.deaths, build.assists)}
                                </span>
                                <span
                                    className={`shrink-0 text-[11px] font-bold ${build.win ? 'text-emerald-400' : 'text-red-400'}`}
                                >
                                    {build.win ? 'W' : 'L'}
                                </span>
                            </Link>
                        ))}
                    </div>
                )}
            </HomeSection>

            <HomeSection icon="champions" title="Most Played Champions" viewAllTo="/champions">
                {isLoadingPopular && <SectionSkeleton rows={2} />}
                {popularChampions.length > 0 && (
                    <>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                            {popularChampions.map(entry => (
                                <Link
                                    key={entry.championId}
                                    to={entry.champion ? `/champions/${entry.champion.id}` : '/champions'}
                                    className="flex items-center gap-3 rounded-xl border border-white/5 bg-pb-graymid px-3 py-2.5 transition-colors hover:border-brand-500/30"
                                >
                                    <ChampionIcon championId={entry.championId} size="md" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[13px] font-bold">
                                            {entry.champion?.name ?? `#${entry.championId}`}
                                        </p>
                                        <p className="text-[11px] text-white/40">
                                            {entry.picks.toLocaleString('en-US')} games · {entry.share}%
                                        </p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                        <DataFreshness freshness={popular?.meta?.freshness ?? null} />
                    </>
                )}
            </HomeSection>

            <HomeSection icon="baron" title="Recent Pentakills" viewAllTo="/pentakills">
                <PentakillVideoGrid
                    rows={pentakillRows}
                    isLoading={isLoadingPentakills}
                    emptyMessage="No pentakill videos yet."
                    showPlayer
                />
            </HomeSection>

            <section className="flex flex-col items-start gap-3 rounded-2xl border border-white/5 bg-pb-graymid px-6 py-8">
                <h2 className="text-sm font-black uppercase tracking-[0.15em] text-white">Explore Prosbase</h2>
                <p className="max-w-2xl text-xs leading-relaxed text-white/45">
                    Browse every tracked professional player, their teams and the leagues they compete in, or see
                    how pros build each champion.
                </p>
                <div className="flex flex-wrap gap-2">
                    {[
                        { label: 'Pro Players', to: '/pros', icon: 'pros' },
                        { label: 'Teams', to: '/teams', icon: 'teams' },
                        { label: 'Leagues', to: '/leagues', icon: 'leagues' },
                        { label: 'Champions', to: '/champions', icon: 'champions' },
                    ].map(link => (
                        <Link
                            key={link.to}
                            to={link.to}
                            className="flex items-center gap-2 rounded-xl border border-white/10 bg-pb-graydark px-3.5 py-2 text-xs font-semibold text-white/70 transition-colors hover:border-brand-500/40 hover:text-white"
                        >
                            <Icon type={link.icon} className="h-4 w-4" />
                            {link.label}
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    )
}
