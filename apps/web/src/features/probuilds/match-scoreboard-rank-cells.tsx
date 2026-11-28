import { cn } from '@/lib/cn.ts'
import { winRate } from '@/lib/format.ts'
import { getRankImage } from '@/lib/images.ts'

import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

export function RankCells({ player: p }: { player: ScoreboardPlayer }) {
    const rankImage = p.rank ? getRankImage(p.rank.tier) : null
    const wr = p.rank ? winRate(p.rank.wins, p.rank.losses) : null

    return (
        <>
            <td className="px-6 py-4">
                {p.rank ? (
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 flex items-center justify-center shrink-0 p-1 bg-black/20 rounded-full border border-white/5 shadow-inner">
                            <img
                                alt=""
                                className="w-full h-full object-contain"
                                referrerPolicy="no-referrer"
                                src={rankImage || ''}
                            />
                        </div>
                        <div className="flex flex-col text-left">
                            <span className="text-xs font-black text-[#65e2f3] italic uppercase tracking-tighter leading-none">
                                {p.rank.tier} {p.rank.division}
                            </span>
                            <span className="text-3xs font-bold text-white/50 uppercase mt-1">
                                {p.rank.lp} LP
                            </span>
                        </div>
                    </div>
                ) : (
                    <MissingRank />
                )}
            </td>
            <td className="px-6 py-4">
                {p.rank ? (
                    <div className="flex flex-col text-left">
                        <span
                            className={cn(
                                'text-xs font-black italic uppercase',
                                parseInt(wr || '0') >= 50
                                    ? 'text-pb-green'
                                    : 'text-pb-redlight'
                            )}>
                            {wr} WR
                        </span>
                        <span className="text-[9px] font-bold text-white/50 uppercase tracking-widest mt-1">
                            {p.rank.wins}W {p.rank.losses}L
                        </span>
                    </div>
                ) : (
                    <MissingRank />
                )}
            </td>
        </>
    )
}

function MissingRank() {
    return <span className="text-xs font-bold text-white/50">-</span>
}
