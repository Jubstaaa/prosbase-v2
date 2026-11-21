import { useId, useMemo } from 'react'
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'

import type { EsportsChartMode } from './esports.types.ts'
import type { EsportsGoldPoint } from '@prosbase/shared'

interface EsportsLeadValue {
    minute: number
    value: number
    point: EsportsGoldPoint
}

interface EsportsLeadChartProps {
    isBlueTop: boolean
    mode: EsportsChartMode
    maxAbs: number
    bottomCode: string
    topCode: string
    bottomLabel: string
    topLabel: string
    values: EsportsLeadValue[]
}

interface EsportsLeadTooltipProps {
    isBlueTop: boolean
    bottomCode: string
    topCode: string
    value: EsportsLeadValue
}

const BLUE = 'var(--color-pb-blue)'
const RED = 'var(--color-pb-red)'

function LeadTooltip({ isBlueTop, bottomCode, topCode, value }: EsportsLeadTooltipProps) {
    const { point } = value
    const [topGold, bottomGold] = isBlueTop ? [point.blue, point.red] : [point.red, point.blue]
    const lead = topGold - bottomGold
    const topWin = point.blueWinProbability === undefined ? null : isBlueTop ? point.blueWinProbability : 1 - point.blueWinProbability
    const stats =
        point.stats && (isBlueTop ? ([point.stats.blue, point.stats.red] as const) : ([point.stats.red, point.stats.blue] as const))
    const [topText, bottomText] = isBlueTop ? ['text-blue-400', 'text-red-400'] : ['text-red-400', 'text-blue-400']
    const rows = stats
        ? [
              { label: 'Gold', top: formatNumber(topGold), bottom: formatNumber(bottomGold) },
              { label: 'Kills', top: stats[0].kills, bottom: stats[1].kills },
              { label: 'Towers', top: stats[0].towers, bottom: stats[1].towers },
              { label: 'Dragons', top: stats[0].dragons, bottom: stats[1].dragons },
          ]
        : [{ label: 'Gold', top: formatNumber(topGold), bottom: formatNumber(bottomGold) }]

    return (
        <div className="flex min-w-40 flex-col gap-2 rounded-xl border border-white/10 bg-pb-graydark/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur">
            <div className="flex items-center justify-between gap-4 font-black">
                <span className="text-white/50">{Math.round(value.minute)}m</span>
                <span className={lead === 0 ? 'text-white/60' : lead > 0 ? topText : bottomText}>
                    {lead === 0 ? 'Even' : `${lead > 0 ? topCode : bottomCode} +${formatNumber(Math.abs(lead))}`}
                </span>
            </div>
            {topWin !== null && (
                <div className="flex items-center justify-between gap-4 font-bold tabular-nums">
                    <span className={topText}>
                        {topCode} {Math.round(topWin * 100)}%
                    </span>
                    <span className={bottomText}>
                        {100 - Math.round(topWin * 100)}% {bottomCode}
                    </span>
                </div>
            )}
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-0.5 border-t border-white/5 pt-2 tabular-nums">
                {rows.map((row) => (
                    <div key={row.label} className="contents">
                        <span className="text-white/50">{row.label}</span>
                        <span className={cn('text-right font-bold', topText)}>{row.top}</span>
                        <span className={cn('text-right font-bold', bottomText)}>{row.bottom}</span>
                    </div>
                ))}
            </div>
        </div>
    )
}

// The fill switches color where the curve crosses zero, so each team owns its side of the line.
export function EsportsLeadChart({ isBlueTop, mode, maxAbs, bottomCode, topCode, bottomLabel, topLabel, values }: EsportsLeadChartProps) {
    const gradientId = useId()

    const chart = useMemo(() => {
        const highest = Math.max(0, ...values.map((value) => value.value))
        const lowest = Math.min(0, ...values.map((value) => value.value))
        const lastMinute = values.at(-1)?.minute ?? 1
        return {
            splitOffset: highest === lowest ? 0.5 : highest / (highest - lowest),
            ticks: Array.from({ length: Math.floor(lastMinute / 10) + 1 }, (_, i) => i * 10),
            lastMinute,
        }
    }, [values])

    return (
        <div className="flex flex-col gap-2">
            <div
                className="relative h-44"
                aria-label={`${mode === 'win' ? 'Win probability' : 'Gold lead'} over time, ${topCode} above the line and ${bottomCode} below`}
                role="img"
            >
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={values} margin={{ top: 4, right: 0, bottom: 4, left: 0 }}>
                        <defs>
                            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset={chart.splitOffset} stopColor={isBlueTop ? BLUE : RED} stopOpacity={0.3} />
                                <stop offset={chart.splitOffset} stopColor={isBlueTop ? RED : BLUE} stopOpacity={0.3} />
                            </linearGradient>
                        </defs>
                        <XAxis dataKey="minute" type="number" domain={[0, chart.lastMinute]} hide />
                        <YAxis domain={[-maxAbs, maxAbs]} hide />
                        <ReferenceLine y={0} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
                        <Tooltip
                            cursor={{ stroke: 'rgba(255,255,255,0.25)', strokeWidth: 1 }}
                            isAnimationActive={false}
                            content={({ active, payload }) => {
                                if (!active || !payload?.[0]) return null
                                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- recharts types a tooltip entry's datum as any; it is one of the values this chart was given
                                const value: EsportsLeadValue = payload[0].payload
                                return <LeadTooltip isBlueTop={isBlueTop} bottomCode={bottomCode} topCode={topCode} value={value} />
                            }}
                        />
                        <Area
                            type="linear"
                            dataKey="value"
                            baseValue={0}
                            stroke="rgba(255,255,255,0.7)"
                            strokeWidth={2}
                            fill={`url(#${gradientId})`}
                            activeDot={{ r: 4, fill: '#fff', stroke: 'none' }}
                            isAnimationActive={false}
                        />
                    </AreaChart>
                </ResponsiveContainer>
                <span
                    className={cn(
                        'pointer-events-none absolute left-2 top-1 text-2xs font-bold',
                        isBlueTop ? 'text-blue-300' : 'text-red-300',
                    )}
                >
                    {topLabel}
                </span>
                <span
                    className={cn(
                        'pointer-events-none absolute bottom-1 left-2 text-2xs font-bold',
                        isBlueTop ? 'text-red-300' : 'text-blue-300',
                    )}
                >
                    {bottomLabel}
                </span>
            </div>
            <div className="relative h-4 text-2xs font-semibold text-white/50">
                {chart.ticks.map((minute) => (
                    <span
                        key={minute}
                        className="absolute -translate-x-1/2 first:translate-x-0"
                        style={{ left: `${(minute / chart.lastMinute) * 100}%` }}
                    >
                        {minute}m
                    </span>
                ))}
            </div>
        </div>
    )
}
