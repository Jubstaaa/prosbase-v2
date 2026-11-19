import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { getChampionIcon, summonerSpellIcon, getPerkIcon, itemIcon, type DdragonChampion, type DdragonRuneTree } from '@/lib/ddragon.ts'
import { cn, getRankImage, winRate, getPlayerImage, formatNumber, kdaRatio, csPerMin } from '@/lib/utils.ts'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'

import { MatchSummary } from './match-team-summary.tsx'
import type { MatchScoreboardProps, ScoreboardTeam, ScoreboardPlayer } from './match-scoreboard.types.ts'

export function MatchScoreboard({ teams, mode, champions, runes, header }: MatchScoreboardProps) {
    const getChampById = (key: number) => Object.values(champions ?? {}).find((c) => Number(c.key) === key)

    const maxDamage = useMemo(() => {
        const damages = teams.flatMap((t) => t.players.map((p) => p.damage ?? 0))
        return damages.length > 0 ? Math.max(...damages) : 0
    }, [teams])

    return (
        <div className="flex flex-col gap-6">
            {header}
            <MatchSummary teams={teams} champions={champions} />
            {teams.map((team) => (
                <TeamCard key={team.teamId} team={team} mode={mode} runes={runes} maxDamage={maxDamage} getChampById={getChampById} />
            ))}
        </div>
    )
}

function TeamCard({
    team,
    mode,
    runes,
    maxDamage,
    getChampById,
}: {
    team: ScoreboardTeam
    mode: 'live' | 'completed'
    runes: DdragonRuneTree[]
    maxDamage: number
    getChampById: (key: number) => DdragonChampion | undefined
}) {
    const isBlue = team.teamId === 100

    return (
        <div className="bg-pb-graymid rounded-[32px] overflow-hidden border border-white/[0.02] shadow-2xl">
            <div
                className={cn(
                    'flex items-center gap-2 px-4 lg:px-8 py-3 border-b',
                    isBlue ? 'bg-pb-blue/5 border-pb-blue/10' : 'bg-pb-red/5 border-pb-red/10',
                )}
            >
                <div
                    className={cn(
                        'px-3 lg:px-4 py-1 rounded-lg text-2xs font-black text-white uppercase tracking-[0.2em] italic shadow-lg',
                        isBlue ? 'bg-pb-blue' : 'bg-pb-red',
                    )}
                >
                    {isBlue ? 'Blue Team' : 'Red Team'}
                </div>
                {team.win !== undefined && (
                    <span
                        className={cn(
                            'text-3xs font-black uppercase tracking-widest italic',
                            team.win ? 'text-pb-green' : 'text-pb-redlight',
                        )}
                    >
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
                                            <Icon type="score" className="w-3 h-3" />
                                            KDA
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="minion" className="w-3 h-3" />
                                            CS
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="kill-participation" className="w-3 h-3" />
                                            DMG
                                        </span>
                                    </th>
                                    <th className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center gap-1">
                                            <Icon type="vision" className="w-3 h-3" />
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
                                key={i}
                                player={p}
                                mode={mode}
                                runes={runes}
                                maxDamage={maxDamage}
                                durationSeconds={team.durationSeconds}
                                getChampById={getChampById}
                            />
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="lg:hidden flex flex-col divide-y divide-white/[0.03]">
                {team.players.map((p, i) => (
                    <MobilePlayerRow key={i} player={p} mode={mode} runes={runes} maxDamage={maxDamage} getChampById={getChampById} />
                ))}
            </div>
        </div>
    )
}

function PlayerRow({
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

function MobilePlayerRow({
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
                        src={getPlayerImage(p.pro?.photo ?? null)}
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

function DamageBar({ damage, maxDamage, className }: { damage: number; maxDamage: number; className?: string }) {
    const width = maxDamage > 0 ? Math.min(100, (damage / maxDamage) * 100) : 0

    return (
        <div className={cn('relative w-16 h-4 mx-auto rounded bg-[#cd3e3e]/20', className)}>
            <div className="absolute inset-y-0 left-0 rounded bg-[#cd3e3e]" style={{ width: `${width}%` }} />
            <span className="relative z-10 flex items-center justify-center h-full text-[10px] font-bold tabular-nums text-white">
                {formatNumber(damage)}
            </span>
        </div>
    )
}

function formatKdaRatio(kills: number, deaths: number, assists: number) {
    const ratio = kdaRatio(kills, deaths, assists)
    return ratio === 'Perfect' ? ratio : `${ratio}:1`
}

function MissingRank() {
    return <span className="text-xs font-bold text-white/50">-</span>
}
