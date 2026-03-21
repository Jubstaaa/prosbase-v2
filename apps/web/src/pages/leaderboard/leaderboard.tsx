import { useState, useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api.ts'
import { cn, formatRank, winRate, roleLabel } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function LeaderboardPage() {
    const [filters, setFilters] = useState<Record<string, string>>({})
    const [page, setPage] = useState(1)

    const { data: regions } = useQuery({
        queryKey: ['regions'],
        queryFn: api.regions,
        staleTime: Infinity,
    })

    const { data: leagues } = useQuery({
        queryKey: ['leagues'],
        queryFn: api.leagues,
        staleTime: Infinity,
    })

    const params = useMemo(() => ({
        ...filters,
        page: String(page),
        limit: '50',
    }), [filters, page])

    const { data, isLoading, isError } = useQuery({
        queryKey: ['leaderboard', params],
        queryFn: () => api.leaderboard(params),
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
            <h1 className="text-2xl font-bold mb-6">Leaderboard</h1>

            <div className="flex flex-wrap gap-3 mb-6">
                <select
                    value={filters.region ?? ''}
                    onChange={(e) => handleFilterChange('region', e.target.value)}
                    className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
                >
                    <option value="">All Regions</option>
                    {regions?.map((r: any) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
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
                    value={filters.league ?? ''}
                    onChange={(e) => handleFilterChange('league', e.target.value)}
                    className="bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
                >
                    <option value="">All Leagues</option>
                    {leagues?.map((l: any) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                </select>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            {data && (
                <>
                    <div className="bg-dark-800 rounded-xl border border-dark-600 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-dark-600 text-left text-xs text-gray-500 uppercase">
                                        <th className="px-4 py-3 w-12">#</th>
                                        <th className="px-4 py-3">Player</th>
                                        <th className="px-4 py-3 hidden sm:table-cell">Region</th>
                                        <th className="px-4 py-3 hidden md:table-cell">Role</th>
                                        <th className="px-4 py-3">Rating</th>
                                        <th className="px-4 py-3 hidden sm:table-cell">Win Rate</th>
                                        <th className="px-4 py-3 hidden lg:table-cell">Team</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.map((player: any, i: number) => (
                                        <tr
                                            key={player.id ?? i}
                                            className="border-b border-dark-700 hover:bg-dark-700/50 transition-colors"
                                        >
                                            <td className="px-4 py-3 text-sm text-gray-500 font-medium">
                                                {(page - 1) * 50 + i + 1}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Link
                                                    to={`/player/${player.slug}`}
                                                    className="flex items-center gap-3 group"
                                                >
                                                    {player.photo ? (
                                                        <img
                                                            src={player.photo}
                                                            alt={player.rosterName}
                                                            className="w-8 h-8 rounded-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="w-8 h-8 rounded-full bg-dark-600" />
                                                    )}
                                                    <div>
                                                        <span className="text-sm font-medium text-white group-hover:text-brand-500 transition-colors">
                                                            {player.rosterName}
                                                        </span>
                                                        {player.realName && (
                                                            <p className="text-xs text-gray-500">{player.realName}</p>
                                                        )}
                                                    </div>
                                                </Link>
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-400 hidden sm:table-cell">
                                                {player.regionCode}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-400 hidden md:table-cell">
                                                {roleLabel(player.role ?? '')}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-sm font-medium">{formatRank(player.rank)}</div>
                                                <div className="text-xs text-gray-500">{player.leaguePoints} LP</div>
                                            </td>
                                            <td className="px-4 py-3 text-sm hidden sm:table-cell">
                                                <span className={cn(
                                                    'font-medium',
                                                    parseInt(winRate(player.wins, player.losses)) >= 50 ? 'text-win' : 'text-loss',
                                                )}>
                                                    {winRate(player.wins, player.losses)}
                                                </span>
                                                <span className="text-gray-500 text-xs ml-1">
                                                    ({player.wins}W {player.losses}L)
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-400 hidden lg:table-cell">
                                                {player.teamName ?? '-'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="flex justify-center gap-2 mt-6">
                        <button
                            type="button"
                            disabled={page === 1}
                            onClick={() => setPage((p) => p - 1)}
                            className="px-4 py-2 bg-dark-700 border border-dark-600 rounded-lg text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-dark-600 transition-colors"
                        >
                            Previous
                        </button>
                        <span className="px-4 py-2 text-sm text-gray-400">Page {page}</span>
                        <button
                            type="button"
                            disabled={!data || data.length < 50}
                            onClick={() => setPage((p) => p + 1)}
                            className="px-4 py-2 bg-dark-700 border border-dark-600 rounded-lg text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-dark-600 transition-colors"
                        >
                            Next
                        </button>
                    </div>
                </>
            )}
        </div>
    )
}
