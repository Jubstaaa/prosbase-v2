import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import LiteYouTubeEmbed from 'react-lite-youtube-embed'
import 'react-lite-youtube-embed/dist/LiteYouTubeEmbed.css'
import { extractYoutubeId, getPlayerImage } from '@/lib/utils.ts'
import type { ApiResult } from '@/lib/api.ts'
import { Skeleton } from '@heroui/react'

// A thumbnail stands in for each player until it is clicked: the home page shows four videos,
// and four YouTube iframes cost seconds of script and set cookies before anyone presses play.
function getYoutubeVideo(url: string) {
    const id = extractYoutubeId(url)
    if (!id) return null

    const params = new URL(url).searchParams
    const start = (params.get('t') || params.get('start'))?.replace(/[^0-9]/g, '')

    return { id, params: start ? `start=${start}` : undefined }
}

type PentakillVideo = ApiResult<'pentakillVideos'>['data'][number]

// A player's own page lists their videos without the player columns.
type PentakillVideoRow = Pick<PentakillVideo, 'id' | 'url' | 'championId'> &
    Partial<Pick<PentakillVideo, 'playerSlug' | 'playerPhoto' | 'playerRosterName'>>

interface PentakillVideoGridProps {
    rows: PentakillVideoRow[]
    isLoading?: boolean
    emptyMessage?: string
    showPlayer?: boolean
}

export function PentakillVideoGrid({ rows, isLoading, emptyMessage = 'No pentakill videos found.', showPlayer }: PentakillVideoGridProps) {
    const { data: championData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="rounded-[28px] border border-white/5 bg-pb-graymid p-5">
                        <Skeleton animationType="pulse" className="aspect-video rounded-2xl bg-white/5" />
                        <Skeleton animationType="pulse" className="mt-4 h-4 w-40 rounded bg-white/5" />
                        <Skeleton animationType="pulse" className="mt-2 h-3 w-24 rounded bg-white/5" />
                    </div>
                ))}
            </div>
        )
    }

    if (rows.length === 0) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                {!showPlayer && <h2 className="text-lg font-bold">Pentakills</h2>}
                <p className="mt-2 text-sm text-white/50">{emptyMessage}</p>
            </div>
        )
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rows.map((row) => {
                const champion = championData ? Object.values(championData).find((item) => Number(item.key) === row.championId) : null
                const video = getYoutubeVideo(row.url)

                return (
                    <div key={row.id} className="relative overflow-hidden rounded-t-[24px] bg-pb-graymid border border-white/5">
                        <div className="flex h-14 pl-3 pr-4 justify-between items-center w-full">
                            <div className="flex items-center gap-2 min-w-0">
                                {champion ? (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0">
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={getChampionIcon(champion.image.full)}
                                            alt={champion.name}
                                            className="flex object-cover w-full h-full"
                                        />
                                    </span>
                                ) : (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0 text-3xs font-bold text-white/60">
                                        #{row.championId}
                                    </span>
                                )}

                                <div className="flex flex-col items-start gap-0.5 min-w-0">
                                    <div className="flex items-center gap-1 text-[13px] font-bold truncate">
                                        {champion?.name ?? `Champion #${row.championId}`}
                                    </div>
                                    {showPlayer && row.playerSlug ? (
                                        <Link
                                            to={`/player/${row.playerSlug}`}
                                            className="flex items-center gap-1 text-2xs text-white/50 hover:text-brand-500 truncate"
                                        >
                                            <img
                                                referrerPolicy="no-referrer"
                                                src={getPlayerImage(row.playerPhoto)}
                                                alt=""
                                                className="w-4 h-4 rounded object-cover bg-[#151515] flex-shrink-0"
                                            />
                                            <span className="truncate">{row.playerRosterName}</span>
                                        </Link>
                                    ) : (
                                        <div className="text-2xs text-white/50 uppercase tracking-wide">Pentakill Video</div>
                                    )}
                                </div>
                            </div>

                            <a
                                href={row.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-2xs font-bold uppercase tracking-wide text-brand-500 hover:text-brand-400 flex-shrink-0"
                            >
                                YouTube
                            </a>
                        </div>

                        <div className="w-full aspect-video bg-pb-graydark">
                            {video ? (
                                <LiteYouTubeEmbed
                                    id={video.id}
                                    params={video.params}
                                    title={champion?.name ?? 'Pentakill video'}
                                    poster="hqdefault"
                                    webp
                                    containerElement="div"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-sm text-white/50">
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
