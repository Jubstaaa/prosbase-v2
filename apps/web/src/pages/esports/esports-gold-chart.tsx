import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { cn, formatNumber } from '@/lib/utils.ts'

import type { EsportsChartMode, EsportsGoldChartProps, EsportsLeadChartPlotProps } from './esports.types.ts'

const WIDTH = 600
const HEIGHT = 180

// Shapes stretch with the card while every label is HTML on top, so text keeps its size
// on any screen width instead of scaling with the SVG.
function LeadChartPlot({ isBlueTop, maxAbs, bottomLabel, topLabel, values }: EsportsLeadChartPlotProps) {
    const chart = useMemo(() => {
        const lastMinute = values.at(-1)?.minute ?? 1
        const x = (minute: number) => (minute / lastMinute) * WIDTH
        const y = (lead: number) => HEIGHT / 2 - (lead / maxAbs) * (HEIGHT / 2)
        const line = values.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.minute).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
        const area = `${line} L${x(lastMinute).toFixed(1)},${HEIGHT / 2} L0,${HEIGHT / 2} Z`
        const ticks = Array.from({ length: Math.floor(lastMinute / 10) + 1 }, (_, i) => i * 10)
        return { line, area, ticks, lastMinute }
    }, [values, maxAbs])

    return (
        <div className="flex flex-col gap-2">
            <div className="relative h-44">
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={`Lead over time, ${topLabel.split(' ')[0]} above the line and ${bottomLabel.split(' ')[0]} below`}>
                    <defs>
                        <clipPath id="esports-gold-above">
                            <rect x="0" y="0" width={WIDTH} height={HEIGHT / 2} />
                        </clipPath>
                        <clipPath id="esports-gold-below">
                            <rect x="0" y={HEIGHT / 2} width={WIDTH} height={HEIGHT / 2} />
                        </clipPath>
                    </defs>
                    <line x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} className="stroke-white/10" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    <path d={chart.area} clipPath="url(#esports-gold-above)" className={isBlueTop ? 'fill-pb-blue/25' : 'fill-pb-red/25'} />
                    <path d={chart.area} clipPath="url(#esports-gold-below)" className={isBlueTop ? 'fill-pb-red/25' : 'fill-pb-blue/25'} />
                    <path d={chart.line} fill="none" className="stroke-white/70" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <span className={cn('absolute left-2 top-1 text-[11px] font-bold', isBlueTop ? 'text-blue-300' : 'text-red-300')}>{topLabel}</span>
                <span className={cn('absolute bottom-1 left-2 text-[11px] font-bold', isBlueTop ? 'text-red-300' : 'text-blue-300')}>{bottomLabel}</span>
            </div>
            <div className="relative h-4 text-[11px] font-semibold text-white/30">
                {chart.ticks.map((minute) => (
                    <span key={minute} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: `${(minute / chart.lastMinute) * 100}%` }}>
                        {minute}m
                    </span>
                ))}
            </div>
        </div>
    )
}

const CHART_MODES: { id: EsportsChartMode, label: string }[] = [
    { id: 'gold', label: 'Gold lead' },
    { id: 'win', label: 'Win chance' },
]

// The header's left team sits above the line, matching the objectives panel.
export function EsportsGoldChart({ isBlueLeft, blueCode, redCode, gameId }: EsportsGoldChartProps) {
    const [mode, setMode] = useState<EsportsChartMode>('gold')

    const { data: points, isLoading } = useQuery({
        queryKey: ['esports-timeline', gameId],
        queryFn: () => api.esportsTimeline(gameId),
        staleTime: Infinity,
    })

    const hasWinChance = useMemo(() => !!points?.length && points.every((point) => typeof point.blueWinProbability === 'number'), [points])
    const showWin = mode === 'win' && hasWinChance

    const plot = useMemo(() => {
        if (!points) return null
        const sign = isBlueLeft ? 1 : -1
        const [topCode, bottomCode] = isBlueLeft ? [blueCode, redCode] : [redCode, blueCode]
        if (showWin) {
            return {
                maxAbs: 50,
                topLabel: `${topCode} 100%`,
                bottomLabel: `${bottomCode} 100%`,
                values: points.map((point) => ({ minute: point.minute, value: sign * ((point.blueWinProbability ?? 0.5) - 0.5) * 100 })),
            }
        }
        const maxLead = Math.max(1000, ...points.map((point) => Math.abs(point.blue - point.red)))
        return {
            maxAbs: maxLead,
            topLabel: `${topCode} +${formatNumber(maxLead)}`,
            bottomLabel: `${bottomCode} +${formatNumber(maxLead)}`,
            values: points.map((point) => ({ minute: point.minute, value: sign * (point.blue - point.red) })),
        }
    }, [points, showWin, isBlueLeft, blueCode, redCode])

    if (isLoading) return <div className="h-48 animate-pulse rounded-2xl bg-pb-graymid" />
    if (!points || points.length < 3 || !plot) return null

    return (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-pb-graymid p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-black uppercase tracking-[0.15em] text-white/40">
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
                                    'rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors',
                                    mode === option.id ? 'bg-pb-graylight text-white' : 'text-white/40 hover:text-white',
                                )}
                                onClick={() => setMode(option.id)}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <LeadChartPlot isBlueTop={isBlueLeft} maxAbs={plot.maxAbs} bottomLabel={plot.bottomLabel} topLabel={plot.topLabel} values={plot.values} />
        </div>
    )
}
