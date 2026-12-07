import { Link } from 'react-router'

import type { DdragonChampion, DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { cn } from '@/lib/cn.ts'
import { winRate } from '@/lib/format.ts'
import { getPlayerImage, getRankImage } from '@/lib/images.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

import { DamageBar } from './match-scoreboard-damage-bar.tsx'

export function MobilePlayerRow({
    getChampById,
    maxDamage,
    mode,
    player: p,
    runes,
}: {
    getChampById: (key: number) => DdragonChampion | undefined
    maxDamage: number
    mode: 'completed' | 'live'
    player: ScoreboardPlayer
    runes: DdragonRuneTree[]
}) {
    const ddragon = useDdragon()
    const champ = getChampById(p.championId)
    const mainRune = p.mainRuneId ? ddragon.perk(p.mainRuneId, runes) : null
    const rankImage = p.rank ? getRankImage(p.rank.tier) : null
    const wr = p.rank ? winRate(p.rank.wins, p.rank.losses) : null

    return (
        <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-white/[0.02] transition-all">
            <MobileIdentity champ={champ} mainRune={mainRune} p={p} />

            <MobileDetails
                maxDamage={maxDamage}
                mode={mode}
                p={p}
                rankImage={rankImage}
                wr={wr}
            />

            {mode === 'completed' && p.items && <MobileItems items={p.items} />}
        </div>
    )
}

function MobileDetails({
    maxDamage,
    mode,
    p,
    rankImage,
    wr,
}: {
    maxDamage: number
    mode: 'completed' | 'live'
    p: ScoreboardPlayer
    rankImage: null | string
    wr: null | string
}) {
    return (
        <div className="flex flex-col min-w-0 flex-1">
            {p.pro ? (
                <Link
                    className="text-xs font-black text-brand-500 uppercase tracking-tight italic hover:underline truncate"
                    to={`/player/${p.pro.slug}`}>
                    {p.pro.name}
                </Link>
            ) : (
                <span className="text-xs font-bold text-white truncate">
                    {p.isGhost
                        ? '???'
                        : `${p.gameName}${p.tagLine ? `#${p.tagLine}` : ''}`}
                </span>
            )}

            {mode === 'completed' && p.kda && (
                <div className="flex items-center gap-2">
                    <span className="text-3xs font-bold tabular-nums text-white/60">
                        {p.kda.kills}/{p.kda.deaths}/{p.kda.assists}
                        {p.cs !== undefined && (
                            <span className="text-white/50 ml-1">
                                {p.cs} CS
                            </span>
                        )}
                    </span>
                    <DamageBar
                        className="w-10 h-3"
                        damage={p.damage ?? 0}
                        maxDamage={maxDamage}
                    />
                </div>
            )}

            {mode === 'live' && p.rank && (
                <div className="flex items-center gap-1.5">
                    <img
                        alt=""
                        className="w-4 h-4 object-contain"
                        referrerPolicy="no-referrer"
                        src={rankImage || ''}
                    />
                    <span className="text-3xs font-bold text-[#65e2f3] uppercase">
                        {p.rank.tier} {p.rank.division}
                    </span>
                    <span className="text-3xs text-white/50">
                        {p.rank.lp} LP
                    </span>
                    <span
                        className={cn(
                            'text-3xs font-bold',
                            parseInt(wr || '0') >= 50
                                ? 'text-pb-green'
                                : 'text-pb-redlight'
                        )}>
                        {wr}
                    </span>
                </div>
            )}

            {mode === 'live' && !p.rank && (
                <span className="text-3xs font-bold text-white/50">-</span>
            )}
        </div>
    )
}

function MobileIdentity({
    champ,
    mainRune,
    p,
}: {
    champ: DdragonChampion | undefined
    mainRune: null | string
    p: ScoreboardPlayer
}) {
    const ddragon = useDdragon()
    return (
        <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex flex-col gap-0.5">
                <img
                    alt=""
                    className="w-4 h-4 rounded"
                    referrerPolicy="no-referrer"
                    src={ddragon.summonerSpell(p.spell1Id)}
                />
                <img
                    alt=""
                    className="w-4 h-4 rounded"
                    referrerPolicy="no-referrer"
                    src={ddragon.summonerSpell(p.spell2Id)}
                />
            </div>
            <div className="w-7 h-7 rounded-full overflow-hidden border border-white/10 bg-pb-grayhover shrink-0">
                <img
                    alt=""
                    className="w-full h-full object-cover object-top"
                    referrerPolicy="no-referrer"
                    src={getPlayerImage(p.pro?.photo ?? null)}
                />
            </div>
            <div className="relative">
                <div className="w-10 h-10 rounded-lg overflow-hidden border border-white/10">
                    {champ ? (
                        <img
                            alt=""
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            src={ddragon.champion(champ.image.full)}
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
            {mainRune && (
                <img
                    alt=""
                    className="w-5 h-5 rounded-full shrink-0"
                    referrerPolicy="no-referrer"
                    src={mainRune}
                />
            )}
        </div>
    )
}

function MobileItems({ items }: { items: number[] }) {
    const ddragon = useDdragon()
    return (
        <div className="flex items-center gap-0.5 shrink-0">
            {items.slice(0, 3).map((id, idx) => (
                <img
                    alt=""
                    className="w-[18px] h-[18px] rounded"
                    key={idx}
                    referrerPolicy="no-referrer"
                    src={ddragon.item(id)}
                />
            ))}
            {items.length > 3 && (
                <span className="text-3xs text-white/50 font-bold">
                    +{items.length - 3}
                </span>
            )}
        </div>
    )
}
