import { useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function SearchPage() {
    const [searchParams] = useSearchParams()
    const q = searchParams.get('q') ?? ''

    const { data, isLoading, isError } = useQuery({
        queryKey: ['search', q],
        queryFn: () => api.search(q),
        enabled: q.length > 0,
    })

    if (!q) {
        return (
            <div className="text-center py-20 text-gray-500 text-sm">
                Enter a search query to find players and teams
            </div>
        )
    }

    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage />

    const players = data?.players ?? []
    const teams = data?.teams ?? []

    return (
        <div>
            <h1 className="text-2xl font-bold mb-6">
                Search results for "<span className="text-brand-500">{q}</span>"
            </h1>

            {players.length > 0 && (
                <div className="mb-8">
                    <h2 className="text-sm font-semibold text-gray-400 uppercase mb-3">
                        Players ({players.length})
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {players.map((player: any) => (
                            <Link
                                key={player.id}
                                to={`/player/${player.slug}`}
                                className="bg-dark-800 border border-dark-600 rounded-xl p-4 hover:border-brand-500/30 transition-colors flex items-center gap-3"
                            >
                                {player.photo ? (
                                    <img src={player.photo} alt={player.rosterName} className="w-10 h-10 rounded-full object-cover" />
                                ) : (
                                    <div className="w-10 h-10 rounded-full bg-dark-600" />
                                )}
                                <div>
                                    <p className="text-sm font-medium">{player.rosterName}</p>
                                    {player.realName && (
                                        <p className="text-xs text-gray-500">{player.realName}</p>
                                    )}
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            )}

            {teams.length > 0 && (
                <div>
                    <h2 className="text-sm font-semibold text-gray-400 uppercase mb-3">
                        Teams ({teams.length})
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {teams.map((team: any) => (
                            <div
                                key={team.id}
                                className="bg-dark-800 border border-dark-600 rounded-xl p-4 flex items-center gap-3"
                            >
                                {team.logo ? (
                                    <img src={team.logo} alt={team.name} className="w-10 h-10 rounded object-cover" />
                                ) : (
                                    <div className="w-10 h-10 rounded bg-dark-600" />
                                )}
                                <div>
                                    <p className="text-sm font-medium">{team.name}</p>
                                    {team.shortName && (
                                        <p className="text-xs text-gray-500">{team.shortName}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {players.length === 0 && teams.length === 0 && (
                <div className="text-center py-12 text-gray-500 text-sm">
                    No results found for "{q}"
                </div>
            )}
        </div>
    )
}
