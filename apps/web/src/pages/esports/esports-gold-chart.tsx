import type { EsportsGoldPoint } from '@prosbase/shared/esports'

import { Skeleton } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useMemo, useState } from 'react'

import type { EsportsChartMode } from '@/features/esports/esports.types.ts'

import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { esportsQueries } from '@/features/esports/esports.queries.ts'
import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'

interface EsportsGoldChartProps {
    blueCode: string
    gameId: string
    isBlueLeft: boolean
    redCode: string
}

const EsportsLeadChart = lazy(() =>
    import('./esports-lead-chart.tsx').then(m => ({
        default: m.EsportsLeadChart,
    }))
)

const CHART_MODES: { id: EsportsChartMode; label: string }[] = [
    { id: 'gold', label: 'Gold lead' },
    { id: 'win', label: 'Win chance' },
]

interface PlotOptions {
    blueCode: string
    isBlueLeft: boolean
    redCode: string
    showWin: boolean
}

export function EsportsGoldChart({
    blueCode,
    gameId,
    isBlueLeft,
    redCode,
}: EsportsGoldChartProps) {
    const [mode, setMode] = useState<EsportsChartMode>('gold')

    const {
        data: points,
        isLoading,
        isLoadingError,
        refetch,
    } = useQuery(esportsQueries.timeline(gameId))

    const hasWinChance = useMemo(
        () =>
            !!points?.length &&
            points.every(point => typeof point.blueWinProbability === 'number'),
        [points]
    )
    const showWin = mode === 'win' && hasWinChance

    const plot = useMemo(
        () =>
            points
                ? buildPlot(points, { blueCode, isBlueLeft, redCode, showWin })
                : null,
        [points, showWin, isBlueLeft, blueCode, redCode]
    )

    if (isLoading)
        return (
            <Skeleton
                animationType="pulse"
                className="h-48 rounded-2xl bg-pb-graymid"
            />
        )
    if (isLoadingError) {
        return (
            <ErrorMessage
                className="rounded-2xl border border-white/5 bg-pb-graymid py-8"
                message="Failed to load the gold chart."
                onRetry={() => void refetch()}
            />
        )
    }
    if (!points || points.length < 3 || !plot) return null

    return (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-pb-graymid p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-black uppercase tracking-[0.15em] text-white/50">
                    {showWin ? 'Win probability · estimate' : 'Gold lead'}
                </h3>
                {hasWinChance && <ModeToggle mode={mode} onChange={setMode} />}
            </div>
            <Suspense
                fallback={
                    <Skeleton
                        animationType="pulse"
                        className="h-50 rounded-xl bg-pb-graydark/60"
                    />
                }>
                <EsportsLeadChart
                    bottomCode={plot.bottomCode}
                    bottomLabel={plot.bottomLabel}
                    isBlueTop={isBlueLeft}
                    maxAbs={plot.maxAbs}
                    mode={showWin ? 'win' : 'gold'}
                    topCode={plot.topCode}
                    topLabel={plot.topLabel}
                    values={plot.values}
                />
            </Suspense>
        </div>
    )
}

function buildPlot(
    points: EsportsGoldPoint[],
    { blueCode, isBlueLeft, redCode, showWin }: PlotOptions
) {
    const sign = isBlueLeft ? 1 : -1
    const [topCode, bottomCode] = isBlueLeft
        ? [blueCode, redCode]
        : [redCode, blueCode]
    if (showWin) {
        return {
            bottomCode,
            bottomLabel: `${bottomCode} 100%`,
            maxAbs: 50,
            topCode,
            topLabel: `${topCode} 100%`,
            values: points.map(point => ({
                minute: point.minute,
                point,
                value: sign * ((point.blueWinProbability ?? 0.5) - 0.5) * 100,
            })),
        }
    }
    const maxLead = Math.max(
        1000,
        ...points.map(point => Math.abs(point.blue - point.red))
    )
    return {
        bottomCode,
        bottomLabel: `${bottomCode} +${formatNumber(maxLead)}`,
        maxAbs: maxLead,
        topCode,
        topLabel: `${topCode} +${formatNumber(maxLead)}`,
        values: points.map(point => ({
            minute: point.minute,
            point,
            value: sign * (point.blue - point.red),
        })),
    }
}

function ModeToggle({
    mode,
    onChange,
}: {
    mode: EsportsChartMode
    onChange: (mode: EsportsChartMode) => void
}) {
    return (
        <div className="flex rounded-lg bg-pb-graydark p-0.5">
            {CHART_MODES.map(option => (
                <button
                    aria-pressed={mode === option.id}
                    className={cn(
                        'rounded-md px-2.5 py-1 text-2xs font-bold transition-colors',
                        mode === option.id
                            ? 'bg-pb-graylight text-white'
                            : 'text-white/50 hover:text-white'
                    )}
                    key={option.id}
                    onClick={() => {
                        onChange(option.id)
                    }}
                    type="button">
                    {option.label}
                </button>
            ))}
        </div>
    )
}
