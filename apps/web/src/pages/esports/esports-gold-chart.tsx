import { Suspense, lazy, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ErrorMessage } from '@/components/error-message.tsx'
import { esportsQueries } from '@/features/esports/esports.queries.ts'
import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'

import type { EsportsChartMode } from './esports.types.ts'
import { Skeleton } from '@heroui/react'

interface EsportsGoldChartProps {
    isBlueLeft: boolean
    blueCode: string
    redCode: string
    gameId: string
}

// Recharts only loads once a finished game's chart is actually shown.
const EsportsLeadChart = lazy(() => import('./esports-lead-chart.tsx').then((m) => ({ default: m.EsportsLeadChart })))

const CHART_MODES: { id: EsportsChartMode; label: string }[] = [
    { id: 'gold', label: 'Gold lead' },
    { id: 'win', label: 'Win chance' },
]

// The header's left team sits above the line, matching the objectives panel.
export function EsportsGoldChart({ isBlueLeft, blueCode, redCode, gameId }: EsportsGoldChartProps) {
    const [mode, setMode] = useState<EsportsChartMode>('gold')

    const { data: points, isLoading, isLoadingError, refetch } = useQuery(esportsQueries.timeline(gameId))

    const hasWinChance = useMemo(() => !!points?.length && points.every((point) => typeof point.blueWinProbability === 'number'), [points])
    const showWin = mode === 'win' && hasWinChance

    const plot = useMemo(() => {
        if (!points) return null
        const sign = isBlueLeft ? 1 : -1
        const [topCode, bottomCode] = isBlueLeft ? [blueCode, redCode] : [redCode, blueCode]
        if (showWin) {
            return {
                maxAbs: 50,
                topCode,
                bottomCode,
                topLabel: `${topCode} 100%`,
                bottomLabel: `${bottomCode} 100%`,
                values: points.map((point) => ({
                    minute: point.minute,
                    value: sign * ((point.blueWinProbability ?? 0.5) - 0.5) * 100,
                    point,
                })),
            }
        }
        const maxLead = Math.max(1000, ...points.map((point) => Math.abs(point.blue - point.red)))
        return {
            maxAbs: maxLead,
            topCode,
            bottomCode,
            topLabel: `${topCode} +${formatNumber(maxLead)}`,
            bottomLabel: `${bottomCode} +${formatNumber(maxLead)}`,
            values: points.map((point) => ({ minute: point.minute, value: sign * (point.blue - point.red), point })),
        }
    }, [points, showWin, isBlueLeft, blueCode, redCode])

    if (isLoading) return <Skeleton animationType="pulse" className="h-48 rounded-2xl bg-pb-graymid" />
    if (isLoadingError) {
        return (
            <ErrorMessage
                message="Failed to load the gold chart."
                onRetry={() => void refetch()}
                className="rounded-2xl border border-white/5 bg-pb-graymid py-8"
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
                {hasWinChance && (
                    <div className="flex rounded-lg bg-pb-graydark p-0.5">
                        {CHART_MODES.map((option) => (
                            <button
                                key={option.id}
                                type="button"
                                aria-pressed={mode === option.id}
                                className={cn(
                                    'rounded-md px-2.5 py-1 text-2xs font-bold transition-colors',
                                    mode === option.id ? 'bg-pb-graylight text-white' : 'text-white/50 hover:text-white',
                                )}
                                onClick={() => setMode(option.id)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <Suspense fallback={<Skeleton animationType="pulse" className="h-50 rounded-xl bg-pb-graydark/60" />}>
                <EsportsLeadChart
                    isBlueTop={isBlueLeft}
                    mode={showWin ? 'win' : 'gold'}
                    maxAbs={plot.maxAbs}
                    bottomCode={plot.bottomCode}
                    topCode={plot.topCode}
                    bottomLabel={plot.bottomLabel}
                    topLabel={plot.topLabel}
                    values={plot.values}
                />
            </Suspense>
        </div>
    )
}
