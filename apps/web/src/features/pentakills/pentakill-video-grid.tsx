import { Skeleton } from '@heroui/react'
import { Play } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'react-aria-components'
import { Link } from 'react-router'

import type { ApiResult } from '@/lib/api.ts'

import { getPlayerImage } from '@/lib/images.ts'
import { extractYoutubeId } from '@/lib/links/youtube.ts'
import { getChampionIcon } from '@/lib/lol/ddragon.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'

type PentakillVideo = ApiResult<'pentakillVideos'>['data'][number]

interface PentakillVideoGridProps {
    emptyMessage?: string
    isLoading?: boolean
    rows: PentakillVideoRow[]
    showPlayer?: boolean
}

type PentakillVideoRow = Partial<
    Pick<PentakillVideo, 'playerPhoto' | 'playerRosterName' | 'playerSlug'>
> &
    Pick<PentakillVideo, 'championId' | 'id' | 'url'>

export function PentakillVideoGrid({
    emptyMessage = 'No pentakill videos found.',
    isLoading,
    rows,
    showPlayer,
}: PentakillVideoGridProps) {
    const { data: champions } = useChampionsByKey()

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                        className="rounded-[28px] border border-white/5 bg-pb-graymid p-5"
                        key={idx}>
                        <Skeleton
                            animationType="pulse"
                            className="aspect-video rounded-2xl bg-white/5"
                        />
                        <Skeleton
                            animationType="pulse"
                            className="mt-4 h-4 w-40 rounded bg-white/5"
                        />
                        <Skeleton
                            animationType="pulse"
                            className="mt-2 h-3 w-24 rounded bg-white/5"
                        />
                    </div>
                ))}
            </div>
        )
    }

    if (rows.length === 0) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                {!showPlayer && (
                    <h2 className="text-lg font-bold">Pentakills</h2>
                )}
                <p className="mt-2 text-sm text-white/50">{emptyMessage}</p>
            </div>
        )
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rows.map(row => {
                const champion = champions?.get(row.championId)
                const video = getYoutubeVideo(row.url)

                return (
                    <div
                        className="relative overflow-hidden rounded-t-[24px] bg-pb-graymid border border-white/5"
                        key={row.id}>
                        <div className="flex h-14 pl-3 pr-4 justify-between items-center w-full">
                            <div className="flex items-center gap-2 min-w-0">
                                {champion ? (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0">
                                        <img
                                            alt={champion.name}
                                            className="flex object-cover w-full h-full"
                                            referrerPolicy="no-referrer"
                                            src={getChampionIcon(
                                                champion.image.full
                                            )}
                                        />
                                    </span>
                                ) : (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0 text-3xs font-bold text-white/60">
                                        #{row.championId}
                                    </span>
                                )}

                                <div className="flex flex-col items-start gap-0.5 min-w-0">
                                    <div className="flex items-center gap-1 text-[13px] font-bold truncate">
                                        {champion?.name ??
                                            `Champion #${row.championId}`}
                                    </div>
                                    {showPlayer && row.playerSlug ? (
                                        <Link
                                            className="flex items-center gap-1 text-2xs text-white/50 hover:text-brand-500 truncate"
                                            to={`/player/${row.playerSlug}`}>
                                            <img
                                                alt=""
                                                className="w-4 h-4 rounded object-cover bg-[#151515] flex-shrink-0"
                                                referrerPolicy="no-referrer"
                                                src={getPlayerImage(
                                                    row.playerPhoto
                                                )}
                                            />
                                            <span className="truncate">
                                                {row.playerRosterName}
                                            </span>
                                        </Link>
                                    ) : (
                                        <div className="text-2xs text-white/50 uppercase tracking-wide">
                                            Pentakill Video
                                        </div>
                                    )}
                                </div>
                            </div>

                            <a
                                className="text-2xs font-bold uppercase tracking-wide text-brand-500 hover:text-brand-400 flex-shrink-0"
                                href={row.url}
                                rel="noopener noreferrer"
                                target="_blank">
                                YouTube
                            </a>
                        </div>

                        <div className="w-full aspect-video bg-pb-graydark">
                            {video ? (
                                <YoutubePoster
                                    id={video.id}
                                    params={video.params}
                                    title={champion?.name ?? 'Pentakill video'}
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

function focusOnMount(element: HTMLIFrameElement | null) {
    element?.focus()
}

function getYoutubeVideo(url: string) {
    const id = extractYoutubeId(url)
    if (!id) return null

    const params = new URL(url).searchParams
    const start = (params.get('t') || params.get('start'))?.replaceAll(
        /[^0-9]/g,
        ''
    )

    return { id, params: start ? `start=${start}` : undefined }
}

function YoutubePoster({
    id,
    params,
    title,
}: {
    id: string
    params?: string | undefined
    title: string
}) {
    const [isPlaying, setIsPlaying] = useState(false)

    if (isPlaying) {
        return (
            <iframe
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
                ref={focusOnMount}
                referrerPolicy="strict-origin-when-cross-origin"
                src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1${params ? `&${params}` : ''}`}
                title={title}
            />
        )
    }

    return (
        <Button
            aria-label={`Play ${title}`}
            className="group relative block h-full w-full cursor-pointer"
            onPress={() => {
                setIsPlaying(true)
            }}>
            <img
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                src={`https://i.ytimg.com/vi_webp/${id}/hqdefault.webp`}
            />
            <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-12 w-16 items-center justify-center rounded-2xl bg-black/70 text-white transition-colors group-hover:bg-[#f00] group-data-[focus-visible]:bg-[#f00]">
                    <Play className="h-6 w-6 fill-current" />
                </span>
            </span>
        </Button>
    )
}
