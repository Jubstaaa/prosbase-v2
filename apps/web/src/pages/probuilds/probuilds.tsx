import { useState, useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api.ts'
import { cn, timeAgo, formatDuration, kdaString, kdaRatio, csPerMin, roleLabel } from '@/lib/utils.ts'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function ProbuildsPage() {
    const [filters, setFilters] = useState<Record<string, string>>({})
    const [page, setPage] = useState(1)
    const [expandedId, setExpandedId] = useState<string | null>(null)

    const { data: champions } = useQuery({
        queryKey: ['champions'],
        queryFn: api.champions,
        staleTime: Infinity,
    })

    const params = useMemo(() => ({
        ...filters,
        page: String(page),
        limit: '20',
    }), [filters, page])

    const { data, isLoading, isError } = useQuery({
        queryKey: ['probuilds', params],
        queryFn: () => api.probuilds(params),
    })

    const handleFilterChange = useCallback((key: string, value: string) => {
        setFilters((prev) => {
            const next = { ...prev }
            if (value) next[key] = value
            else delete next[key]
            return next
        })
        setPage(1)
    }, [])

    return (
        <div>
            <h1 className="text-2xl font-bold mb-6">Probuilds</h1>

            <div className="flex flex-wrap gap-3 mb-6">
                <select
                    value={filters.champion ?? ''}
                    onChange={(e) => handleFilterChange('champion', e.target.value)}
                    className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
                >
                    <option value="">All Champions</option>
                    {champions?.sort((a: any, b: any) => a.name.localeCompare(b.name)).map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>

                <select
                    value={filters.role ?? ''}
                    onChange={(e) => handleFilterChange('role', e.target.value)}
                    className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
                >
                    <option value="">All Roles</option>
                    {['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].map((r) => (
                        <option key={r} value={r}>{roleLabel(r)}</option>
                    ))}
                </select>

                <select
                    value={filters.region ?? ''}
                    onChange={(e) => handleFilterChange('region', e.target.value)}
                    className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
                >
                    <option value="">All Regions</option>
                    {['euw1', 'kr', 'na1', 'eun1', 'br1', 'la1', 'la2', 'oc1', 'tr1', 'ru', 'jp1', 'ph2', 'sg2', 'th2', 'tw2', 'vn2'].map((r) => (
                        <option key={r} value={r}>{r.toUpperCase()}</option>
                    ))}
                </select>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            {data && (
                <div className="space-y-3">
                    {data.map((build: any) => (
                        <BuildCard
                            key={`${build.matchId}-${build.matchInfoId}`}
                            build={build}
                            isExpanded={expandedId === `${build.matchId}-${build.matchInfoId}`}
                            onToggle={() =>
                                setExpandedId((prev) =>
                                    prev === `${build.matchId}-${build.matchInfoId}` ? null : `${build.matchId}-${build.matchInfoId}`,
                                )
                            }
                        />
                    ))}

                    {data.length === 0 && (
                        <div className="text-center py-12 text-gray-500 text-sm">No builds found</div>
                    )}

                    {data.length >= 20 && (
                        <div className="flex justify-center pt-4">
                            <button
                                type="button"
                                onClick={() => setPage((p) => p + 1)}
                                className="px-6 py-2 bg-dark-700 border border-dark-600 rounded-lg text-sm text-white hover:bg-dark-600 transition-colors"
                            >
                                Load More
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

function BuildCard({ build, isExpanded, onToggle }: {
    build: any
    isExpanded: boolean
    onToggle: () => void
}) {
    return (
        <div className={cn(
            'bg-dark-800 rounded-xl border transition-colors',
            build.win ? 'border-win/20' : 'border-loss/20',
        )}>
            <div className="p-4">
                <div className="flex items-center gap-4 flex-wrap">
                    <div className={cn(
                        'w-1 h-12 rounded-full shrink-0',
                        build.win ? 'bg-win' : 'bg-loss',
                    )} />

                    <div className="flex items-center gap-3 min-w-0">
                        <ChampionIcon championId={build.championId} size="lg" />
                        <div>
                            <Link
                                to={`/player/${build.player.slug}`}
                                className="text-sm font-semibold text-white hover:text-brand-500 transition-colors"
                            >
                                {build.player.name}
                            </Link>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                                <span>{roleLabel(build.role ?? '')}</span>
                                <span>{build.region?.toUpperCase()}</span>
                            </div>
                        </div>
                    </div>

                    <div className="text-center">
                        <p className="text-sm font-bold">
                            {kdaString(build.stats.kills, build.stats.deaths, build.stats.assists)}
                        </p>
                        <p className="text-xs text-gray-500">
                            {kdaRatio(build.stats.kills, build.stats.deaths, build.stats.assists)} KDA
                        </p>
                    </div>

                    <div className="text-center hidden sm:block">
                        <p className="text-sm font-medium">{build.stats.cs} CS</p>
                        <p className="text-xs text-gray-500">
                            {csPerMin(build.stats.cs ?? 0, build.gameDuration ?? 0)}/min
                        </p>
                    </div>

                    <div className="flex items-center gap-1">
                        {build.items?.filter(Boolean).map((itemId: number, i: number) => (
                            <div key={i} className="w-7 h-7 bg-dark-600 rounded" title={`Item ${itemId}`} />
                        ))}
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                        <div className="text-right">
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-500">vs</span>
                                <ChampionIcon championId={build.enemyChampionId} size="sm" />
                            </div>
                        </div>

                        <div className="text-right text-xs text-gray-500">
                            <p>{formatDuration(build.gameDuration ?? 0)}</p>
                            <p>{build.gameStartTime ? timeAgo(build.gameStartTime) : ''}</p>
                        </div>

                        <button
                            type="button"
                            onClick={onToggle}
                            className="text-xs text-brand-500 hover:text-brand-400 px-2 py-1"
                        >
                            {isExpanded ? 'Hide' : 'Details'}
                        </button>
                    </div>
                </div>
            </div>

            {isExpanded && <BuildDetails matchId={build.matchId} summonerId={build.matchInfoId} runes={build.runes} />}
        </div>
    )
}

function BuildDetails({ matchId, summonerId, runes }: {
    matchId: string
    summonerId: number
    runes: any
}) {
    const { data, isLoading } = useQuery({
        queryKey: ['probuild-detail', matchId, summonerId],
        queryFn: () => api.probuildDetail(matchId, summonerId),
    })

    if (isLoading) return <div className="px-4 pb-4"><Loading /></div>

    return (
        <div className="px-4 pb-4 border-t border-dark-700 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <h4 className="text-xs text-gray-500 uppercase mb-2">Runes</h4>
                    <div className="flex gap-2 flex-wrap">
                        {runes?.primaryPerks?.filter(Boolean).map((perkId: number, i: number) => (
                            <div key={i} className="w-8 h-8 bg-dark-600 rounded-full flex items-center justify-center text-xs text-gray-400">
                                {perkId}
                            </div>
                        ))}
                        {runes?.subPerks?.filter(Boolean).map((perkId: number, i: number) => (
                            <div key={`sub-${i}`} className="w-7 h-7 bg-dark-700 rounded-full flex items-center justify-center text-xs text-gray-500">
                                {perkId}
                            </div>
                        ))}
                    </div>
                </div>

                {data?.skillOrder && data.skillOrder.length > 0 && (
                    <div>
                        <h4 className="text-xs text-gray-500 uppercase mb-2">Skill Order</h4>
                        <div className="flex gap-1">
                            {data.skillOrder.slice(0, 18).map((skill: any, i: number) => (
                                <div
                                    key={i}
                                    className={cn(
                                        'w-6 h-6 rounded text-xs flex items-center justify-center font-medium',
                                        skill.skill_slot === 1 ? 'bg-blue-500/20 text-blue-400' :
                                        skill.skill_slot === 2 ? 'bg-green-500/20 text-green-400' :
                                        skill.skill_slot === 3 ? 'bg-orange-500/20 text-orange-400' :
                                        'bg-purple-500/20 text-purple-400',
                                    )}
                                >
                                    {['Q', 'W', 'E', 'R'][skill.skill_slot - 1]}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
