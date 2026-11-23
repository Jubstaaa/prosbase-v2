import { RoleIcon } from '@/components/role-icon.tsx'
import { type DdragonChampion, summonerSpellIcon, getChampionIcon } from '@/lib/ddragon.ts'
import { getPlayerImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { Link } from 'react-router'
import type { ScoreboardPlayer } from './match-scoreboard.types.ts'

export function PlayerIdentityCell({ player: p, champ }: { player: ScoreboardPlayer; champ: DdragonChampion | undefined }) {
    return (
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
                            src={getPlayerImage(p.pro?.photo ?? null, SMALL_IMAGE_WIDTH)}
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

                <PlayerName player={p} />
            </div>
        </td>
    )
}

function PlayerName({ player: p }: { player: ScoreboardPlayer }) {
    return (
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
    )
}
