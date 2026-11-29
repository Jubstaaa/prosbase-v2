import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'

import { Icon } from '@/components/icons/icon.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { Loading } from '@/components/ui/loading.tsx'
import {
    LeaderboardPlayerColumn,
    LeaderboardRatingColumn,
    LeaderboardTeamColumn,
    LeaderboardWRColumn,
} from '@/features/leaderboard/leaderboard-row-cells.tsx'
import { isNotFound } from '@/lib/api-core.ts'
import { getTeamLogo } from '@/lib/images.ts'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

import { LeagueEsports } from './league-esports.tsx'
import { leagueQueries } from './league.queries.ts'

export function LeagueDetailPage() {
    const { slug } = useParams()

    const {
        data: league,
        error,
        isLoading,
        refetch,
    } = useQuery({ ...leagueQueries.detail(slug ?? ''), enabled: !!slug })

    if (isLoading) return <Loading />
    if (isNotFound(error)) return <NotFoundPage />
    if (!league) return <ErrorMessage onRetry={() => void refetch()} />

    const teamCount = league.teams.length
    const topPlayers = league.topPlayers

    return (
        <div className="flex flex-col gap-6">
            <div className="grid grid-cols-12 gap-6 items-center text-white w-full sm:bg-pb-graymid bg-none rounded-large overflow-hidden p-8">
                <div className="flex flex-col sm:flex-row col-span-12 lg:col-span-8 gap-8">
                    <div className="w-24 h-24 rounded-[28px] bg-pb-graylight border border-white/5 flex items-center justify-center flex-shrink-0">
                        <Icon
                            className="w-10 h-10 text-white/40"
                            type="leagues"
                        />
                    </div>
                    <div className="flex flex-col justify-between gap-4 items-start">
                        <div className="flex flex-col items-start gap-2">
                            <h1 className="flex items-center justify-center gap-2 text-2xl font-bold">
                                {league.name}
                            </h1>
                            <div className="flex flex-wrap items-center gap-2 text-base font-semibold">
                                {league.shortName && (
                                    <span className="opacity-80">
                                        {league.shortName}
                                    </span>
                                )}
                                {league.shortName && league.regionCode && (
                                    <span className="opacity-40">-</span>
                                )}
                                {league.regionCode && (
                                    <span className="opacity-80">
                                        {league.regionCode}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="flex items-start gap-8 col-span-12 lg:col-span-4 justify-end">
                    <div className="flex flex-col items-start justify-center gap-2">
                        <span className="font-semibold">{teamCount}</span>
                        <span className="text-[13px] opacity-70">Teams</span>
                    </div>
                </div>
            </div>

            <LeagueEsports leagueSlug={league.slug} />

            {topPlayers.length > 0 && (
                <>
                    <h2 className="text-pb-white text-xl sm:text-[32px] font-bold">
                        <span className="text-brand-500">Top</span> 3 Players in{' '}
                        {league.name}
                    </h2>
                    <div className="flex flex-col relative gap-4 w-full">
                        <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
                            <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                                <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                                    Rank
                                </div>
                                <div className="flex-1 min-w-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                                    Player
                                </div>
                                <div className="w-[80px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                                    Region
                                </div>
                                <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                                    Rating
                                </div>
                                <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                                    WR
                                </div>
                                <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                                    Team
                                </div>
                            </div>
                            <div className="flex flex-col">
                                {topPlayers.map((row, index) => (
                                    <div
                                        className={[
                                            'flex items-center min-h-[52px] transition-colors hover:bg-white/[0.02]',
                                            index % 2 !== 0
                                                ? 'bg-white/[0.02]'
                                                : '',
                                        ]
                                            .filter(Boolean)
                                            .join(' ')}
                                        key={row.player.id}>
                                        <div className="w-[60px] shrink-0 px-4">
                                            <span className="flex items-center justify-center text-sm font-bold text-white/70 tabular-nums">
                                                {index + 1}
                                            </span>
                                        </div>
                                        <div className="flex-1 min-w-0 px-4 py-1.5">
                                            <LeaderboardPlayerColumn
                                                player={row.player}
                                            />
                                        </div>
                                        <div className="w-[80px] shrink-0 hidden lg:flex px-4">
                                            <span className="text-xs font-bold text-white/60">
                                                {row.region.code}
                                            </span>
                                        </div>
                                        <div className="w-[150px] shrink-0 hidden lg:flex px-4">
                                            <LeaderboardRatingColumn
                                                summoner={row}
                                            />
                                        </div>
                                        <div className="w-[150px] shrink-0 hidden lg:flex px-4">
                                            <LeaderboardWRColumn
                                                summoner={row}
                                            />
                                        </div>
                                        <div className="w-[60px] shrink-0 hidden lg:flex px-4">
                                            <LeaderboardTeamColumn
                                                team={row.player.team}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="lg:hidden divide-y divide-white/5">
                                {topPlayers.map((row, index) => (
                                    <div
                                        className="p-4 flex flex-col gap-3"
                                        key={`mobile-${row.player.id}`}>
                                        <div className="flex items-center gap-3">
                                            <div className="w-7 text-sm font-bold text-white/70 tabular-nums">
                                                {index + 1}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <LeaderboardPlayerColumn
                                                    player={row.player}
                                                />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-3 gap-3">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-3xs font-extrabold uppercase text-white/50">
                                                    Region
                                                </span>
                                                <span className="text-xs font-bold text-white/70">
                                                    {row.region.code}
                                                </span>
                                            </div>
                                            <div className="flex flex-col gap-1">
                                                <span className="text-3xs font-extrabold uppercase text-white/50">
                                                    Rating
                                                </span>
                                                <LeaderboardRatingColumn
                                                    summoner={row}
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1">
                                                <span className="text-3xs font-extrabold uppercase text-white/50">
                                                    Team
                                                </span>
                                                <LeaderboardTeamColumn
                                                    team={row.player.team}
                                                />
                                            </div>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <span className="text-3xs font-extrabold uppercase text-white/50">
                                                WR
                                            </span>
                                            <LeaderboardWRColumn
                                                summoner={row}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </>
            )}

            <h2 className="text-pb-white text-xl sm:text-[32px] font-bold">
                Teams
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {league.teams.map(team => (
                    <Link
                        className="flex items-center gap-4 rounded-2xl border border-white/5 bg-pb-graymid px-4 py-4 hover:bg-pb-grayhover transition-colors min-w-0"
                        key={team.id}
                        to={`/teams/${team.slug}`}>
                        <div className="w-12 h-12 rounded-xl bg-pb-graylight flex items-center justify-center flex-shrink-0">
                            {team.logo ? (
                                <img
                                    alt={`${team.name} Team Logo`}
                                    className="w-9 h-9 object-contain"
                                    referrerPolicy="no-referrer"
                                    src={getTeamLogo(team.logo)}
                                />
                            ) : (
                                <Icon
                                    className="w-5 h-5 text-white/40"
                                    type="teams"
                                />
                            )}
                        </div>
                        <div className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-bold text-white">
                                {team.name}
                            </span>
                            <span className="text-xs font-medium text-white/50">
                                {team.shortName || team.regionCode || 'Team'}
                            </span>
                        </div>
                    </Link>
                ))}
            </div>
        </div>
    )
}
