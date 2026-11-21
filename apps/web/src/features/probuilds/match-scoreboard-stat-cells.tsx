import { itemIcon } from '@/lib/ddragon.ts'
import { DamageBar } from './match-scoreboard-damage-bar.tsx'
import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

interface StatCellsProps {
    player: ScoreboardPlayer
    maxDamage: number
    durationSeconds?: number
}

/** The KDA, CS, damage, vision and item columns of a finished game. */
export function StatCells({ player: p, maxDamage, durationSeconds }: StatCellsProps) {
    return (
        <>
            <td className="px-4 py-4 text-center">
                {p.kda && (
                    <div className="flex flex-col items-center gap-0.5">
                        <span className="text-xs font-bold tabular-nums">
                            {p.kda.kills}
                            <span className="text-pb-redlight">/</span>
                            {p.kda.deaths}
                            <span className="text-pb-redlight">/</span>
                            {p.kda.assists}
                        </span>
                        <span className="text-3xs font-medium text-white/50 tabular-nums">
                            {formatKdaRatio(p.kda.kills, p.kda.deaths, p.kda.assists)}
                        </span>
                    </div>
                )}
            </td>
            <td className="px-4 py-4 text-center">
                <div className="flex flex-col items-center gap-0.5">
                    <span className="text-xs tabular-nums text-white/70">{p.cs ?? 0}</span>
                    {durationSeconds !== undefined ? (
                        <span className="text-3xs font-medium text-white/50 tabular-nums">{csPerMin(p.cs ?? 0, durationSeconds)}/m</span>
                    ) : (
                        <span className="text-3xs font-medium text-white/50 tabular-nums">CS</span>
                    )}
                </div>
            </td>
            <td className="px-4 py-4 text-center">
                <div className="flex flex-col items-center gap-0.5">
                    <DamageBar damage={p.damage ?? 0} maxDamage={maxDamage} />
                    <span className="text-3xs font-medium text-white/50 tabular-nums">DMG</span>
                </div>
            </td>
            <td className="px-4 py-4 text-center">
                <div className="flex flex-col items-center gap-0.5">
                    <span className="text-xs tabular-nums text-white/70">{p.visionScore ?? 0}</span>
                    {p.wardsPlaced !== undefined || p.wardsKilled !== undefined ? (
                        <span className="text-3xs font-medium text-white/50 tabular-nums">
                            {p.wardsPlaced ?? 0}/{p.wardsKilled ?? 0}
                        </span>
                    ) : (
                        <span className="text-3xs font-medium text-white/50 tabular-nums">VS</span>
                    )}
                </div>
            </td>
            <td className="px-4 py-4">
                <div className="flex items-center gap-0.5">
                    {p.items?.map((id, idx) => (
                        <img
                            referrerPolicy="no-referrer"
                            key={idx}
                            src={itemIcon(id)}
                            className="w-[20px] h-[20px] rounded flex-shrink-0"
                            alt=""
                        />
                    ))}
                    {p.roleBoundItem != null && p.roleBoundItem > 0 && (
                        <img
                            referrerPolicy="no-referrer"
                            src={itemIcon(p.roleBoundItem)}
                            className="w-[16px] h-[16px] rounded opacity-70 flex-shrink-0"
                            title="Role Bound"
                            alt=""
                        />
                    )}
                    {p.wardItem && p.wardItem > 0 && (
                        <img
                            referrerPolicy="no-referrer"
                            src={itemIcon(p.wardItem)}
                            className="w-[16px] h-[16px] rounded opacity-50 flex-shrink-0"
                            alt=""
                        />
                    )}
                </div>
            </td>
        </>
    )
}

function formatKdaRatio(kills: number, deaths: number, assists: number) {
    const ratio = kdaRatio(kills, deaths, assists)
    return ratio === 'Perfect' ? ratio : `${ratio}:1`
}

function kdaRatio(k: number, d: number, a: number): string {
    if (d === 0) return 'Perfect'
    return ((k + a) / d).toFixed(2)
}

function csPerMin(cs: number, durationSeconds: number): string {
    if (durationSeconds === 0) return '0.0'
    return (cs / (durationSeconds / 60)).toFixed(1)
}
