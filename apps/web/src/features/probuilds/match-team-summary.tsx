import { getChampionIcon, type DdragonChampion } from '@/lib/ddragon.ts'
import { cn } from '@/lib/cn.ts'
import { formatNumber, formatDuration } from '@/lib/format.ts'
import { Icon } from '@/components/icons.tsx'

import type { ScoreboardTeam } from './match-scoreboard.types.ts'

interface MatchSummaryProps {
    teams: ScoreboardTeam[]
    champions: Map<number, DdragonChampion> | undefined
}

const OBJECTIVES: { key: keyof NonNullable<ScoreboardTeam['objectives']>; icon: string }[] = [
    { key: 'towerKills', icon: 'tower' },
    { key: 'dragonKills', icon: 'dragon' },
    { key: 'inhibitorKills', icon: 'inhibitor' },
    { key: 'voidMonsterKills', icon: 'void-grub' },
    { key: 'riftHeraldKills', icon: 'rift-herald' },
    { key: 'baronKills', icon: 'baron' },
]

export function MatchSummary({ teams, champions }: MatchSummaryProps) {
    const blue = teams.find((t) => t.teamId === 100) ?? teams[0]
    const red = teams.find((t) => t.teamId !== blue?.teamId) ?? teams[1]

    if (!blue) return null

    // Live games have no post-game aggregate (kda/objectives/gold) — hide the whole summary there.
    const hasStats = teams.some((t) => t.objectives || t.players.some((p) => p.kda || p.goldEarned))
    if (!hasStats) return null

    const durationSeconds = blue?.durationSeconds ?? red?.durationSeconds

    return (
        <div className="w-full flex p-3 flex-col justify-center items-start gap-2 rounded-xl bg-[#232323] text-[10px] lg:text-[13px] font-bold leading-none">
            {durationSeconds != null && (
                <div className="w-full flex justify-center items-center gap-1 text-white/50 tabular-nums">
                    <Icon type="clock" className="w-3.5 h-3.5" />
                    {formatDuration(durationSeconds)}
                </div>
            )}
            <div className="w-full grid grid-cols-2">
                <TeamSide team={blue} champions={champions} isBlue hasStats={hasStats} />
                {red && <TeamSide team={red} champions={champions} isBlue={false} hasStats={hasStats} />}
            </div>
        </div>
    )
}

function TeamSide({
    team,
    champions,
    isBlue,
    hasStats,
}: {
    team: ScoreboardTeam
    champions: Map<number, DdragonChampion> | undefined
    isBlue: boolean
    hasStats: boolean
}) {
    const getChampById = (key: number) => champions?.get(key)

    const totalKills = team.players.reduce((sum, p) => sum + (p.kda?.kills ?? 0), 0)
    const totalDeaths = team.players.reduce((sum, p) => sum + (p.kda?.deaths ?? 0), 0)
    const totalAssists = team.players.reduce((sum, p) => sum + (p.kda?.assists ?? 0), 0)
    const teamGold = team.players.reduce((sum, p) => sum + (p.goldEarned ?? 0), 0)
    const objectives = team.objectives

    const color = isBlue ? 'text-pb-blue' : 'text-pb-redlight'

    return (
        <div className="flex flex-col gap-2">
            {hasStats && (
                <div
                    className={cn(
                        'flex justify-between items-start lg:items-center',
                        isBlue ? 'flex-row pr-1.5 lg:pr-3' : 'flex-row-reverse pl-1.5 lg:pl-3',
                    )}
                >
                    <div className={cn('flex flex-wrap items-center gap-1', isBlue ? 'justify-start' : 'justify-end')}>
                        {OBJECTIVES.map(({ key, icon }) => (
                            <div key={key} className="flex gap-0.5 items-center">
                                <Icon type={icon} className={cn('w-4 h-4', color)} />
                                {objectives?.[key] ?? 0}
                            </div>
                        ))}
                    </div>
                    <div className="flex items-center gap-1">
                        <div className="flex gap-0.5 items-center">
                            <Icon type="score" className={cn('w-4 h-4', color)} />
                            {totalKills}/{totalDeaths}/{totalAssists}
                        </div>
                    </div>
                </div>
            )}

            <div className={cn('flex h-5 items-center gap-3', isBlue ? 'flex-row' : 'flex-row-reverse')}>
                <div className={cn('w-full flex justify-between items-center', isBlue ? 'flex-row' : 'flex-row-reverse')}>
                    <div className="flex items-center gap-0.5 lg:gap-1">
                        {team.players.map((p, i) => {
                            const champ = getChampById(p.championId)
                            return (
                                <div
                                    key={i}
                                    className={cn(
                                        'w-[18px] lg:w-5 h-[18px] lg:h-5 flex items-center justify-center rounded border overflow-hidden',
                                        isBlue ? 'border-pb-blue' : 'border-pb-red',
                                    )}
                                >
                                    {champ ? (
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={getChampionIcon(champ.image.full)}
                                            className="w-full h-full object-cover grayscale"
                                            alt=""
                                        />
                                    ) : (
                                        <div className="w-full h-full bg-white/5" />
                                    )}
                                </div>
                            )
                        })}
                    </div>
                    <div className={cn('flex items-center gap-1', isBlue ? 'flex-row' : 'flex-row-reverse')}>
                        {hasStats && (
                            <div className="flex gap-0.5 items-center">
                                <Icon type="gold" className={cn('w-4 h-4', color)} />
                                {formatNumber(teamGold)}
                            </div>
                        )}
                        <div
                            className={cn(
                                'hidden lg:block w-12 h-4 flex-shrink-0',
                                isBlue ? 'bg-pb-blue rounded-l' : 'bg-pb-red rounded-r',
                            )}
                        />
                    </div>
                </div>
            </div>
        </div>
    )
}
