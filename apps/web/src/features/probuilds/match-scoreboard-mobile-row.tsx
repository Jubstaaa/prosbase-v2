import { type DdragonRuneTree, type DdragonChampion, getPerkIcon, summonerSpellIcon, getChampionIcon, itemIcon } from '@/lib/ddragon.ts'
import { getPlayerImage, getRankImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { winRate } from '@/lib/format.ts'
import { cn } from '@/lib/cn.ts'
import { Link } from 'react-router'
import { DamageBar } from './match-scoreboard-damage-bar.tsx'
import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

export function MobilePlayerRow({
    player: p,
    mode,
    runes,
    maxDamage,
    getChampById,
}: {
    player: ScoreboardPlayer
    mode: 'live' | 'completed'
    runes: DdragonRuneTree[]
    maxDamage: number
    getChampById: (key: number) => DdragonChampion | undefined
}) {
    const champ = getChampById(p.championId)
    const mainRune = p.mainRuneId ? getPerkIcon(p.mainRuneId, runes) : null
    const rankImage = p.rank ? getRankImage(p.rank.tier) : null
    const wr = p.rank ? winRate(p.rank.wins, p.rank.losses) : null

    return (
        <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-white/[0.02] transition-all">
            <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex flex-col gap-0.5">
                    <img referrerPolicy="no-referrer" src={summonerSpellIcon(p.spell1Id)} className="w-4 h-4 rounded" alt="" />
                    <img referrerPolicy="no-referrer" src={summonerSpellIcon(p.spell2Id)} className="w-4 h-4 rounded" alt="" />
                </div>
                <div className="w-7 h-7 rounded-full overflow-hidden border border-white/10 bg-pb-grayhover shrink-0">
                    <img
                        referrerPolicy="no-referrer"
                        src={getPlayerImage(p.pro?.photo ?? null, SMALL_IMAGE_WIDTH)}
                        className="w-full h-full object-cover object-top"
                        alt=""
                    />
                </div>
                <div className="relative">
                    <div className="w-10 h-10 rounded-lg overflow-hidden border border-white/10">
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
                        <span className="absolute -bottom-0.5 -right-0.5 bg-pb-graydark border border-white/10 rounded text-[8px] font-bold w-4 h-4 flex items-center justify-center leading-none">
                            {p.champLevel}
                        </span>
                    )}
                </div>
                {mainRune && <img referrerPolicy="no-referrer" src={mainRune} className="w-5 h-5 rounded-full shrink-0" alt="" />}
            </div>

            <div className="flex flex-col min-w-0 flex-1">
                {p.pro ? (
                    <Link
                        to={`/player/${p.pro.slug}`}
                        className="text-xs font-black text-brand-500 uppercase tracking-tight italic hover:underline truncate"
                    >
                        {p.pro.name}
                    </Link>
                ) : (
                    <span className="text-xs font-bold text-white truncate">
                        {p.isGhost ? '???' : `${p.gameName}${p.tagLine ? `#${p.tagLine}` : ''}`}
                    </span>
                )}

                {mode === 'completed' && p.kda && (
                    <div className="flex items-center gap-2">
                        <span className="text-3xs font-bold tabular-nums text-white/60">
                            {p.kda.kills}/{p.kda.deaths}/{p.kda.assists}
                            {p.cs !== undefined && <span className="text-white/50 ml-1">{p.cs} CS</span>}
                        </span>
                        <DamageBar damage={p.damage ?? 0} maxDamage={maxDamage} className="w-10 h-3" />
                    </div>
                )}

                {mode === 'live' && p.rank && (
                    <div className="flex items-center gap-1.5">
                        <img referrerPolicy="no-referrer" src={rankImage || ''} className="w-4 h-4 object-contain" alt="" />
                        <span className="text-3xs font-bold text-[#65e2f3] uppercase">
                            {p.rank.tier} {p.rank.division}
                        </span>
                        <span className="text-3xs text-white/50">{p.rank.lp} LP</span>
                        <span className={cn('text-3xs font-bold', parseInt(wr || '0') >= 50 ? 'text-pb-green' : 'text-pb-redlight')}>
                            {wr}
                        </span>
                    </div>
                )}

                {mode === 'live' && !p.rank && <span className="text-3xs font-bold text-white/50">-</span>}
            </div>

            {mode === 'completed' && p.items && (
                <div className="flex items-center gap-0.5 shrink-0">
                    {p.items.slice(0, 3).map((id, idx) => (
                        <img referrerPolicy="no-referrer" key={idx} src={itemIcon(id)} className="w-[18px] h-[18px] rounded" alt="" />
                    ))}
                    {p.items.length > 3 && <span className="text-3xs text-white/50 font-bold">+{p.items.length - 3}</span>}
                </div>
            )}
        </div>
    )
}
