import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'

import { compactGold } from './esports.utils.ts'
import type { EsportsGoldChartPlotProps, EsportsGoldChartProps } from './esports.types.ts'

const WIDTH = 600
const HEIGHT = 180
const PAD_X = 8
const PAD_Y = 12

function GoldChartPlot({ points }: EsportsGoldChartPlotProps) {
    const chart = useMemo(() => {
        const lastMinute = points.at(-1)?.minute ?? 1
        const maxLead = Math.max(1000, ...points.map((point) => Math.abs(point.blue - point.red)))
        const x = (minute: number) => PAD_X + (minute / lastMinute) * (WIDTH - PAD_X * 2)
        const y = (lead: number) => HEIGHT / 2 - (lead / maxLead) * (HEIGHT / 2 - PAD_Y)
        const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.minute).toFixed(1)},${y(point.blue - point.red).toFixed(1)}`).join(' ')
        const area = `${line} L${x(lastMinute).toFixed(1)},${HEIGHT / 2} L${x(0).toFixed(1)},${HEIGHT / 2} Z`
        const ticks = Array.from({ length: Math.floor(lastMinute / 10) + 1 }, (_, i) => i * 10).filter((minute) => minute <= lastMinute)
        return { line, area, ticks, x, maxLead }
    }, [points])

    return (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT + 18}`} className="h-auto w-full" role="img" aria-label="Gold lead over time, blue side above the line and red side below">
            <defs>
                <clipPath id="esports-gold-above">
                    <rect x="0" y="0" width={WIDTH} height={HEIGHT / 2} />
                </clipPath>
                <clipPath id="esports-gold-below">
                    <rect x="0" y={HEIGHT / 2} width={WIDTH} height={HEIGHT / 2} />
                </clipPath>
            </defs>
            <line x1={PAD_X} x2={WIDTH - PAD_X} y1={HEIGHT / 2} y2={HEIGHT / 2} className="stroke-white/10" strokeDasharray="4 4" />
            <path d={chart.area} clipPath="url(#esports-gold-above)" className="fill-pb-blue/25" />
            <path d={chart.area} clipPath="url(#esports-gold-below)" className="fill-pb-red/25" />
            <path d={chart.line} fill="none" className="stroke-white/70" strokeWidth={2} strokeLinejoin="round" />
            <text x={PAD_X} y={PAD_Y + 4} className="fill-blue-300 text-[11px] font-bold">+{compactGold(chart.maxLead)}</text>
            <text x={PAD_X} y={HEIGHT - 4} className="fill-red-300 text-[11px] font-bold">+{compactGold(chart.maxLead)}</text>
            {chart.ticks.map((minute) => (
                <text key={minute} x={chart.x(minute)} y={HEIGHT + 14} textAnchor="middle" className="fill-white/30 text-[11px] font-semibold">
                    {minute}m
                </text>
            ))}
        </svg>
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
