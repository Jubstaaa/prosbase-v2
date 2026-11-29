import { useMemo } from 'react'

import type { DdragonChampion, DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { Icon } from '@/components/icons/icon.tsx'
import { cn } from '@/lib/cn.ts'

import type {
    MatchScoreboardProps,
    ScoreboardTeam,
} from './match-scoreboard.types.ts'

import { MobilePlayerRow } from './match-scoreboard-mobile-row.tsx'
import { PlayerRow } from './match-scoreboard-player-row.tsx'
import { MatchSummary } from './match-team-summary.tsx'

export function MatchScoreboard({
    champions,
    header,
    mode,
    runes,
    teams,
}: MatchScoreboardProps) {
    const getChampById = (key: number) => champions?.get(key)

    const maxDamage = useMemo(() => {
        const damages = teams.flatMap(t => t.players.map(p => p.damage ?? 0))
        return damages.length > 0 ? Math.max(...damages) : 0
    }, [teams])

    return (
        <div className="flex flex-col gap-6">
            {header}
            <MatchSummary champions={champions} teams={teams} />
            {teams.map(team => (
                <TeamCard
                    getChampById={getChampById}
                    key={team.teamId}
                    maxDamage={maxDamage}
                    mode={mode}
                    runes={runes}
                    team={team}
                />
            ))}
        </div>
    )
}

function TeamCard({
    getChampById,
    maxDamage,
    mode,
    runes,
    team,
}: {
    getChampById: (key: number) => DdragonChampion | undefined
    maxDamage: number
    mode: 'completed' | 'live'
    runes: DdragonRuneTree[]
    team: ScoreboardTeam
}) {
    const isBlue = team.teamId === 100

    return (
        <div className="bg-pb-graymid rounded-[32px] overflow-hidden border border-white/[0.02] shadow-2xl">
            <div
                className={cn(
                    'flex items-center gap-2 px-4 lg:px-8 py-3 border-b',
                    isBlue
                        ? 'bg-pb-blue/5 border-pb-blue/10'
                        : 'bg-pb-red/5 border-pb-red/10'
                )}>
                <div
                    className={cn(
                        'px-3 lg:px-4 py-1 rounded-lg text-2xs font-black text-white uppercase tracking-[0.2em] italic shadow-lg',
                        isBlue ? 'bg-pb-blue' : 'bg-pb-red'
                    )}>
                    {isBlue ? 'Blue Team' : 'Red Team'}
                </div>
                {team.win !== undefined && (
                    <span
                        className={cn(
                            'text-3xs font-black uppercase tracking-widest italic',
                            team.win ? 'text-pb-green' : 'text-pb-redlight'
                        )}>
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
                                            <Icon
                                                className="w-3 h-3"
                                                type="score"
                                            />
                                            KDA
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon
                                                className="w-3 h-3"
                                                type="minion"
                                            />
                                            CS
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon
                                                className="w-3 h-3"
                                                type="kill-participation"
                                            />
                                            DMG
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon
                                                className="w-3 h-3"
                                                type="vision"
                                            />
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
                                durationSeconds={team.durationSeconds}
                                getChampById={getChampById}
                                key={i}
                                maxDamage={maxDamage}
                                mode={mode}
                                player={p}
                                runes={runes}
                            />
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="lg:hidden flex flex-col divide-y divide-white/[0.03]">
                {team.players.map((p, i) => (
                    <MobilePlayerRow
                        getChampById={getChampById}
                        key={i}
                        maxDamage={maxDamage}
                        mode={mode}
                        player={p}
                        runes={runes}
                    />
                ))}
            </div>
        </div>
    )
}
