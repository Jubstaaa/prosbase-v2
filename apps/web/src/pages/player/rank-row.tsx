import type { PlayerPeak } from '@prosbase/shared/player'

import { cn } from '@/lib/cn.ts'
import { formatRank, timeAgo, winRate } from '@/lib/format.ts'
import { getRankImage } from '@/lib/images.ts'

import { PlayerPeakContext } from './player-peak-context.tsx'

export function RankRow({
    className,
    createdAt,
    leaguePoints,
    losses,
    opggHref,
    peak,
    rank,
    title,
    updatedAt,
    wins,
}: {
    className?: string | undefined
    createdAt?: null | string | undefined
    leaguePoints: number
    losses?: number | undefined
    opggHref?: string | undefined
    peak?: PlayerPeak | undefined
    rank: null | string
    title: string
    updatedAt?: null | string | undefined
    wins?: number | undefined
}) {
    const totalGames = (wins ?? 0) + (losses ?? 0)
    const timestamp = updatedAt ?? createdAt ?? null

    return (
        <div
            className={cn(
                'grid grid-cols-1 lg:grid-cols-2 justify-center items-center w-full p-4',
                className
            )}>
            <div className="flex gap-6 items-center">
                <img
                    alt={rank ?? 'Unranked'}
                    className="w-[88px] h-[88px] object-contain"
                    referrerPolicy="no-referrer"
                    src={getRankImage(rank)}
                />
                <div className="flex flex-col justify-center items-start gap-1">
                    <span className="flex items-center gap-2 text-xs font-medium text-brand-500 tracking-wide uppercase">
                        {title}
                        {opggHref && (
                            <a
                                className="bg-blue-600 px-2 py-1 leading-none text-pb-white"
                                href={opggHref}
                                rel="noopener noreferrer"
                                target="_blank">
                                OP.GG
                            </a>
                        )}
                    </span>
                    <div className="flex flex-col item-start justify-center text-lg font-bold">
                        {formatRank(rank)}
                        <span className="text-[15px] leading-none">
                            {leaguePoints} LP
                        </span>
                    </div>
                    <PlayerPeakContext peak={peak} />
                </div>
            </div>

            <div className="flex items-center justify-around lg:justify-end gap-3">
                {totalGames > 0 && (
                    <>
                        <div className="flex flex-col justify-center items-center gap-1 text-sm font-bold">
                            <span className="text-brand-500">W/L</span>
                            <span className="opacity-80">
                                {wins}/{losses}
                            </span>
                        </div>
                        <div className="flex flex-col justify-center items-center gap-1 text-sm font-bold">
                            <span className="text-brand-500">WR</span>
                            <span className="opacity-80">
                                {winRate(wins ?? 0, losses ?? 0)}
                            </span>
                        </div>
                    </>
                )}
                {timestamp && (
                    <div className="flex flex-col justify-center items-center gap-1 opacity-50 text-xs font-bold">
                        <span className="font-medium">Updated</span>
                        <span>{timeAgo(timestamp).toUpperCase()}</span>
                    </div>
                )}
            </div>
        </div>
    )
}
