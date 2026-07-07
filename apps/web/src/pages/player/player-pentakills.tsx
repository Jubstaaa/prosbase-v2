import { Navigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'

function getYoutubeEmbedUrl(url: string) {
    try {
        const parsed = new URL(url)
        let videoId: string | null = null

        if (parsed.hostname.includes('youtu.be')) {
            videoId = parsed.pathname.substring(1)
        } else if (parsed.pathname.startsWith('/shorts/')) {
            videoId = parsed.pathname.split('/')[2]
        } else {
            videoId = parsed.searchParams.get('v')
        }

        if (!videoId) return null

        let start = parsed.searchParams.get('t') || parsed.searchParams.get('start')
        if (start) {
            start = start.replace(/[^0-9]/g, '')
        }

        const startQuery = start ? `?start=${start}` : ''

        return `https://www.youtube.com/embed/${videoId}${startQuery}`
    } catch {
        return null
    }
}

export function PlayerPentakillsTab() {
    const { slug } = useParams()
    const { data: player } = useQuery({ queryKey: ['player', slug], queryFn: () => api.player(slug!), enabled: !!slug })

    const { data: championData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const { data, isLoading } = useQuery({
        queryKey: ['player-pentakills', slug],
        queryFn: () => api.playerPentakills(slug!),
        enabled: !!slug,
        staleTime: 120_000,
    })

    const rows = data?.data ?? []

    if (player && (player.summoners?.length ?? 0) === 0) return <Navigate to={`/player/${slug}`} replace />

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="rounded-[28px] border border-white/5 bg-pb-graymid p-5">
                        <div className="aspect-video rounded-2xl bg-white/5 animate-pulse" />
                        <div className="mt-4 h-4 w-40 rounded bg-white/5 animate-pulse" />
                        <div className="mt-2 h-3 w-24 rounded bg-white/5 animate-pulse" />
                    </div>
                ))}
            </div>
        )
    }

    if (rows.length === 0) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                <h2 className="text-lg font-bold">Pentakills</h2>
                <p className="mt-2 text-sm text-white/40">No pentakill videos available for this player yet.</p>
            </div>
        )
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rows.map((row: any) => {
                const champion = championData
                    ? Object.values(championData).find((item) => Number(item.key) === row.championId)
                    : null
                const embedUrl = getYoutubeEmbedUrl(row.url)

                return (
                    <div
                        key={row.id}
                        className="relative overflow-hidden rounded-t-[24px] bg-pb-graymid border border-white/5"
                    >
                        <div className="flex h-14 pl-3 pr-4 justify-between items-center w-full">
                            <div className="flex items-center gap-2 min-w-0">
                                {champion ? (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0">
                                        <img referrerPolicy="no-referrer"
                                            src={getChampionIcon(champion.image.full)}
                                            alt={champion.name}
                                            className="flex object-cover w-full h-full"
                                        />
                                    </span>
                                ) : (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0 text-[10px] font-bold text-white/60">
                                        #{row.championId}
                                    </span>
                                )}

                                <div className="flex flex-col items-start gap-0.5 min-w-0">
                                    <div className="flex items-center gap-1 text-[13px] font-bold truncate">
                                        {champion?.name ?? `Champion #${row.championId}`}
                                    </div>
                                    <div className="text-[11px] text-white/45 uppercase tracking-wide">
                                        Pentakill Video
                                    </div>
                                </div>
                            </div>

                            <a
                                href={row.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-bold uppercase tracking-wide text-brand-500 hover:text-brand-400 flex-shrink-0"
                            >
                                YouTube
                            </a>
                        </div>

                        <div className="w-full aspect-video bg-pb-graydark">
                            {embedUrl ? (
                                <iframe
                                    className="w-full aspect-video"
                                    src={embedUrl}
                                    title={champion?.name ?? 'Pentakill video'}
                                    referrerPolicy="strict-origin-when-cross-origin"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                    allowFullScreen
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-sm text-white/45">
                                    Video unavailable
                                </div>
                            )}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}
