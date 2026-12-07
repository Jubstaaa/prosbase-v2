import type { DdragonChampion } from '@/lib/lol/ddragon.ts'

import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { cn } from '@/lib/cn.ts'
import { formatDuration, formatNumber } from '@/lib/format.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import type { ScoreboardTeam } from './match-scoreboard.types.ts'

interface MatchSummaryProps {
    champions: Map<number, DdragonChampion> | undefined
    teams: ScoreboardTeam[]
}

const OBJECTIVES: {
    icon: IconType
    key: keyof NonNullable<ScoreboardTeam['objectives']>
}[] = [
    { icon: 'tower', key: 'towerKills' },
    { icon: 'dragon', key: 'dragonKills' },
    { icon: 'inhibitor', key: 'inhibitorKills' },
    { icon: 'void-grub', key: 'voidMonsterKills' },
    { icon: 'rift-herald', key: 'riftHeraldKills' },
    { icon: 'baron', key: 'baronKills' },
]

export function MatchSummary({ champions, teams }: MatchSummaryProps) {
    const blue = teams.find(t => t.teamId === 100) ?? teams[0]
    const red = teams.find(t => t.teamId !== blue?.teamId) ?? teams[1]

    if (!blue) return null

    const hasStats = teams.some(
        t => !!t.objectives || t.players.some(p => !!p.kda || !!p.goldEarned)
    )
    if (!hasStats) return null

    const durationSeconds = blue.durationSeconds ?? red?.durationSeconds

    return (
        <div className="w-full flex p-3 flex-col justify-center items-start gap-2 rounded-xl bg-[#232323] text-[10px] lg:text-[13px] font-bold leading-none">
            {durationSeconds != null && (
                <div className="w-full flex justify-center items-center gap-1 text-white/50 tabular-nums">
                    <Icon className="w-3.5 h-3.5" type="clock" />
                    {formatDuration(durationSeconds)}
                </div>
            )}
            <div className="w-full grid grid-cols-2">
                <TeamSide
                    champions={champions}
                    hasStats={hasStats}
                    isBlue
                    team={blue}
                />
                {red && (
                    <TeamSide
                        champions={champions}
                        hasStats={hasStats}
                        isBlue={false}
                        team={red}
                    />
                )}
            </div>
        </div>
    )
}

function ChampionStrip({
    getChampById,
    isBlue,
    players,
}: {
    getChampById: (key: number) => DdragonChampion | undefined
    isBlue: boolean
    players: ScoreboardTeam['players']
}) {
    const ddragon = useDdragon()
    return (
        <div className="flex items-center gap-0.5 lg:gap-1">
            {players.map((p, i) => {
                const champ = getChampById(p.championId)
                return (
                    <div
                        className={cn(
                            'w-[18px] lg:w-5 h-[18px] lg:h-5 flex items-center justify-center rounded border overflow-hidden',
                            isBlue ? 'border-pb-blue' : 'border-pb-red'
                        )}
                        key={i}>
                        {champ ? (
                            <img
                                alt=""
                                className="w-full h-full object-cover grayscale"
                                referrerPolicy="no-referrer"
                                src={ddragon.champion(champ.image.full)}
                            />
                        ) : (
                            <div className="w-full h-full bg-white/5" />
                        )}
                    </div>
                )
            })}
        </div>
    )
}

function StatsHeader({
    color,
    isBlue,
    objectives,
    totals,
}: {
    color: string
    isBlue: boolean
    objectives: ScoreboardTeam['objectives']
    totals: { assists: number; deaths: number; kills: number }
}) {
    return (
        <div
            className={cn(
                'flex justify-between items-start lg:items-center',
                isBlue
                    ? 'flex-row pr-1.5 lg:pr-3'
                    : 'flex-row-reverse pl-1.5 lg:pl-3'
            )}>
            <div
                className={cn(
                    'flex flex-wrap items-center gap-1',
                    isBlue ? 'justify-start' : 'justify-end'
                )}>
                {OBJECTIVES.map(({ icon, key }) => (
                    <div className="flex gap-0.5 items-center" key={key}>
                        <Icon className={cn('w-4 h-4', color)} type={icon} />
                        {objectives?.[key] ?? 0}
                    </div>
                ))}
            </div>
            <div className="flex items-center gap-1">
                <div className="flex gap-0.5 items-center">
                    <Icon className={cn('w-4 h-4', color)} type="score" />
                    {totals.kills}/{totals.deaths}/{totals.assists}
                </div>
            </div>
        </div>
    )
}

function TeamSide({
    champions,
    hasStats,
    isBlue,
    team,
}: {
    champions: Map<number, DdragonChampion> | undefined
    hasStats: boolean
    isBlue: boolean
    team: ScoreboardTeam
}) {
    const getChampById = (key: number) => champions?.get(key)

    const totals = teamTotals(team)
    const teamGold = team.players.reduce(
        (sum, p) => sum + (p.goldEarned ?? 0),
        0
    )
    const objectives = team.objectives

    const color = isBlue ? 'text-pb-blue' : 'text-pb-redlight'

    return (
        <div className="flex flex-col gap-2">
            {hasStats && (
                <StatsHeader
                    color={color}
                    isBlue={isBlue}
                    objectives={objectives}
                    totals={totals}
                />
            )}

            <div
                className={cn(
                    'flex h-5 items-center gap-3',
                    isBlue ? 'flex-row' : 'flex-row-reverse'
                )}>
                <div
                    className={cn(
                        'w-full flex justify-between items-center',
                        isBlue ? 'flex-row' : 'flex-row-reverse'
                    )}>
                    <ChampionStrip
                        getChampById={getChampById}
                        isBlue={isBlue}
                        players={team.players}
                    />
                    <div
                        className={cn(
                            'flex items-center gap-1',
                            isBlue ? 'flex-row' : 'flex-row-reverse'
                        )}>
                        {hasStats && (
                            <div className="flex gap-0.5 items-center">
                                <Icon
                                    className={cn('w-4 h-4', color)}
                                    type="gold"
                                />
                                {formatNumber(teamGold)}
                            </div>
                        )}
                        <div
                            className={cn(
                                'hidden lg:block w-12 h-4 flex-shrink-0',
                                isBlue
                                    ? 'bg-pb-blue rounded-l'
                                    : 'bg-pb-red rounded-r'
                            )}
                        />
                    </div>
                </div>
            </div>
        </div>
    )
}

function teamTotals(team: ScoreboardTeam) {
    const sum = (pick: (p: ScoreboardTeam['players'][number]) => number) =>
        team.players.reduce((total, p) => total + pick(p), 0)
    return {
        assists: sum(p => p.kda?.assists ?? 0),
        deaths: sum(p => p.kda?.deaths ?? 0),
        kills: sum(p => p.kda?.kills ?? 0),
    }
}
