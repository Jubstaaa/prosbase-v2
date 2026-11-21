import { type DdragonRuneTree, type DdragonChampion, getPerkIcon } from '@/lib/ddragon.ts'
import { PlayerIdentityCell } from './match-scoreboard-player-identity.tsx'
import { RankCells } from './match-scoreboard-rank-cells.tsx'
import { StatCells } from './match-scoreboard-stat-cells.tsx'
import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

interface PlayerRowProps {
    player: ScoreboardPlayer
    mode: 'live' | 'completed'
    runes: DdragonRuneTree[]
    maxDamage: number
    durationSeconds?: number
    getChampById: (key: number) => DdragonChampion | undefined
}

export function PlayerRow({ player, mode, runes, maxDamage, durationSeconds, getChampById }: PlayerRowProps) {
    return (
        <tr className="border-b border-white/[0.02] last:border-none hover:bg-white/[0.02] transition-all group">
            <PlayerIdentityCell player={player} champ={getChampById(player.championId)} />
            {mode === 'live' ? (
                <RankCells player={player} />
            ) : (
                <StatCells player={player} maxDamage={maxDamage} durationSeconds={durationSeconds} />
            )}
            <RunesCell player={player} runes={runes} />
        </tr>
    )
}

function RunesCell({ player: p, runes }: { player: ScoreboardPlayer; runes: DdragonRuneTree[] }) {
    const mainRune = p.mainRuneId ? getPerkIcon(p.mainRuneId, runes) : null
    const subStyle = p.subStyleId ? getPerkIcon(p.subStyleId, runes) : null

    return (
        <td className="px-6 py-4">
            <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-black/30 border border-white/5 flex items-center justify-center p-1 shadow-inner overflow-hidden hover:scale-110 transition-transform cursor-help">
                    {mainRune ? (
                        <img referrerPolicy="no-referrer" src={mainRune} className="w-full h-full object-contain" alt="" />
                    ) : (
                        <div className="w-4 h-4 bg-white/5 rounded-full" />
                    )}
                </div>
                <div className="w-6 h-6 rounded-full bg-black/30 border border-white/5 flex items-center justify-center p-1 shadow-inner opacity-60 overflow-hidden hover:opacity-100 transition-opacity cursor-help">
                    {subStyle ? (
                        <img referrerPolicy="no-referrer" src={subStyle} className="w-full h-full object-contain" alt="" />
                    ) : (
                        <div className="w-3 h-3 bg-white/5 rounded-full" />
                    )}
                </div>
            </div>
        </td>
    )
}
