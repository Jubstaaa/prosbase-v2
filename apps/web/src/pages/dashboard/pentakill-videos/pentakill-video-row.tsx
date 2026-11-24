import { Link } from 'react-router'
import { Button } from '@heroui/react'
import type { AdminApiResult } from '@/lib/api.ts'
import { getChampionIcon, type DdragonChampion } from '@/lib/ddragon.ts'
import { getPlayerImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { extractYoutubeId } from '@/lib/youtube.ts'

export type PentakillVideo = AdminApiResult<'getPentakillVideos'>['data'][number]

interface PentakillVideoRowProps {
    row: PentakillVideo
    index: number
    champion: DdragonChampion | undefined
    isDeleting: boolean
    onEdit: (row: PentakillVideo) => void
    onDelete: (row: PentakillVideo) => void
}

export function PentakillVideoRow({ row, index, champion, isDeleting, onEdit, onDelete }: PentakillVideoRowProps) {
    return (
        <div
            className={`flex items-center min-h-[64px] border-b border-white/5 last:border-0 px-4 ${index % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
        >
            <div className="flex-1 min-w-0 py-3">
                <Link to={`/player/${row.playerSlug}`} className="group flex items-center gap-2.5 min-w-0">
                    <img
                        referrerPolicy="no-referrer"
                        src={getPlayerImage(row.playerPhoto, SMALL_IMAGE_WIDTH)}
                        alt={row.playerRosterName ?? undefined}
                        className="h-9 w-9 flex-shrink-0 rounded-lg bg-[#151515] object-cover"
                    />
                    <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white group-hover:text-brand-500">{row.playerRosterName}</div>
                        <div className="truncate text-xs text-white/45">{row.playerSlug}</div>
                    </div>
                </Link>
            </div>

            <div className="w-[200px] shrink-0 py-3">
                {champion ? (
                    <div className="flex items-center gap-2.5">
                        <img
                            referrerPolicy="no-referrer"
                            src={getChampionIcon(champion.image.full)}
                            alt={champion.name}
                            className="w-8 h-8 rounded-lg object-cover"
                        />
                        <div className="truncate text-sm font-bold">{champion.name}</div>
                    </div>
                ) : (
                    <div className="text-xs text-white/50">#{row.championId}</div>
                )}
            </div>

            <div className="w-[200px] shrink-0 py-3">
                <a
                    href={row.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate text-sm text-brand-500 hover:text-brand-400"
                >
                    {extractYoutubeId(row.url) ?? row.url}
                </a>
            </div>

            <div className="flex w-[160px] shrink-0 gap-2 py-3">
                <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 rounded-xl bg-pb-graymid px-3 text-xs font-semibold text-white"
                    onPress={() => onEdit(row)}
                >
                    Edit
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-semibold text-red-300"
                    isDisabled={isDeleting}
                    onPress={() => onDelete(row)}
                >
                    Delete
                </Button>
            </div>
        </div>
    )
}
