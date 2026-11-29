import type { EsportsGoldPoint } from '@prosbase/shared/esports'

import { useId, useMemo } from 'react'
import {
    Area,
    AreaChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts'

import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'

import type { EsportsChartMode } from '../../features/esports/esports.types.ts'

interface EsportsLeadChartProps {
    bottomCode: string
    bottomLabel: string
    isBlueTop: boolean
    maxAbs: number
    mode: EsportsChartMode
    topCode: string
    topLabel: string
    values: EsportsLeadValue[]
}

interface EsportsLeadTooltipProps {
    bottomCode: string
    isBlueTop: boolean
    topCode: string
    value: EsportsLeadValue
}

interface EsportsLeadValue {
    minute: number
    point: EsportsGoldPoint
    value: number
}

const BLUE = 'var(--color-pb-blue)'
const RED = 'var(--color-pb-red)'

export function EsportsLeadChart({
    bottomCode,
    bottomLabel,
    isBlueTop,
    maxAbs,
    mode,
    topCode,
    topLabel,
    values,
}: EsportsLeadChartProps) {
    const gradientId = useId()

    const chart = useMemo(() => chartGeometry(values), [values])

    return (
        <div className="flex flex-col gap-2">
            <div
                aria-label={`${mode === 'win' ? 'Win probability' : 'Gold lead'} over time, ${topCode} above the line and ${bottomCode} below`}
                className="relative h-44"
                role="img">
                <ResponsiveContainer height="100%" width="100%">
                    <AreaChart
                        data={values}
                        margin={{ bottom: 4, left: 0, right: 0, top: 4 }}>
                        <defs>
                            <linearGradient
                                id={gradientId}
                                x1="0"
                                x2="0"
                                y1="0"
                                y2="1">
                                <stop
                                    offset={chart.splitOffset}
                                    stopColor={isBlueTop ? BLUE : RED}
                                    stopOpacity={0.3}
                                />
                                <stop
                                    offset={chart.splitOffset}
                                    stopColor={isBlueTop ? RED : BLUE}
                                    stopOpacity={0.3}
                                />
                            </linearGradient>
                        </defs>
                        <XAxis
                            dataKey="minute"
                            domain={[0, chart.lastMinute]}
                            hide
                            type="number"
                        />
                        <YAxis domain={[-maxAbs, maxAbs]} hide />
                        <ReferenceLine
                            stroke="rgba(255,255,255,0.1)"
                            strokeDasharray="4 4"
                            y={0}
                        />
                        <Tooltip
                            content={({ active, payload }) => {
                                if (!active || !payload[0]) return null
                                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- recharts types a tooltip entry's datum as any; it is one of the values this chart was given
                                const value: EsportsLeadValue =
                                    payload[0].payload
                                return (
                                    <LeadTooltip
                                        bottomCode={bottomCode}
                                        isBlueTop={isBlueTop}
                                        topCode={topCode}
                                        value={value}
                                    />
                                )
                            }}
                            cursor={{
                                stroke: 'rgba(255,255,255,0.25)',
                                strokeWidth: 1,
                            }}
                            isAnimationActive={false}
                        />
                        <Area
                            activeDot={{ fill: '#fff', r: 4, stroke: 'none' }}
                            baseValue={0}
                            dataKey="value"
                            fill={`url(#${gradientId})`}
                            isAnimationActive={false}
                            stroke="rgba(255,255,255,0.7)"
                            strokeWidth={2}
                            type="linear"
                        />
                    </AreaChart>
                </ResponsiveContainer>
                <CornerLabels
                    bottomLabel={bottomLabel}
                    isBlueTop={isBlueTop}
                    topLabel={topLabel}
                />
            </div>
            <TimeTicks lastMinute={chart.lastMinute} ticks={chart.ticks} />
        </div>
    )
}

function chartGeometry(values: EsportsLeadValue[]) {
    const highest = Math.max(0, ...values.map(value => value.value))
    const lowest = Math.min(0, ...values.map(value => value.value))
    const lastMinute = values.at(-1)?.minute ?? 1
    return {
        lastMinute,
        splitOffset: highest === lowest ? 0.5 : highest / (highest - lowest),
        ticks: Array.from(
            { length: Math.floor(lastMinute / 10) + 1 },
            (_, i) => i * 10
        ),
    }
}

function CornerLabels({
    bottomLabel,
    isBlueTop,
    topLabel,
}: {
    bottomLabel: string
    isBlueTop: boolean
    topLabel: string
}) {
    return (
        <>
            <span
                className={cn(
                    'pointer-events-none absolute left-2 top-1 text-2xs font-bold',
                    isBlueTop ? 'text-blue-300' : 'text-red-300'
                )}>
                {topLabel}
            </span>
            <span
                className={cn(
                    'pointer-events-none absolute bottom-1 left-2 text-2xs font-bold',
                    isBlueTop ? 'text-red-300' : 'text-blue-300'
                )}>
                {bottomLabel}
            </span>
        </>
    )
}

function LeadTooltip({
    bottomCode,
    isBlueTop,
    topCode,
    value,
}: EsportsLeadTooltipProps) {
    const { point } = value
    const [topGold, bottomGold] = isBlueTop
        ? [point.blue, point.red]
        : [point.red, point.blue]
    const lead = topGold - bottomGold
    const topWin =
        point.blueWinProbability === undefined
            ? null
            : isBlueTop
              ? point.blueWinProbability
              : 1 - point.blueWinProbability
    const stats =
        point.stats &&
        (isBlueTop
            ? ([point.stats.blue, point.stats.red] as const)
            : ([point.stats.red, point.stats.blue] as const))
    const [topText, bottomText] = isBlueTop
        ? ['text-blue-400', 'text-red-400']
        : ['text-red-400', 'text-blue-400']
    const rows = stats
        ? [
              {
                  bottom: formatNumber(bottomGold),
                  label: 'Gold',
                  top: formatNumber(topGold),
              },
              { bottom: stats[1].kills, label: 'Kills', top: stats[0].kills },
              {
                  bottom: stats[1].towers,
                  label: 'Towers',
                  top: stats[0].towers,
              },
              {
                  bottom: stats[1].dragons,
                  label: 'Dragons',
                  top: stats[0].dragons,
              },
          ]
        : [
              {
                  bottom: formatNumber(bottomGold),
                  label: 'Gold',
                  top: formatNumber(topGold),
              },
          ]

    return (
        <div className="flex min-w-40 flex-col gap-2 rounded-xl border border-white/10 bg-pb-graydark/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur">
            <div className="flex items-center justify-between gap-4 font-black">
                <span className="text-white/50">
                    {Math.round(value.minute)}m
                </span>
                <span
                    className={
                        lead === 0
                            ? 'text-white/60'
                            : lead > 0
                              ? topText
                              : bottomText
                    }>
                    {lead === 0
                        ? 'Even'
                        : `${lead > 0 ? topCode : bottomCode} +${formatNumber(Math.abs(lead))}`}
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
                {rows.map(row => (
                    <div className="contents" key={row.label}>
                        <span className="text-white/50">{row.label}</span>
                        <span className={cn('text-right font-bold', topText)}>
                            {row.top}
                        </span>
                        <span
                            className={cn('text-right font-bold', bottomText)}>
                            {row.bottom}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    )
}

function TimeTicks({
    lastMinute,
    ticks,
}: {
    lastMinute: number
    ticks: number[]
}) {
    return (
        <div className="relative h-4 text-2xs font-semibold text-white/50">
            {ticks.map(minute => (
                <span
                    className="absolute -translate-x-1/2 first:translate-x-0"
                    key={minute}
                    style={{
                        left: `${(minute / lastMinute) * 100}%`,
                    }}>
                    {minute}m
                </span>
            ))}
        </div>
    )
}
