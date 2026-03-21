import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api.ts'
import { cn, formatDuration } from '@/lib/utils.ts'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function LiveGamePage() {
    const { data, isLoading, isError } = useQuery({
        queryKey: ['live-games'],
        queryFn: api.liveGames,
        refetchInterval: 60 * 1000,
    })

    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage />

    if (!data || data.length === 0) {
        return (
            <div>
                <h1 className="text-2xl font-bold mb-6">Live Games</h1>
                <div className="text-center py-20 text-gray-500 text-sm">
                    No pro players are currently in game
                </div>
            </div>
        )
    }

    return (
        <div>
            <div className="flex items-center gap-3 mb-6">
                <h1 className="text-2xl font-bold">Live Games</h1>
                <span className="text-sm text-gray-400 bg-dark-700 px-2 py-0.5 rounded">
                    {data.length} game{data.length !== 1 ? 's' : ''}
                </span>
            </div>

            <div className="space-y-6">
                {data.map((game: any) => (
                    <LiveGameCard key={game.gameId} game={game} />
                ))}
            </div>
        </div>
    )
}

function LiveGameCard({ game }: { game: any }) {
    const blueTeam = game.participants?.filter((p: any) => p.teamId === 100) ?? []
    const redTeam = game.participants?.filter((p: any) => p.teamId === 200) ?? []

    const gameTime = game.gameLength > 0 ? formatDuration(game.gameLength) : 'Loading...'

    return (
        <div className="bg-dark-800 rounded-xl border border-dark-600 overflow-hidden">
            <div className="px-4 py-3 border-b border-dark-600 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-sm font-medium">Live</span>
                    <span className="text-xs text-gray-500">{game.platformId}</span>
                </div>
                <span className="text-sm text-gray-400">{gameTime}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-dark-600">
                <TeamSide team={blueTeam} side="blue" />
                <TeamSide team={redTeam} side="red" />
            </div>
        </div>
    )
}

function TeamSide({ team, side }: { team: any[]; side: 'blue' | 'red' }) {
    return (
        <div className="p-4">
            <p className={cn(
                'text-xs font-semibold uppercase mb-3',
                side === 'blue' ? 'text-blue-400' : 'text-red-400',
            )}>
                {side === 'blue' ? 'Blue Side' : 'Red Side'}
            </p>
            <div className="space-y-2">
                {team.map((p: any, i: number) => (
                    <div key={i} className="flex items-center gap-3">
                        <ChampionIcon championId={p.championId} size="md" />
                        <div className="min-w-0 flex-1">
                            {p.player ? (
                                <Link
                                    to={`/player/${p.player.slug}`}
                                    className="text-sm font-medium text-white hover:text-brand-500 transition-colors truncate block"
                                >
                                    {p.player.name}
                                </Link>
                            ) : (
                                <span className="text-sm text-gray-400 truncate block">
                                    {p.riotId || 'Unknown'}
                                </span>
                            )}
                            {p.player && (
                                <span className="text-xs text-gray-500">{p.player.role}</span>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
