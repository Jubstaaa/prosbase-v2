import { Link } from 'react-router'

import type { AdminApiResult } from '@/lib/admin-api.ts'
import type { DdragonChampion } from '@/lib/lol/ddragon.ts'

import { Button } from '@/components/ui/button.tsx'
import { getPlayerImage } from '@/lib/images.ts'
import { extractYoutubeId } from '@/lib/links/youtube.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

export type PentakillVideo =
    AdminApiResult<'getPentakillVideos'>['data'][number]

interface PentakillVideoRowProps {
    champion: DdragonChampion | undefined
    index: number
    isDeleting: boolean
    onDelete: (row: PentakillVideo) => void
    onEdit: (row: PentakillVideo) => void
    row: PentakillVideo
}

export function PentakillVideoRow({
    champion,
    index,
    isDeleting,
    onDelete,
    onEdit,
    row,
}: PentakillVideoRowProps) {
    const ddragon = useDdragon()
    return (
        <div
            className={`flex items-center min-h-[64px] border-b border-white/5 last:border-0 px-4 ${index % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}>
            <div className="flex-1 min-w-0 py-3">
                <Link
                    className="group flex items-center gap-2.5 min-w-0"
                    to={`/player/${row.playerSlug}`}>
                    <img
                        alt={row.playerRosterName ?? undefined}
                        className="h-9 w-9 flex-shrink-0 rounded-lg bg-[#151515] object-cover"
                        referrerPolicy="no-referrer"
                        src={getPlayerImage(row.playerPhoto)}
                    />
                    <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white group-hover:text-brand-500">
                            {row.playerRosterName}
                        </div>
                        <div className="truncate text-xs text-white/45">
                            {row.playerSlug}
                        </div>
                    </div>
                </Link>
            </div>

            <div className="w-[200px] shrink-0 py-3">
                {champion ? (
                    <div className="flex items-center gap-2.5">
                        <img
                            alt={champion.name}
                            className="w-8 h-8 rounded-lg object-cover"
                            referrerPolicy="no-referrer"
                            src={ddragon.champion(champion.image.full)}
                        />
                        <div className="truncate text-sm font-bold">
                            {champion.name}
                        </div>
                    </div>
                ) : (
                    <div className="text-xs text-white/50">
                        #{row.championId}
                    </div>
                )}
            </div>

            <div className="w-[200px] shrink-0 py-3">
                <a
                    className="block truncate text-sm text-brand-500 hover:text-brand-400"
                    href={row.url}
                    rel="noopener noreferrer"
                    target="_blank">
                    {extractYoutubeId(row.url) ?? row.url}
                </a>
            </div>

            <div className="flex w-[160px] shrink-0 gap-2 py-3">
                <Button
                    className="h-9 rounded-xl bg-pb-graymid px-3 text-xs font-semibold text-white"
                    onClick={() => {
                        onEdit(row)
                    }}
                    size="sm"
                    type="button"
                    variant="ghost">
                    Edit
                </Button>
                <Button
                    className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-semibold text-red-300"
                    disabled={isDeleting}
                    onClick={() => {
                        onDelete(row)
                    }}
                    size="sm"
                    type="button"
                    variant="ghost">
                    Delete
                </Button>
            </div>
        </div>
    )
}
