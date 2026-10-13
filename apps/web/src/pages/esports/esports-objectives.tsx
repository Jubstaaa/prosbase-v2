import { Icon } from '@/components/icons.tsx'
import { cn, formatNumber } from '@/lib/utils.ts'

import { DRAGON_ALIASES, DRAGON_LABELS } from './esports.constants.ts'
import type { EsportsDragonIconProps, EsportsObjectivesProps } from './esports.types.ts'

const SIDE_STYLES = {
    blue: { text: 'text-blue-400', bar: 'bg-pb-blue', chip: 'bg-pb-blue/15 text-blue-300' },
    red: { text: 'text-red-400', bar: 'bg-pb-red', chip: 'bg-pb-red/15 text-red-300' },
}

// The in-game minimap glyphs, one per dragon type.
function DragonIcon({ dragon, className }: EsportsDragonIconProps) {
    const type = DRAGON_ALIASES[dragon.toLowerCase()] ?? dragon.toLowerCase()
    const label = DRAGON_LABELS[type] ?? dragon
    if (!DRAGON_LABELS[type]) return <span className={cn('rounded-full px-2 py-0.5', className)}>{label}</span>
    return (
        <span title={label} className={cn('flex h-7 w-7 items-center justify-center rounded-full', className)}>
            <img src={`https://raw.communitydragon.org/latest/game/assets/ux/minimap/icons/dragon_${type}.png`} alt={label} className="h-5 w-5" loading="lazy" />
        </span>
    )
}

// Sides follow the match header, so the team on the left keeps its spot when it swaps to red.
export function EsportsObjectives({ isBlueLeft, blueWinProbability, blueCode, redCode, blue, red }: EsportsObjectivesProps) {
    const blueSide = { ...SIDE_STYLES.blue, code: blueCode, data: blue, winProbability: blueWinProbability }
    const redSide = { ...SIDE_STYLES.red, code: redCode, data: red, winProbability: blueWinProbability === null ? null : 1 - blueWinProbability }
    const [left, right] = isBlueLeft ? [blueSide, redSide] : [redSide, blueSide]
    const totalGold = Math.max(1, blue.gold + red.gold)
    const lead = left.data.gold - right.data.gold
    const stats = [
        { icon: 'score', label: 'Kills', left: left.data.kills, right: right.data.kills },
        { icon: 'tower', label: 'Towers', left: left.data.towers, right: right.data.towers },
        { icon: 'dragon', label: 'Dragons', left: left.data.dragons.length, right: right.data.dragons.length },
        { icon: 'baron', label: 'Barons', left: left.data.barons, right: right.data.barons },
        { icon: 'inhibitor', label: 'Inhibitors', left: left.data.inhibitors, right: right.data.inhibitors },
    ]

    return (
        <div className="flex flex-col gap-5 rounded-2xl border border-white/5 bg-pb-graymid p-5 lg:p-6">
            <div className="flex flex-col gap-2">
                <div className="flex items-end justify-between text-sm font-black tabular-nums">
                    <span className={left.text}>{formatNumber(left.data.gold)}</span>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-white/40">
                        <Icon type="gold" className="h-3.5 w-3.5" />
                        {lead === 0 ? 'Even' : `${(lead > 0 ? left : right).code} +${formatNumber(Math.abs(lead))}`}
                    </span>
                    <span className={right.text}>{formatNumber(right.data.gold)}</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-pb-graylight">
                    <div className={cn('h-full transition-[width] duration-700', left.bar)} style={{ width: `${(left.data.gold / totalGold) * 100}%` }} />
                    <div className={cn('h-full flex-1', right.bar)} />
                </div>
            </div>

            {left.winProbability !== null && (
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-3 text-xs font-black tabular-nums">
                        <span className={cn('w-16 whitespace-nowrap', left.text)}>{left.code} {Math.round(left.winProbability * 100)}%</span>
                        <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-pb-graylight">
                            <div className={cn('h-full opacity-70 transition-[width] duration-700', left.bar)} style={{ width: `${left.winProbability * 100}%` }} />
                            <div className={cn('h-full flex-1 opacity-70', right.bar)} />
                        </div>
                        <span className={cn('w-16 whitespace-nowrap text-right', right.text)}>{100 - Math.round(left.winProbability * 100)}% {right.code}</span>
                    </div>
                    <span className="text-center text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Win probability · estimate</span>
                </div>
            )}

            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {stats.map((stat) => (
                    <div key={stat.label} className="flex flex-col items-center gap-1.5 rounded-xl bg-pb-graydark/70 px-1 py-3">
                        <Icon type={stat.icon} className="h-4 w-4 text-white/40" aria-label={stat.label} />
                        <span className="whitespace-nowrap text-xs font-black tabular-nums sm:text-sm">
                            <span className={left.text}>{stat.left}</span>
                            <span className="px-0.5 text-white/20 sm:px-1">–</span>
                            <span className={right.text}>{stat.right}</span>
                        </span>
                    </div>
                ))}
            </div>

            {(blue.dragons.length > 0 || red.dragons.length > 0) && (
                <div className="flex flex-wrap justify-between gap-2 text-[11px] font-semibold">
                    {[left, right].map((side, sideIndex) => (
                        <div key={sideIndex} className={cn('flex flex-wrap gap-1.5', sideIndex === 1 && 'justify-end')}>
                            {side.data.dragons.map((dragon, index) => (
                                <DragonIcon key={index} dragon={dragon} className={side.chip} />
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
