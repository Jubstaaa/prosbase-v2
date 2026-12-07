import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

import { DamageBar } from './match-scoreboard-damage-bar.tsx'

interface StatCellsProps {
    durationSeconds?: number | undefined
    maxDamage: number
    player: ScoreboardPlayer
}

export function StatCells({
    durationSeconds,
    maxDamage,
    player: p,
}: StatCellsProps) {
    return (
        <>
            <KdaCell p={p} />
            <CsCell durationSeconds={durationSeconds} p={p} />
            <DamageCell maxDamage={maxDamage} p={p} />
            <VisionCell p={p} />
            <ItemsCell p={p} />
        </>
    )
}

function CsCell({
    durationSeconds,
    p,
}: {
    durationSeconds?: number | undefined
    p: ScoreboardPlayer
}) {
    return (
        <td className="px-4 py-4 text-center">
            <div className="flex flex-col items-center gap-0.5">
                <span className="text-xs tabular-nums text-white/70">
                    {p.cs ?? 0}
                </span>
                {durationSeconds !== undefined ? (
                    <span className="text-3xs font-medium text-white/50 tabular-nums">
                        {csPerMin(p.cs ?? 0, durationSeconds)}/m
                    </span>
                ) : (
                    <span className="text-3xs font-medium text-white/50 tabular-nums">
                        CS
                    </span>
                )}
            </div>
        </td>
    )
}

function csPerMin(cs: number, durationSeconds: number): string {
    if (durationSeconds === 0) return '0.0'
    return (cs / (durationSeconds / 60)).toFixed(1)
}

function DamageCell({
    maxDamage,
    p,
}: {
    maxDamage: number
    p: ScoreboardPlayer
}) {
    return (
        <td className="px-4 py-4 text-center">
            <div className="flex flex-col items-center gap-0.5">
                <DamageBar damage={p.damage ?? 0} maxDamage={maxDamage} />
                <span className="text-3xs font-medium text-white/50 tabular-nums">
                    DMG
                </span>
            </div>
        </td>
    )
}

function formatKdaRatio(kills: number, deaths: number, assists: number) {
    const ratio = kdaRatio(kills, deaths, assists)
    return ratio === 'Perfect' ? ratio : `${ratio}:1`
}

function ItemsCell({ p }: { p: ScoreboardPlayer }) {
    const ddragon = useDdragon()
    return (
        <td className="px-4 py-4">
            <div className="flex items-center gap-0.5">
                {p.items?.map((id, idx) => (
                    <img
                        alt=""
                        className="w-[20px] h-[20px] rounded flex-shrink-0"
                        key={idx}
                        referrerPolicy="no-referrer"
                        src={ddragon.item(id)}
                    />
                ))}
                {p.roleBoundItem != null && p.roleBoundItem > 0 && (
                    <img
                        alt=""
                        className="w-[16px] h-[16px] rounded opacity-70 flex-shrink-0"
                        referrerPolicy="no-referrer"
                        src={ddragon.item(p.roleBoundItem)}
                        title="Role Bound"
                    />
                )}
                {p.wardItem && p.wardItem > 0 && (
                    <img
                        alt=""
                        className="w-[16px] h-[16px] rounded opacity-50 flex-shrink-0"
                        referrerPolicy="no-referrer"
                        src={ddragon.item(p.wardItem)}
                    />
                )}
            </div>
        </td>
    )
}

function KdaCell({ p }: { p: ScoreboardPlayer }) {
    return (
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
                        {formatKdaRatio(
                            p.kda.kills,
                            p.kda.deaths,
                            p.kda.assists
                        )}
                    </span>
                </div>
            )}
        </td>
    )
}

function kdaRatio(k: number, d: number, a: number): string {
    if (d === 0) return 'Perfect'
    return ((k + a) / d).toFixed(2)
}

function VisionCell({ p }: { p: ScoreboardPlayer }) {
    return (
        <td className="px-4 py-4 text-center">
            <div className="flex flex-col items-center gap-0.5">
                <span className="text-xs tabular-nums text-white/70">
                    {p.visionScore ?? 0}
                </span>
                {p.wardsPlaced !== undefined || p.wardsKilled !== undefined ? (
                    <span className="text-3xs font-medium text-white/50 tabular-nums">
                        {p.wardsPlaced ?? 0}/{p.wardsKilled ?? 0}
                    </span>
                ) : (
                    <span className="text-3xs font-medium text-white/50 tabular-nums">
                        VS
                    </span>
                )}
            </div>
        </td>
    )
}
