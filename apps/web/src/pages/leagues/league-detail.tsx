import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { getPlayerImage, getRankImage, getTeamLogo } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'

export function LeagueDetailPage() {
    const { slug } = useParams()

    const { data: league, isLoading, isError } = useQuery({
        queryKey: ['league', slug],
        queryFn: () => api.league(slug!),
        enabled: !!slug,
    })

    if (isLoading) return <Loading />
    if (isError || !league || league.error) return <ErrorMessage message="League not found" />

    const teamCount = league.teams?.length ?? 0
    const topPlayers = league.topPlayers ?? []

    return (
        <main className="flex flex-col gap-6">
            <div className="grid grid-cols-12 gap-6 items-center text-white w-full sm:bg-pb-graymid bg-none rounded-large overflow-hidden p-8">
                <div className="flex flex-col sm:flex-row col-span-12 lg:col-span-8 gap-8">
                    <div className="w-24 h-24 rounded-[28px] bg-pb-graylight border border-white/5 flex items-center justify-center flex-shrink-0">
                        <Icon type="leagues" className="w-10 h-10 text-white/40" />
                    </div>
                    <div className="flex flex-col justify-between gap-4 items-start">
                        <div className="flex flex-col items-start gap-2">
                            <div className="flex items-center justify-center gap-2 text-2xl font-bold">{league.name}</div>
                            <div className="flex flex-wrap items-center gap-2 text-base font-semibold">
                                {league.shortName && <span className="opacity-80">{league.shortName}</span>}
                                {league.shortName && league.regionCode && <span className="opacity-40">-</span>}
                                {league.regionCode && <span className="opacity-80">{league.regionCode}</span>}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="flex items-start gap-8 col-span-12 lg:col-span-4 justify-end">
                    <div className="flex flex-col items-start justify-center gap-2">
                        <span className="font-semibold">{teamCount}</span>
                        <span className="text-[13px] opacity-70">Teams</span>
                    </div>
                    {topPlayers.length > 0 && (
                        <div className="flex flex-col items-start justify-center gap-2">
                            <span className="font-semibold">{topPlayers.length}</span>
                            <span className="text-[13px] opacity-70">Top Players</span>
                        </div>
                    )}
                </div>
            </div>

            {topPlayers.length > 0 && (
                <>
                    <h1 className="text-pb-white text-xl sm:text-[32px] font-bold">
                        <span className="text-brand-500">Top</span> 3 Players in {league.name}
                    </h1>
                    <div className="flex flex-col relative gap-4 w-full">
                        <div className="p-4 flex flex-col gap-3 overflow-x-auto w-full bg-pb-graymid rounded-[20px]">
                            <div className="min-w-[920px]">
                                <div className="grid grid-cols-[68px_minmax(260px,1fr)_96px_156px_160px_68px] gap-1">
                                    <HeaderCell label="Rank" />
                                    <HeaderCell label="Player" />
                                    <HeaderCell label="Region" />
                                    <HeaderCell label="Rating" />
                                    <HeaderCell label="WR" />
                                    <HeaderCell label="Team" />
                                </div>
                                <div className="mt-1 flex flex-col gap-1">
                                    {topPlayers.map((row: any, index: number) => (
                                        <div
                                            key={row.player?.id ?? `${row.player?.slug}-${index}`}
                                            className="grid grid-cols-[68px_minmax(260px,1fr)_96px_156px_160px_68px] gap-1"
                                        >
                                            <BodyCell>
                                                <span className="flex items-center justify-center font-bold">{index + 1}</span>
                                            </BodyCell>
                                            <BodyCell>
                                                <PlayerLeagueCell player={row.player} />
                                            </BodyCell>
                                            <BodyCell>
                                                <div className="flex items-center gap-2 font-bold text-[13px]">
                                                    <img
                                                        referrerPolicy="no-referrer"
                                                        className="w-7 h-7"
                                                        src={`https://cdn.prosbase.com/regions/${row.region?.code}.webp`}
                                                        alt={`${row.region?.code} region`}
                                                    />
                                                    <span>{row.region?.code}</span>
                                                </div>
                                            </BodyCell>
                                            <BodyCell>
                                                <RatingLeagueCell summoner={row} />
                                            </BodyCell>
                                            <BodyCell>
                                                <WinRateLeagueCell summoner={row} />
                                            </BodyCell>
                                            <BodyCell>
                                                <TeamLeagueCell team={row.player?.team} />
                                            </BodyCell>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <h1 className="text-pb-white text-xl sm:text-[32px] font-bold">Teams</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {league.teams?.map((team: any) => (
                    <Link
                        key={team.id}
                        to={`/teams/${team.slug}`}
                        className="flex items-center gap-4 rounded-2xl border border-white/5 bg-pb-graymid px-4 py-4 hover:bg-pb-grayhover transition-colors min-w-0"
                    >
                        <div className="w-12 h-12 rounded-xl bg-pb-graylight flex items-center justify-center flex-shrink-0">
                            {team.logo ? (
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getTeamLogo(team.logo)}
                                    alt={`${team.name} Team Logo`}
                                    className="w-9 h-9 object-contain"
                                />
                            ) : (
                                <Icon type="teams" className="w-5 h-5 text-white/40" />
                            )}
                        </div>
                        <div className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-bold text-white">{team.name}</span>
                            <span className="text-xs font-medium text-white/45">
                                {team.shortName || team.regionCode || 'Team'}
                            </span>
                        </div>
                    </Link>
                ))}
            </div>
        </main>
    )
}

function HeaderCell({ label }: { label: string }) {
    return (
        <div className="rounded-2xl bg-pb-grayhover px-4 h-11 flex items-center text-xs font-extrabold uppercase text-pb-white">
            {label}
        </div>
    )
}

function BodyCell({ children }: { children: ReactNode }) {
    return (
        <div className="rounded-2xl bg-pb-graydark px-4 py-3 flex items-center min-h-[72px]">
            {children}
        </div>
    )
}

function PlayerLeagueCell({ player }: { player: any }) {
    if (!player) return null

    const flagCode = player.nationalities?.[0]?.code

    return (
        <Link to={`/player/${player.slug}`} className="flex items-center gap-2 font-bold min-w-0">
            <Flag code={flagCode} className="!w-6 !h-4 object-cover rounded flex-shrink-0" />
            <div className="w-10 h-10 relative flex-shrink-0">
                <img
                    referrerPolicy="no-referrer"
                    src={getPlayerImage(player.photo)}
                    alt={player.rosterName}
                    className="w-10 h-10 object-cover object-top rounded-lg bg-[#151515]"
                />
                {player.role && (
                    <RoleIcon
                        role={player.role}
                        className="absolute flex items-center justify-center w-3.5 h-3.5 -bottom-0.5 -right-0.5 bg-pb-graymid rounded-sm"
                    />
                )}
            </div>
            <span className="truncate">{player.rosterName}</span>
        </Link>
    )
}

function RatingLeagueCell({ summoner }: { summoner: any }) {
    if (!summoner?.rank) return <span className="text-sm font-bold text-white/45">Unranked</span>

    return (
        <div className="flex items-center gap-3">
            <img
                referrerPolicy="no-referrer"
                className="object-cover w-8 h-8 flex-shrink-0"
                src={getRankImage(summoner.rank)}
                alt={summoner.rank}
            />
            <div className="flex items-center gap-1 text-[13px] font-bold whitespace-nowrap">
                <span className="text-[#65e2f3]">{summoner.rank.substring(0, 2)}</span>
                <span>{summoner.leaguePoints} LP</span>
            </div>
        </div>
    )
}

function WinRateLeagueCell({ summoner }: { summoner: any }) {
    const wins = summoner?.wins || 0
    const losses = summoner?.losses || 0
    const total = wins + losses
    const wr = total > 0 ? (wins / total) * 100 : 0

    return (
        <div className="flex items-stretch gap-2 w-full">
            <div className="flex flex-col items-center justify-between gap-1 font-bold leading-none w-1/2">
                <span>{total > 0 ? `${wr.toFixed(2)}%` : '0%'}</span>
                <span className="text-[10px] font-semibold opacity-70 leading-none">{total} GMS</span>
            </div>
            <div className="hidden lg:flex flex-col items-center justify-between gap-1 font-bold leading-none w-1/2">
                <div className="flex flex-col gap-2 w-full">
                    <div className="z-0 relative bg-default-300/50 overflow-hidden h-4 rounded-small">
                        <div className="h-full rounded-small transition-transform duration-500 bg-[#A7F205]" style={{ width: `${wr}%` }} />
                    </div>
                </div>
                <span className="text-[10px] font-semibold opacity-70 leading-none">{wins}W/{losses}L</span>
            </div>
        </div>
    )
}

function TeamLeagueCell({ team }: { team: any }) {
    if (!team) return <span className="text-xs font-bold text-white/35">-</span>

    return (
        <Link to={`/teams/${team.slug}`} title={team.name} className="flex-shrink-0">
            {team.logo ? (
                <img
                    referrerPolicy="no-referrer"
                    className="object-contain w-9 h-9"
                    src={getTeamLogo(team.logo)}
                    alt={team.name}
                />
            ) : (
                <Icon type="teams" className="w-6 h-6 text-white/35" />
            )}
        </Link>
    )
}
