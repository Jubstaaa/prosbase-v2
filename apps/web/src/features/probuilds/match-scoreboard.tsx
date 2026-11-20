import { useMemo } from 'react'
import { type DdragonChampion, type DdragonRuneTree } from '@/lib/ddragon.ts'
import { cn } from '@/lib/utils.ts'
import { Icon } from '@/components/icons.tsx'

import { MatchSummary } from './match-team-summary.tsx'
import type { MatchScoreboardProps, ScoreboardTeam } from './match-scoreboard.types.ts'
import { PlayerRow } from './match-scoreboard-player-row.tsx'
import { MobilePlayerRow } from './match-scoreboard-mobile-row.tsx'

export function MatchScoreboard({ teams, mode, champions, runes, header }: MatchScoreboardProps) {
    const getChampById = (key: number) => champions?.get(key)

    const maxDamage = useMemo(() => {
        const damages = teams.flatMap((t) => t.players.map((p) => p.damage ?? 0))
        return damages.length > 0 ? Math.max(...damages) : 0
    }, [teams])

    return (
        <div className="flex flex-col gap-6">
            {header}
            <MatchSummary teams={teams} champions={champions} />
            {teams.map((team) => (
                <TeamCard key={team.teamId} team={team} mode={mode} runes={runes} maxDamage={maxDamage} getChampById={getChampById} />
            ))}
        </div>
    )
}

function TeamCard({
    team,
    mode,
    runes,
    maxDamage,
    getChampById,
}: {
    team: ScoreboardTeam
    mode: 'live' | 'completed'
    runes: DdragonRuneTree[]
    maxDamage: number
    getChampById: (key: number) => DdragonChampion | undefined
}) {
    const isBlue = team.teamId === 100

    return (
        <div className="bg-pb-graymid rounded-[32px] overflow-hidden border border-white/[0.02] shadow-2xl">
            <div
                className={cn(
                    'flex items-center gap-2 px-4 lg:px-8 py-3 border-b',
                    isBlue ? 'bg-pb-blue/5 border-pb-blue/10' : 'bg-pb-red/5 border-pb-red/10',
                )}
            >
                <div
                    className={cn(
                        'px-3 lg:px-4 py-1 rounded-lg text-2xs font-black text-white uppercase tracking-[0.2em] italic shadow-lg',
                        isBlue ? 'bg-pb-blue' : 'bg-pb-red',
                    )}
                >
                    {isBlue ? 'Blue Team' : 'Red Team'}
                </div>
                {team.win !== undefined && (
                    <span
                        className={cn(
                            'text-3xs font-black uppercase tracking-widest italic',
                            team.win ? 'text-pb-green' : 'text-pb-redlight',
                        )}
                    >
                        {team.win ? 'Victory' : 'Lose'}
                    </span>
                )}
            </div>

            <div className="hidden lg:block">
                <table className="w-full text-left">
                    <thead className="bg-black/10">
                        <tr className="text-3xs font-black text-white/50 uppercase tracking-[0.3em] italic">
                            <th className="px-8 py-3">Summoner</th>
                            {mode === 'live' && (
                                <>
                                    <th className="px-6 py-3">Elo</th>
                                    <th className="px-6 py-3">Win Rate</th>
                                </>
                            )}
                            {mode === 'completed' && (
                                <>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="score" className="w-3 h-3" />
                                            KDA
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="minion" className="w-3 h-3" />
                                            CS
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="kill-participation" className="w-3 h-3" />
                                            DMG
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="vision" className="w-3 h-3" />
                                            VS
                                        </span>
                                    </th>
                                    <th className="px-4 py-3">Build</th>
                                </>
                            )}
                            <th className="px-6 py-3">Runes</th>
                        </tr>
                    </thead>
                    <tbody>
                        {team.players.map((p, i) => (
                            <PlayerRow
                                key={i}
                                player={p}
                                mode={mode}
                                runes={runes}
                                maxDamage={maxDamage}
                                durationSeconds={team.durationSeconds}
                                getChampById={getChampById}
                            />
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="lg:hidden flex flex-col divide-y divide-white/[0.03]">
                {team.players.map((p, i) => (
                    <MobilePlayerRow key={i} player={p} mode={mode} runes={runes} maxDamage={maxDamage} getChampById={getChampById} />
                ))}
            </div>
        </div>
    )
}
