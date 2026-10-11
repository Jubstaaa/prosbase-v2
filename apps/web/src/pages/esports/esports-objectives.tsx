import { Icon } from '@/components/icons.tsx'
import { formatNumber } from '@/lib/utils.ts'

import { DRAGON_LABELS } from './esports.constants.ts'
import type { EsportsObjectivesProps } from './esports.types.ts'

export function EsportsObjectives({ blueWinProbability, blue, red }: EsportsObjectivesProps) {
    const totalGold = Math.max(1, blue.gold + red.gold)
    const lead = blue.gold - red.gold
    const stats = [
        { icon: 'score', label: 'Kills', blue: blue.kills, red: red.kills },
        { icon: 'tower', label: 'Towers', blue: blue.towers, red: red.towers },
        { icon: 'dragon', label: 'Dragons', blue: blue.dragons.length, red: red.dragons.length },
        { icon: 'baron', label: 'Barons', blue: blue.barons, red: red.barons },
        { icon: 'inhibitor', label: 'Inhibitors', blue: blue.inhibitors, red: red.inhibitors },
    ]

    return (
        <div className="flex flex-col gap-5 rounded-2xl border border-white/5 bg-pb-graymid p-5 lg:p-6">
            <div className="flex flex-col gap-2">
                <div className="flex items-end justify-between text-sm font-black tabular-nums">
                    <span className="text-blue-400">{formatNumber(blue.gold)}</span>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-white/40">
                        <Icon type="gold" className="h-3.5 w-3.5" />
                        {lead === 0 ? 'Even' : `${lead > 0 ? 'Blue' : 'Red'} +${formatNumber(Math.abs(lead))}`}
                    </span>
                    <span className="text-red-400">{formatNumber(red.gold)}</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-pb-graylight">
                    <div className="h-full bg-pb-blue transition-[width] duration-700" style={{ width: `${(blue.gold / totalGold) * 100}%` }} />
                    <div className="h-full flex-1 bg-pb-red" />
                </div>
            </div>

            {blueWinProbability !== null && (
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-3 text-xs font-black tabular-nums">
                        <span className="w-9 text-blue-400">{Math.round(blueWinProbability * 100)}%</span>
                        <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-pb-graylight">
                            <div className="h-full bg-pb-blue/70 transition-[width] duration-700" style={{ width: `${blueWinProbability * 100}%` }} />
                            <div className="h-full flex-1 bg-pb-red/70" />
                        </div>
                        <span className="w-9 text-right text-red-400">{100 - Math.round(blueWinProbability * 100)}%</span>
                    </div>
                    <span className="text-center text-[10px] font-bold uppercase tracking-[0.2em] text-white/30">Win probability · estimate</span>
                </div>
            )}

            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {stats.map((stat) => (
                    <div key={stat.label} className="flex flex-col items-center gap-1.5 rounded-xl bg-pb-graydark/70 px-1 py-3">
                        <Icon type={stat.icon} className="h-4 w-4 text-white/40" aria-label={stat.label} />
                        <span className="whitespace-nowrap text-xs font-black tabular-nums sm:text-sm">
                            <span className="text-blue-400">{stat.blue}</span>
                            <span className="px-0.5 text-white/20 sm:px-1">–</span>
                            <span className="text-red-400">{stat.red}</span>
                        </span>
                    </div>
                ))}
            </div>

            {(blue.dragons.length > 0 || red.dragons.length > 0) && (
                <div className="flex flex-wrap justify-between gap-2 text-[11px] font-semibold">
                    <div className="flex flex-wrap gap-1.5">
                        {blue.dragons.map((dragon, index) => (
                            <span key={`blue-${index}`} className="rounded-full bg-pb-blue/15 px-2 py-0.5 text-blue-300">
                                {DRAGON_LABELS[dragon.toLowerCase()] ?? dragon}
                            </span>
                        ))}
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                        {red.dragons.map((dragon, index) => (
                            <span key={`red-${index}`} className="rounded-full bg-pb-red/15 px-2 py-0.5 text-red-300">
                                {DRAGON_LABELS[dragon.toLowerCase()] ?? dragon}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
