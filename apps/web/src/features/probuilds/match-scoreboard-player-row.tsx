import type { DdragonChampion, DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

import { PlayerIdentityCell } from './match-scoreboard-player-identity.tsx'
import { RankCells } from './match-scoreboard-rank-cells.tsx'
import { StatCells } from './match-scoreboard-stat-cells.tsx'

interface PlayerRowProps {
    durationSeconds?: number | undefined
    getChampById: (key: number) => DdragonChampion | undefined
    maxDamage: number
    mode: 'completed' | 'live'
    player: ScoreboardPlayer
    runes: DdragonRuneTree[]
}

export function PlayerRow({
    durationSeconds,
    getChampById,
    maxDamage,
    mode,
    player,
    runes,
}: PlayerRowProps) {
    return (
        <tr className="border-b border-white/[0.02] last:border-none hover:bg-white/[0.02] transition-all group">
            <PlayerIdentityCell
                champ={getChampById(player.championId)}
                player={player}
            />
            {mode === 'live' ? (
                <RankCells player={player} />
            ) : (
                <StatCells
                    durationSeconds={durationSeconds}
                    maxDamage={maxDamage}
                    player={player}
                />
            )}
            <RunesCell player={player} runes={runes} />
        </tr>
    )
}

function RunesCell({
    player: p,
    runes,
}: {
    player: ScoreboardPlayer
    runes: DdragonRuneTree[]
}) {
    const ddragon = useDdragon()
    const mainRune = p.mainRuneId ? ddragon.perk(p.mainRuneId, runes) : null
    const subStyle = p.subStyleId ? ddragon.perk(p.subStyleId, runes) : null

    return (
        <td className="px-6 py-4">
            <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-black/30 border border-white/5 flex items-center justify-center p-1 shadow-inner overflow-hidden hover:scale-110 transition-transform cursor-help">
                    {mainRune ? (
                        <img
                            alt=""
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                            src={mainRune}
                        />
                    ) : (
                        <div className="w-4 h-4 bg-white/5 rounded-full" />
                    )}
                </div>
                <div className="w-6 h-6 rounded-full bg-black/30 border border-white/5 flex items-center justify-center p-1 shadow-inner opacity-60 overflow-hidden hover:opacity-100 transition-opacity cursor-help">
                    {subStyle ? (
                        <img
                            alt=""
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                            src={subStyle}
                        />
                    ) : (
                        <div className="w-3 h-3 bg-white/5 rounded-full" />
                    )}
                </div>
            </div>
        </td>
    )
}
