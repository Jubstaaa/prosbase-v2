import { getChampionIcon } from '@/lib/ddragon.ts'
import { cn, formatNumber } from '@/lib/utils.ts'
import { Icon } from '@/components/icons.tsx'

import type { ScoreboardTeam } from './match-scoreboard.types.ts'

interface MatchTeamSummaryProps {
    team: ScoreboardTeam
    opponent?: ScoreboardTeam
    champions: Record<string, any>
}

export function MatchTeamSummary({ team, opponent, champions }: MatchTeamSummaryProps) {
    const isBlue = team.teamId === 100
    const getChampById = (key: number) => Object.values(champions ?? {}).find((c: any) => Number(c.key) === key)

    const totalKills = team.players.reduce((sum, p) => sum + (p.kda?.kills ?? 0), 0)
    const totalDeaths = team.players.reduce((sum, p) => sum + (p.kda?.deaths ?? 0), 0)
    const totalAssists = team.players.reduce((sum, p) => sum + (p.kda?.assists ?? 0), 0)
    const hasKda = team.players.some((p) => p.kda)

    const teamGold = team.players.reduce((sum, p) => sum + (p.goldEarned ?? 0), 0)
    const opponentGold = opponent?.players.reduce((sum, p) => sum + (p.goldEarned ?? 0), 0) ?? 0
    const hasGold = teamGold > 0 || opponentGold > 0
    const goldShare = opponent && teamGold + opponentGold > 0
        ? Math.round((teamGold / (teamGold + opponentGold)) * 100)
        : null

    const objectives = team.objectives
    const bans = team.bans?.filter((b) => b.championId > 0) ?? []

    return (
        <div className={cn(
            'px-4 lg:px-8 py-4 flex flex-col gap-3',
            isBlue ? 'bg-pb-blue/5 border-b border-pb-blue/10' : 'bg-pb-red/5 border-b border-pb-red/10',
        )}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <div className={cn(
                        'px-3 lg:px-4 py-1 rounded-lg text-[11px] font-black text-white uppercase tracking-[0.2em] italic shadow-lg',
                        isBlue ? 'bg-pb-blue' : 'bg-pb-red',
                    )}>
                        {isBlue ? 'Blue Team' : 'Red Team'}
                    </div>
                    {team.win !== undefined && (
                        <span className={cn(
                            'text-[10px] font-black uppercase tracking-widest italic',
                            team.win ? 'text-pb-green' : 'text-pb-red',
                        )}>
                            {team.win ? 'Victory' : 'Lose'}
                        </span>
                    )}
                </div>

                {(objectives || hasKda) && (
                    <div className="flex items-center gap-2.5 text-[11px] font-bold text-white/60">
                        <span className="flex items-center gap-1">
                            <Icon type="score" className="w-3.5 h-3.5" />
                            {totalKills}
                        </span>
                        {objectives && (
                            <>
                                <span className="flex items-center gap-1">
                                    <Icon type="tower" className="w-3.5 h-3.5" />
                                    {objectives.towerKills ?? 0}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Icon type="inhibitor" className="w-3.5 h-3.5" />
                                    {objectives.inhibitorKills ?? 0}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Icon type="baron" className="w-3.5 h-3.5" />
                                    {objectives.baronKills ?? 0}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Icon type="dragon" className="w-3.5 h-3.5" />
                                    {objectives.dragonKills ?? 0}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Icon type="rift-herald" className="w-3.5 h-3.5" />
                                    {objectives.riftHeraldKills ?? 0}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Icon type="void-grub" className="w-3.5 h-3.5" />
                                    {objectives.voidMonsterKills ?? 0}
                                </span>
                            </>
                        )}
                    </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                    {bans.length > 0 && (
                        <>
                            <span className="text-[9px] font-black text-white/20 uppercase tracking-widest mr-1 italic hidden lg:inline">Bans:</span>
                            {bans.map((b, i) => {
                                const champ = getChampById(b.championId)
                                return (
                                    <div key={i} className={cn(
                                        'w-[18px] h-[18px] lg:w-5 lg:h-5 rounded border overflow-hidden shadow-md',
                                        isBlue ? 'border-pb-blue' : 'border-pb-red',
                                    )}>
                                        {champ
                                            ? <img referrerPolicy="no-referrer" src={getChampionIcon(champ.image.full)} className="w-full h-full object-cover grayscale opacity-40 hover:opacity-100 transition-all" alt="" />
                                            : <div className="w-full h-full bg-white/5" />
                                        }
                                    </div>
                                )
                            })}
                        </>
                    )}
                </div>

                {hasKda && (
                    <div className="flex items-center gap-3">
                        <span className="text-[11px] font-bold tabular-nums text-white/70">
                            {totalKills}/{totalDeaths}/{totalAssists}
                        </span>
                        {hasGold && (
                            <div className="hidden lg:flex items-center gap-1.5">
                                <Icon type="gold" className={cn('w-3.5 h-3.5', isBlue ? 'text-pb-blue' : 'text-pb-red')} />
                                <span className="text-[11px] font-bold tabular-nums text-white/70">{formatNumber(teamGold)}</span>
                                {goldShare !== null && (
                                    <div className="w-16 h-2 rounded-full bg-white/10 overflow-hidden">
                                        <div
                                            className={cn('h-full rounded-full', isBlue ? 'bg-pb-blue' : 'bg-pb-red')}
                                            style={{ width: `${goldShare}%` }}
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
                {team.players.map((p, i) => {
                    const champ = getChampById(p.championId)
                    return (
                        <div key={i} className={cn(
                            'w-7 h-7 lg:w-8 lg:h-8 rounded-md border overflow-hidden shadow-md',
                            isBlue ? 'border-pb-blue' : 'border-pb-red',
                        )}>
                            {champ
                                ? <img referrerPolicy="no-referrer" src={getChampionIcon(champ.image.full)} className="w-full h-full object-cover grayscale opacity-70 hover:grayscale-0 hover:opacity-100 transition-all" alt="" />
                                : <div className="w-full h-full bg-white/5" />
                            }
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
