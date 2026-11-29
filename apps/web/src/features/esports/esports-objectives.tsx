import type { EsportsSide } from '@prosbase/shared/esports'

import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { cn } from '@/lib/cn.ts'
import { formatNumber } from '@/lib/format.ts'

import { DragonIcon } from './esports-dragon-icon.tsx'

interface EsportsObjectivesProps {
    blue: EsportsSide
    blueCode: string
    blueWinProbability: null | number
    isBlueLeft: boolean
    red: EsportsSide
    redCode: string
}

interface ObjectivesSide {
    bar: string
    chip: string
    code: string
    data: EsportsSide
    text: string
    winProbability: null | number
}

const SIDE_STYLES = {
    blue: {
        bar: 'bg-pb-blue',
        chip: 'bg-pb-blue/15 text-blue-300',
        text: 'text-blue-400',
    },
    red: {
        bar: 'bg-pb-red',
        chip: 'bg-pb-red/15 text-red-300',
        text: 'text-red-400',
    },
}

export function EsportsObjectives({
    blue,
    blueCode,
    blueWinProbability,
    isBlueLeft,
    red,
    redCode,
}: EsportsObjectivesProps) {
    const blueSide = {
        ...SIDE_STYLES.blue,
        code: blueCode,
        data: blue,
        winProbability: blueWinProbability,
    }
    const redSide = {
        ...SIDE_STYLES.red,
        code: redCode,
        data: red,
        winProbability:
            blueWinProbability === null ? null : 1 - blueWinProbability,
    }
    const [left, right] = isBlueLeft ? [blueSide, redSide] : [redSide, blueSide]
    const totalGold = Math.max(1, blue.gold + red.gold)
    return (
        <div className="flex flex-col gap-5 rounded-2xl border border-white/5 bg-pb-graymid p-5 lg:p-6">
            <GoldComparison left={left} right={right} totalGold={totalGold} />

            <WinProbability left={left} right={right} />

            <StatGrid left={left} right={right} />

            {(blue.dragons.length > 0 || red.dragons.length > 0) && (
                <DragonRows left={left} right={right} />
            )}
        </div>
    )
}

function DragonRows({
    left,
    right,
}: {
    left: ObjectivesSide
    right: ObjectivesSide
}) {
    return (
        <div className="flex flex-wrap justify-between gap-2 text-2xs font-semibold">
            {[left, right].map((side, sideIndex) => (
                <div
                    className={cn(
                        'flex flex-wrap gap-1.5',
                        sideIndex === 1 && 'justify-end'
                    )}
                    key={sideIndex}>
                    {side.data.dragons.map((dragon, index) => (
                        <DragonIcon
                            className={side.chip}
                            dragon={dragon}
                            key={index}
                        />
                    ))}
                </div>
            ))}
        </div>
    )
}

function GoldComparison({
    left,
    right,
    totalGold,
}: {
    left: ObjectivesSide
    right: ObjectivesSide
    totalGold: number
}) {
    const lead = left.data.gold - right.data.gold

    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-end justify-between text-sm font-black tabular-nums">
                <span className={left.text}>
                    {formatNumber(left.data.gold)}
                </span>
                <span className="flex items-center gap-1.5 text-xs font-bold text-white/50">
                    <Icon className="h-3.5 w-3.5" type="gold" />
                    {lead === 0
                        ? 'Even'
                        : `${(lead > 0 ? left : right).code} +${formatNumber(Math.abs(lead))}`}
                </span>
                <span className={right.text}>
                    {formatNumber(right.data.gold)}
                </span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-pb-graylight">
                <div
                    className={cn(
                        'h-full transition-[width] duration-700',
                        left.bar
                    )}
                    style={{
                        width: `${(left.data.gold / totalGold) * 100}%`,
                    }}
                />
                <div className={cn('h-full flex-1', right.bar)} />
            </div>
        </div>
    )
}

function StatGrid({
    left,
    right,
}: {
    left: ObjectivesSide
    right: ObjectivesSide
}) {
    const stats: {
        icon: IconType
        label: string
        left: number
        right: number
    }[] = [
        {
            icon: 'score',
            label: 'Kills',
            left: left.data.kills,
            right: right.data.kills,
        },
        {
            icon: 'tower',
            label: 'Towers',
            left: left.data.towers,
            right: right.data.towers,
        },
        {
            icon: 'dragon',
            label: 'Dragons',
            left: left.data.dragons.length,
            right: right.data.dragons.length,
        },
        {
            icon: 'baron',
            label: 'Barons',
            left: left.data.barons,
            right: right.data.barons,
        },
        {
            icon: 'inhibitor',
            label: 'Inhibitors',
            left: left.data.inhibitors,
            right: right.data.inhibitors,
        },
    ]

    return (
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {stats.map(stat => (
                <div
                    className="flex flex-col items-center gap-1.5 rounded-xl bg-pb-graydark/70 px-1 py-3"
                    key={stat.label}>
                    <Icon
                        aria-label={stat.label}
                        className="h-4 w-4 text-white/40"
                        type={stat.icon}
                    />
                    <span className="whitespace-nowrap text-xs font-black tabular-nums sm:text-sm">
                        <span className={left.text}>{stat.left}</span>
                        <span className="px-0.5 text-white/50 sm:px-1">–</span>
                        <span className={right.text}>{stat.right}</span>
                    </span>
                </div>
            ))}
        </div>
    )
}

function WinProbability({
    left,
    right,
}: {
    left: ObjectivesSide
    right: ObjectivesSide
}) {
    if (left.winProbability === null) return null

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3 text-xs font-black tabular-nums">
                <span className={cn('w-16 whitespace-nowrap', left.text)}>
                    {left.code} {Math.round(left.winProbability * 100)}%
                </span>
                <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-pb-graylight">
                    <div
                        className={cn(
                            'h-full opacity-70 transition-[width] duration-700',
                            left.bar
                        )}
                        style={{
                            width: `${left.winProbability * 100}%`,
                        }}
                    />
                    <div
                        className={cn('h-full flex-1 opacity-70', right.bar)}
                    />
                </div>
                <span
                    className={cn(
                        'w-16 whitespace-nowrap text-right',
                        right.text
                    )}>
                    {100 - Math.round(left.winProbability * 100)}% {right.code}
                </span>
            </div>
            <span className="text-center text-3xs font-bold uppercase tracking-[0.2em] text-white/50">
                Win probability · estimate
            </span>
        </div>
    )
}
