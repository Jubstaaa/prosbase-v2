import { RoleIcon } from '@/components/role-icon.tsx'
import { type DdragonRuneTree, type DdragonChampion, getPerkIcon, summonerSpellIcon, getChampionIcon, itemIcon } from '@/lib/ddragon.ts'
import { getPlayerImage, getRankImage } from '@/lib/images.ts'
import { winRate } from '@/lib/format.ts'
import { cn } from '@/lib/cn.ts'
import { Link } from 'react-router'
import { DamageBar } from './match-scoreboard-damage-bar.tsx'
import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

export function PlayerRow({
    player: p,
    mode,
    runes,
    maxDamage,
    durationSeconds,
    getChampById,
}: {
    player: ScoreboardPlayer
    mode: 'live' | 'completed'
    runes: DdragonRuneTree[]
    maxDamage: number
    durationSeconds?: number
    getChampById: (key: number) => DdragonChampion | undefined
}) {
    const champ = getChampById(p.championId)
    const mainRune = p.mainRuneId ? getPerkIcon(p.mainRuneId, runes) : null
    const subStyle = p.subStyleId ? getPerkIcon(p.subStyleId, runes) : null
    const rankImage = p.rank ? getRankImage(p.rank.tier) : null
    const wr = p.rank ? winRate(p.rank.wins, p.rank.losses) : null

    return (
        <tr className="border-b border-white/[0.02] last:border-none hover:bg-white/[0.02] transition-all group">
            <td className="px-8 py-4">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <div className="flex flex-col gap-1 shrink-0">
                            <div className="w-5 h-5 rounded bg-black/40 border border-white/5 overflow-hidden shadow-inner">
                                <img
                                    referrerPolicy="no-referrer"
                                    src={summonerSpellIcon(p.spell1Id)}
                                    className="w-full h-full object-cover"
                                    alt=""
                                />
                            </div>
                            <div className="w-5 h-5 rounded bg-black/40 border border-white/5 overflow-hidden shadow-inner">
                                <img
                                    referrerPolicy="no-referrer"
                                    src={summonerSpellIcon(p.spell2Id)}
                                    className="w-full h-full object-cover"
                                    alt=""
                                />
                            </div>
                        </div>
                        <div className="w-9 h-9 rounded-full overflow-hidden border border-white/10 bg-pb-grayhover shrink-0">
                            <img
                                referrerPolicy="no-referrer"
                                src={getPlayerImage(p.pro?.photo ?? null)}
                                className="w-full h-full object-cover object-top"
                                alt=""
                            />
                        </div>
                        <div className="relative shrink-0">
                            <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/10 shadow-lg group-hover:scale-105 transition-transform">
                                {champ ? (
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={getChampionIcon(champ.image.full)}
                                        className="w-full h-full object-cover"
                                        alt=""
                                    />
                                ) : (
                                    <div className="w-full h-full bg-white/5" />
                                )}
                            </div>
                            {p.champLevel && (
                                <span className="absolute -bottom-0.5 -right-0.5 bg-pb-graydark border border-white/10 rounded text-[9px] font-bold w-5 h-5 flex items-center justify-center leading-none">
                                    {p.champLevel}
                                </span>
                            )}
                            {p.role && !p.champLevel && (
                                <div className="absolute -bottom-1 -right-1 bg-[#1a1a1a] border border-white/10 rounded-md w-6 h-6 flex items-center justify-center shadow-xl z-20">
                                    <RoleIcon role={p.role} width={12} height={12} className="text-brand-500" />
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col min-w-0 text-left">
                        {p.pro ? (
                            <div className="flex flex-col">
                                <Link
                                    to={`/player/${p.pro.slug}`}
                                    className="text-sm font-black text-brand-500 uppercase tracking-tight italic hover:underline truncate"
                                >
                                    {p.pro.name}
                                </Link>
                                {p.gameName && (
                                    <span className="text-3xs font-bold text-white/50 truncate">
                                        {p.gameName}
                                        {p.tagLine ? `#${p.tagLine}` : ''}
                                    </span>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col">
                                <span className="text-sm font-black text-white uppercase tracking-tight italic truncate">
                                    {p.isGhost ? '???' : `${p.gameName}${p.tagLine ? `#${p.tagLine}` : ''}`}
                                </span>
                                {!p.isGhost && p.gameName && (
                                    <Link
                                        to={`/create-profile?ghost_name=${encodeURIComponent(p.gameName)}`}
                                        className="text-[9px] font-black text-brand-500 uppercase tracking-widest hover:underline mt-0.5 whitespace-nowrap"
                                    >
                                        Register on Prosbase
                                    </Link>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </td>

            {mode === 'live' && (
                <>
                    <td className="px-6 py-4">
                        {p.rank ? (
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 flex items-center justify-center shrink-0 p-1 bg-black/20 rounded-full border border-white/5 shadow-inner">
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={rankImage || ''}
                                        className="w-full h-full object-contain"
                                        alt=""
                                    />
                                </div>
                                <div className="flex flex-col text-left">
                                    <span className="text-xs font-black text-[#65e2f3] italic uppercase tracking-tighter leading-none">
                                        {p.rank.tier} {p.rank.division}
                                    </span>
                                    <span className="text-3xs font-bold text-white/50 uppercase mt-1">{p.rank.lp} LP</span>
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
                                        parseInt(wr || '0') >= 50 ? 'text-pb-green' : 'text-pb-redlight',
                                    )}
                                >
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
            )}

            {mode === 'completed' && (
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
                                <span className="text-3xs font-medium text-white/50 tabular-nums">
                                    {csPerMin(p.cs ?? 0, durationSeconds)}/m
                                </span>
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
            )}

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
        </tr>
    )
}
function formatKdaRatio(kills: number, deaths: number, assists: number) {
    const ratio = kdaRatio(kills, deaths, assists)
    return ratio === 'Perfect' ? ratio : `${ratio}:1`
}
function MissingRank() {
    return <span className="text-xs font-bold text-white/50">-</span>
}

function kdaRatio(k: number, d: number, a: number): string {
    if (d === 0) return 'Perfect'
    return ((k + a) / d).toFixed(2)
}

function csPerMin(cs: number, durationSeconds: number): string {
    if (durationSeconds === 0) return '0.0'
    return (cs / (durationSeconds / 60)).toFixed(1)
}
