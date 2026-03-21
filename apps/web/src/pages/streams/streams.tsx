import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api.ts'
import { formatNumber } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'

export function StreamsPage() {
    const { data, isLoading, isError } = useQuery({
        queryKey: ['streams'],
        queryFn: api.streams,
        refetchInterval: 30 * 1000,
    })

    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage />

    const liveStreams = data?.filter((s: any) => s.isOnline) ?? []
    const offlineStreams = data?.filter((s: any) => !s.isOnline) ?? []

    return (
        <div>
            <h1 className="text-2xl font-bold mb-6">Streams</h1>

            {liveStreams.length > 0 && (
                <>
                    <div className="flex items-center gap-2 mb-4">
                        <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                        <h2 className="text-sm font-semibold text-gray-400 uppercase">
                            Live Now ({liveStreams.length})
                        </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-8">
                        {liveStreams.map((stream: any) => (
                            <StreamCard key={stream.playerId} stream={stream} />
                        ))}
                    </div>
                </>
            )}

            {liveStreams.length === 0 && (
                <div className="text-center py-12 text-gray-500 text-sm mb-8">
                    No players are streaming right now
                </div>
            )}

            {offlineStreams.length > 0 && (
                <>
                    <h2 className="text-sm font-semibold text-gray-500 uppercase mb-4">
                        Offline ({offlineStreams.length})
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {offlineStreams.map((stream: any) => (
                            <StreamCard key={stream.playerId} stream={stream} offline />
                        ))}
                    </div>
                </>
            )}
        </div>
    )
}

function StreamCard({ stream, offline }: { stream: any; offline?: boolean }) {
    return (
        <div className="bg-dark-800 rounded-xl border border-dark-600 overflow-hidden group">
            <a
                href={`https://twitch.tv/${stream.username}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
            >
                <div className="relative aspect-video bg-dark-700">
                    {!offline && (
                        <img
                            src={`https://static-cdn.jtvnw.net/previews-ttv/live_user_${stream.username}-440x248.jpg`}
                            alt={stream.username}
                            className="w-full h-full object-cover"
                        />
                    )}
                    {!offline && (
                        <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-red-600 px-2 py-0.5 rounded text-xs font-semibold">
                            LIVE
                        </div>
                    )}
                    {!offline && stream.viewerCount > 0 && (
                        <div className="absolute bottom-2 right-2 bg-black/70 px-2 py-0.5 rounded text-xs">
                            {formatNumber(stream.viewerCount)} viewers
                        </div>
                    )}
                </div>
            </a>
            <div className="p-3">
                <div className="flex items-center gap-3">
                    {stream.playerPhoto ? (
                        <img
                            src={stream.playerPhoto}
                            alt={stream.playerName}
                            className="w-8 h-8 rounded-full object-cover"
                        />
                    ) : (
                        <div className="w-8 h-8 rounded-full bg-dark-600" />
                    )}
                    <div className="min-w-0">
                        <Link
                            to={`/player/${stream.playerSlug}`}
                            className="text-sm font-medium text-white hover:text-brand-500 transition-colors truncate block"
                        >
                            {stream.playerName}
                        </Link>
                        <p className="text-xs text-gray-500">{stream.username}</p>
                    </div>
                </div>
            </div>
        </div>
    )
}
