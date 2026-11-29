import { Skeleton } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router'

import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { formatRank } from '@/lib/format.ts'
import { getRankImage } from '@/lib/images.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { usePlayerQuery } from '@/pages/player/use-player.ts'

import { PlayerPeakContext } from './player-peak-context.tsx'

export function PlayerRecordsTab() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    const {
        data: records,
        isLoadingError,
        refetch,
    } = useQuery({ ...playerQueries.records(slug ?? ''), enabled: !!slug })
    const seasons = records?.seasons ?? []

    if (player?.summoners.length === 0)
        return <Navigate replace to={`/player/${slug}`} />

    if (isLoadingError)
        return (
            <ErrorMessage
                message="Failed to load this player's records."
                onRetry={() => void refetch()}
            />
        )

    if (!records) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                        className="rounded-[20px] bg-pb-graymid p-5 border border-white/5"
                        key={idx}>
                        <Skeleton
                            animationType="pulse"
                            className="h-24 rounded-2xl bg-white/5"
                        />
                        <Skeleton
                            animationType="pulse"
                            className="mt-4 h-20 rounded-2xl bg-white/5"
                        />
                    </div>
                ))}
            </div>
        )
    }

    if (seasons.length === 0) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                <h2 className="text-lg font-bold">Records</h2>
                <p className="mt-2 text-sm text-white/50">
                    No archived season records available for this player yet.
                </p>
            </div>
        )
    }

    return (
        <div className="flex flex-col gap-4">
            {seasons.map(season => (
                <div
                    className="flex p-4 lg:p-5 flex-col items-start justify-center gap-4 rounded-[20px] bg-pb-graymid"
                    key={season.seasonId}>
                    <div className="w-full flex items-center justify-between pl-4 lg:pl-0 pr-4 lg:pr-6 rounded-2xl bg-pb-graylight h-24 lg:h-28 overflow-hidden">
                        <div className="flex items-center gap-8">
                            <img
                                alt={season.seasonPeak.rank ?? 'Unranked'}
                                className="w-20 lg:w-52 h-20 lg:h-52"
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                src={getRankImage(season.seasonPeak.rank)}
                            />
                            <div className="flex flex-col items-start justify-center gap-0.5 text-xs lg:text-[13px] font-semibold uppercase text-brand-500 leading-none">
                                {season.seasonName} Season Peak Rank
                                <div className="flex flex-col items-start justify-center gap-0.5 text-lg lg:text-2xl font-bold text-pb-white">
                                    {formatRank(season.seasonPeak.rank)}
                                    <span className="text-sm lg:text-base font-bold opacity-80">
                                        {season.seasonPeak.leaguePoints} LP
                                    </span>
                                </div>
                                <PlayerPeakContext peak={season.seasonPeak} />
                            </div>
                        </div>
                        <span className="hidden lg:block text-5xl font-semibold text-brand-500">
                            {season.seasonName}
                        </span>
                    </div>

                    <div className="flex flex-col lg:flex-row items-start gap-2 w-full">
                        {season.splits.map(split => (
                            <div
                                className="justify-center items-center w-full px-5 py-3 border border-pb-grayhover rounded-2xl hover:bg-pb-graylight"
                                key={split.splitId}>
                                <div className="flex gap-6 items-center w-full">
                                    <img
                                        alt={split.peak.rank ?? 'Unranked'}
                                        className="w-[88px] h-[88px] object-contain"
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        src={getRankImage(split.peak.rank)}
                                    />
                                    <div className="flex flex-col justify-center items-start gap-1">
                                        <span className="flex items-center gap-2 text-xs font-medium text-brand-500 tracking-wide uppercase">
                                            {split.splitName} Peak
                                        </span>
                                        <div className="flex flex-col item-start justify-center text-lg font-bold">
                                            {formatRank(split.peak.rank)}
                                            <span className="text-[15px] leading-none">
                                                {split.peak.leaguePoints} LP
                                            </span>
                                        </div>
                                        <PlayerPeakContext peak={split.peak} />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    )
}
