import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { formatNumber } from '@/lib/utils.ts'

import type { EsportsGoldChartPlotProps, EsportsGoldChartProps } from './esports.types.ts'

const WIDTH = 600
const HEIGHT = 180

// Shapes stretch with the card while every label is HTML on top, so text keeps its size
// on any screen width instead of scaling with the SVG.
function GoldChartPlot({ points }: EsportsGoldChartPlotProps) {
    const chart = useMemo(() => {
        const lastMinute = points.at(-1)?.minute ?? 1
        const maxLead = Math.max(1000, ...points.map((point) => Math.abs(point.blue - point.red)))
        const x = (minute: number) => (minute / lastMinute) * WIDTH
        const y = (lead: number) => HEIGHT / 2 - (lead / maxLead) * (HEIGHT / 2)
        const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.minute).toFixed(1)},${y(point.blue - point.red).toFixed(1)}`).join(' ')
        const area = `${line} L${x(lastMinute).toFixed(1)},${HEIGHT / 2} L0,${HEIGHT / 2} Z`
        const ticks = Array.from({ length: Math.floor(lastMinute / 10) + 1 }, (_, i) => i * 10)
        return { line, area, ticks, maxLead, lastMinute }
    }, [points])

    return (
        <div className="flex flex-col gap-2">
            <div className="relative h-44">
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Gold lead over time, blue side above the line and red side below">
                    <defs>
                        <clipPath id="esports-gold-above">
                            <rect x="0" y="0" width={WIDTH} height={HEIGHT / 2} />
                        </clipPath>
                        <clipPath id="esports-gold-below">
                            <rect x="0" y={HEIGHT / 2} width={WIDTH} height={HEIGHT / 2} />
                        </clipPath>
                    </defs>
                    <line x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} className="stroke-white/10" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    <path d={chart.area} clipPath="url(#esports-gold-above)" className="fill-pb-blue/25" />
                    <path d={chart.area} clipPath="url(#esports-gold-below)" className="fill-pb-red/25" />
                    <path d={chart.line} fill="none" className="stroke-white/70" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <span className="absolute left-2 top-1 text-[11px] font-bold text-blue-300">+{formatNumber(chart.maxLead)}</span>
                <span className="absolute bottom-1 left-2 text-[11px] font-bold text-red-300">+{formatNumber(chart.maxLead)}</span>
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

export function EsportsGoldChart({ gameId }: EsportsGoldChartProps) {
    const { data: points, isLoading } = useQuery({
        queryKey: ['esports-timeline', gameId],
        queryFn: () => api.esportsTimeline(gameId),
        staleTime: Infinity,
    })

    if (isLoading) return <div className="h-48 animate-pulse rounded-2xl bg-pb-graymid" />
    if (!points || points.length < 3) return null

    return (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-pb-graymid p-5 lg:p-6">
            <h3 className="text-xs font-black uppercase tracking-[0.15em] text-white/40">Gold lead</h3>
            <GoldChartPlot points={points} />
        </div>
    )
}
