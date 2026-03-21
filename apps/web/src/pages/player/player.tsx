import { useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { formatRank, winRate, roleLabel, cn } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function PlayerPage() {
    const { slug } = useParams<{ slug: string }>()
    const [activeSummonerIdx, setActiveSummonerIdx] = useState(0)

    const { data: player, isLoading, isError } = useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })

    const { data: records } = useQuery({
        queryKey: ['player-records', slug],
        queryFn: () => api.playerRecords(slug!),
        enabled: !!slug,
    })

    const sortedSummoners = useMemo(() => {
        if (!player?.summoners) return []
        return [...player.summoners].sort((a: any, b: any) => b.leaguePoints - a.leaguePoints)
    }, [player])

    const activeSummoner = sortedSummoners[activeSummonerIdx]

    if (isLoading) return <Loading />
    if (isError || !player) return <ErrorMessage message="Player not found" />

    return (
        <div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5">
                    <div className="bg-dark-800 rounded-xl border border-dark-600 p-6">
                        <div className="flex items-start gap-4">
                            {player.photo ? (
                                <img
                                    src={player.photo}
                                    alt={player.rosterName}
                                    className="w-24 h-24 rounded-xl object-cover"
                                />
                            ) : (
                                <div className="w-24 h-24 rounded-xl bg-dark-600 flex items-center justify-center text-2xl text-gray-500">
                                    {player.rosterName?.[0]}
                                </div>
                            )}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <h1 className="text-2xl font-bold truncate">{player.rosterName}</h1>
                                    {player.nationalities?.map((n: any) => (
                                        <span key={n.code} className="text-xs bg-dark-600 px-2 py-0.5 rounded" title={n.name}>
                                            {n.code}
                                        </span>
                                    ))}
                                </div>
                                {player.realName && (
                                    <p className="text-sm text-gray-400 mt-1">{player.realName}</p>
                                )}
                                <div className="flex items-center gap-3 mt-2 text-sm text-gray-400">
                                    {player.role && <span>{roleLabel(player.role)}</span>}
                                    {player.teamName && (
                                        <span className="text-brand-500">{player.teamName}</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {player.socialMediaLinks?.length > 0 && (
                            <div className="flex gap-2 mt-4 pt-4 border-t border-dark-600">
                                {player.socialMediaLinks.map((link: any) => (
                                    <a
                                        key={link.id}
                                        href={link.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs bg-dark-700 hover:bg-dark-600 text-gray-400 hover:text-white px-3 py-1.5 rounded-lg transition-colors capitalize"
                                    >
                                        {link.platform}
                                    </a>
                                ))}
                            </div>
                        )}

                        {player.stream?.isOnline && (
                            <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                                <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                                    <span className="text-sm font-medium text-red-400">LIVE</span>
                                    <span className="text-xs text-gray-400 ml-auto">
                                        {player.stream.viewerCount} viewers
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="lg:col-span-7">
                    <div className="bg-dark-800 rounded-xl border border-dark-600">
                        {sortedSummoners.length > 1 && (
                            <div className="flex gap-1 p-3 border-b border-dark-600 overflow-x-auto">
                                {sortedSummoners.map((s: any, i: number) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setActiveSummonerIdx(i)}
                                        className={cn(
                                            'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors',
                                            i === activeSummonerIdx
                                                ? 'bg-brand-500/15 text-brand-500'
                                                : 'text-gray-400 hover:text-white hover:bg-dark-700',
                                        )}
                                    >
                                        {s.gameName}#{s.tagLine}
                                    </button>
                                ))}
                            </div>
                        )}

                        {activeSummoner && (
                            <div className="p-6">
                                <div className="flex items-center gap-4 mb-6">
                                    <div>
                                        <h3 className="text-lg font-semibold">
                                            {activeSummoner.gameName}
                                            <span className="text-gray-500">#{activeSummoner.tagLine}</span>
                                        </h3>
                                        <p className="text-sm text-gray-400">{activeSummoner.regionCode}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                    <StatCard
                                        label="Rank"
                                        value={formatRank(activeSummoner.rank)}
                                        sub={`${activeSummoner.leaguePoints} LP`}
                                    />
                                    <StatCard
                                        label="Win Rate"
                                        value={winRate(activeSummoner.wins, activeSummoner.losses)}
                                        sub={`${activeSummoner.wins}W ${activeSummoner.losses}L`}
                                        valueClass={
                                            parseInt(winRate(activeSummoner.wins, activeSummoner.losses)) >= 50
                                                ? 'text-win'
                                                : 'text-loss'
                                        }
                                    />
                                    <StatCard
                                        label="Peak Rank"
                                        value={formatRank(activeSummoner.peakedRank)}
                                        sub={`${activeSummoner.peakedLp} LP`}
                                    />
                                    <StatCard
                                        label="Peak W/L"
                                        value={winRate(activeSummoner.peakedWins, activeSummoner.peakedLosses)}
                                        sub={`${activeSummoner.peakedWins}W ${activeSummoner.peakedLosses}L`}
                                    />
                                </div>
                            </div>
                        )}

                        {sortedSummoners.length === 0 && (
                            <div className="p-6 text-center text-gray-500 text-sm">
                                No linked accounts
                            </div>
                        )}
                    </div>

                    {records && (
                        <div className="bg-dark-800 rounded-xl border border-dark-600 p-6 mt-6">
                            <h3 className="text-sm font-semibold text-gray-400 uppercase mb-4">Records</h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                {records.mostKills && (
                                    <RecordCard label="Most Kills" value={records.mostKills.kills} />
                                )}
                                {records.mostDeaths && (
                                    <RecordCard label="Most Deaths" value={records.mostDeaths.deaths} />
                                )}
                                {records.mostAssists && (
                                    <RecordCard label="Most Assists" value={records.mostAssists.assists} />
                                )}
                                {records.highestKda && (
                                    <RecordCard label="Highest KDA" value={records.highestKda.kda?.toFixed(2)} />
                                )}
                                {records.mostCs && (
                                    <RecordCard label="Most CS" value={records.mostCs.totalMinionsKilled} />
                                )}
                                {records.mostDamage && (
                                    <RecordCard label="Most Damage" value={records.mostDamage.totalDamageDealtToChampions?.toLocaleString()} />
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

function StatCard({ label, value, sub, valueClass }: {
    label: string
    value: string
    sub?: string
    valueClass?: string
}) {
    return (
        <div className="bg-dark-700 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-1">{label}</p>
            <p className={cn('text-lg font-bold', valueClass)}>{value}</p>
            {sub && <p className="text-xs text-gray-500">{sub}</p>}
        </div>
    )
}

function RecordCard({ label, value }: { label: string; value: any }) {
    return (
        <div className="bg-dark-700 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-1">{label}</p>
            <p className="text-xl font-bold text-gold">{value}</p>
        </div>
    )
}
