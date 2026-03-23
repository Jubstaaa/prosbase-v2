import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import {
    fetchChampions,
    fetchChampionDetail,
    fetchRunes,
    itemIcon,
    summonerSpellIcon,
    spellIcon,
    getPerkIcon,
    statShardIcon,
    statShardColor,
    groupItemsByTimestamp,
} from '@/lib/ddragon.ts'
import { cn, timeAgo } from '@/lib/utils.ts'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'

export function ProbuildRow({ build, runes }: { build: any; runes: any[] }) {
    const [isExpanded, setIsExpanded] = useState(false)

    const totalCS = (build.totalMinionsKilled ?? 0) + (build.totalAllyJungleMinionsKilled ?? 0) + (build.totalEnemyJungleMinionsKilled ?? 0)
    const itemIds = [build.item0, build.item1, build.item2, build.item3, build.item4, build.item5].filter((id: number) => id > 0)
    const wardId = build.item6

    return (
        <div className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden">
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex items-center gap-2 lg:gap-3 px-3 lg:px-4 py-2 hover:bg-white/[0.02] transition-colors"
            >
                <div className={cn('w-1 self-stretch rounded-full flex-shrink-0', build.win ? 'bg-pb-green' : 'bg-pb-red')} />

                <div className="relative flex-shrink-0">
                    <ChampionIcon championId={build.championId} size="md" />
                    <span className="absolute -bottom-0.5 -right-0.5 bg-pb-graydark border border-white/10 rounded text-[9px] font-bold w-4 h-4 flex items-center justify-center leading-none">
                        {build.champLevel}
                    </span>
                </div>

                <div className="flex flex-col gap-0.5 flex-shrink-0">
                    <img src={summonerSpellIcon(build.summoner1Id)} className="w-[18px] h-[18px] rounded flex-shrink-0" alt="" />
                    <img src={summonerSpellIcon(build.summoner2Id)} className="w-[18px] h-[18px] rounded flex-shrink-0" alt="" />
                </div>

                <div className="hidden lg:flex flex-col gap-0.5 flex-shrink-0">
                    {build.primaryPerk1 && (
                        <img src={getPerkIcon(build.primaryPerk1, runes)} className="w-[18px] h-[18px] rounded-full flex-shrink-0" alt="" />
                    )}
                    {build.subStyle && (
                        <img src={getPerkIcon(build.subStyle, runes)} className="w-3.5 h-3.5 rounded-full mx-auto flex-shrink-0" alt="" />
                    )}
                </div>

                <div className="flex flex-col items-start min-w-0 w-[90px] lg:w-[110px] flex-shrink-0">
                    <span className="font-bold text-sm truncate max-w-full">{build.rosterName}</span>
                    <span className={cn('text-[11px] font-semibold', build.win ? 'text-pb-green' : 'text-pb-red')}>
                        {build.win ? 'Victory' : 'Defeat'}
                    </span>
                </div>

                <div className="flex items-center gap-0.5 text-sm font-bold flex-shrink-0 tabular-nums">
                    <span>{build.kills}</span>
                    <span className="text-white/25">/</span>
                    <span className="text-pb-red">{build.deaths}</span>
                    <span className="text-white/25">/</span>
                    <span>{build.assists}</span>
                </div>

                <div className="hidden md:flex flex-col items-center flex-shrink-0 w-[36px]">
                    <span className="text-xs font-bold tabular-nums">{totalCS}</span>
                    <span className="text-[9px] text-white/35">CS</span>
                </div>

                <div className="hidden lg:flex items-center gap-0.5 flex-shrink-0">
                    {itemIds.map((id: number, idx: number) => (
                        <img key={idx} src={itemIcon(id)} className="w-[22px] h-[22px] rounded flex-shrink-0" alt="" />
                    ))}
                    {wardId > 0 && (
                        <img src={itemIcon(wardId)} className="w-[18px] h-[18px] rounded opacity-50 flex-shrink-0" alt="" />
                    )}
                </div>

                <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
                    <span className="hidden md:inline text-[10px] font-bold text-brand-500">{build.region}</span>
                    <span className="text-[10px] text-white/30">{timeAgo(build.gameStartTime)}</span>
                    <Icon
                        type="arrow-bottom"
                        className={cn('w-3 h-3 text-white/30 transition-transform', isExpanded && 'rotate-180')}
                    />
                </div>
            </button>

            {isExpanded && (
                <MatchDetail matchId={build.matchId} runes={runes} ownerTeamId={build.teamId} ownerChampionId={build.championId} listingPerks={build} />
            )}
        </div>
    )
}

export function useRunes() {
    return useQuery({
        queryKey: ['ddragon-runes'],
        queryFn: fetchRunes,
        staleTime: Infinity,
    })
}

function MatchDetail({ matchId, runes, ownerTeamId, ownerChampionId, listingPerks }: { matchId: string; runes: any[]; ownerTeamId: number; ownerChampionId: number; listingPerks: any }) {
    const [tab, setTab] = useState<'build' | 'summary'>('build')

    const { data, isLoading } = useQuery({
        queryKey: ['probuild-detail', matchId],
        queryFn: () => api.probuildDetail(matchId),
    })

    if (isLoading) {
        return (
            <div className="flex justify-center py-6 border-t border-white/5">
                <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    if (!data?.teams) return null

    const ownerTeam = data.teams.find((t: any) => t.teamId === ownerTeamId)
    const ownerPlayer = ownerTeam?.players?.find((p: any) => p.championId === ownerChampionId)

    return (
        <div className="border-t border-white/5">
            {ownerPlayer && (
                <div className="flex gap-1 px-4 pt-3 pb-1">
                    <button
                        onClick={() => setTab('build')}
                        className={cn(
                            'px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors',
                            tab === 'build' ? 'bg-brand-500 text-white' : 'bg-pb-grayhover text-white/50 hover:text-white/80',
                        )}
                    >
                        Build
                    </button>
                    <button
                        onClick={() => setTab('summary')}
                        className={cn(
                            'px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors',
                            tab === 'summary' ? 'bg-brand-500 text-white' : 'bg-pb-grayhover text-white/50 hover:text-white/80',
                        )}
                    >
                        Summary
                    </button>
                </div>
            )}

            {tab === 'build' && ownerPlayer && (
                <PlayerBuild player={ownerPlayer} runes={runes} listingPerks={listingPerks} />
            )}

            {tab === 'summary' && data.teams.map((team: any) => (
                <TeamSection
                    key={team.teamId}
                    team={team}
                    runes={runes}
                    isOwnerTeam={team.teamId === ownerTeamId}
                />
            ))}
        </div>
    )
}

function TeamSection({ team, runes, isOwnerTeam }: { team: any; runes: any[]; isOwnerTeam: boolean }) {
    const obj = team.objectives

    return (
        <div className="border-b border-white/5 last:border-b-0">
            <div className={cn(
                'flex items-center justify-between px-4 py-2 text-xs',
                team.win ? 'bg-pb-green/10' : 'bg-pb-red/10',
            )}>
                <div className="flex items-center gap-2">
                    <span className={cn('font-bold', team.win ? 'text-pb-green' : 'text-pb-red')}>
                        {team.win ? 'Victory' : 'Defeat'}
                    </span>
                    <span className="text-white/30">
                        ({team.teamId === 100 ? 'Blue' : 'Red'} Side)
                    </span>
                </div>
                {obj && (
                    <div className="flex items-center gap-2.5 text-[10px] text-white/50">
                        {obj.towerKills > 0 && (
                            <span className="flex items-center gap-0.5">
                                <Icon type="tower" className="w-3 h-3" />
                                {obj.towerKills}
                            </span>
                        )}
                        {obj.dragonKills > 0 && (
                            <span className="flex items-center gap-0.5">
                                <Icon type="dragon" className="w-3 h-3" />
                                {obj.dragonKills}
                            </span>
                        )}
                        {obj.baronKills > 0 && (
                            <span className="flex items-center gap-0.5">
                                <Icon type="baron" className="w-3 h-3" />
                                {obj.baronKills}
                            </span>
                        )}
                        {obj.inhibitorKills > 0 && (
                            <span className="flex items-center gap-0.5">
                                <Icon type="inhibitor" className="w-3 h-3" />
                                {obj.inhibitorKills}
                            </span>
                        )}
                    </div>
                )}
            </div>

            <table className="w-full">
                <thead>
                    <tr className="text-[10px] uppercase text-white/30 font-semibold">
                        <th className="text-left pl-4 py-1 w-[200px]">Player</th>
                        <th className="text-center py-1 w-[80px]">KDA</th>
                        <th className="text-center py-1 w-[50px]">CS</th>
                        <th className="text-center py-1 w-[60px]">DMG</th>
                        <th className="text-center py-1 w-[40px]">VS</th>
                        <th className="text-left py-1">Build</th>
                    </tr>
                </thead>
                <tbody>
                    {(team.players ?? []).map((p: any, i: number) => (
                        <MatchPlayerRow key={i} player={p} runes={runes} />
                    ))}
                </tbody>
            </table>
        </div>
    )
}

const SKILL_LABELS = ['Q', 'W', 'E', 'R']

function PlayerBuild({ player, runes, listingPerks }: { player: any; runes: any[]; listingPerks: any }) {
    const p = player
    const lp = listingPerks

    const { data: champData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const champStringId = useMemo(() => {
        if (!champData) return null
        const champ = Object.values(champData).find(
            (c: any) => parseInt(c.key) === p.championId,
        )
        return (champ as any)?.id ?? null
    }, [champData, p.championId])

    const { data: champDetail } = useQuery({
        queryKey: ['ddragon-champion-detail', champStringId],
        queryFn: () => fetchChampionDetail(champStringId!),
        enabled: !!champStringId,
        staleTime: Infinity,
    })

    const timeline = p.timeline
    const skillLevelUps = useMemo(
        () => timeline?.skillLevelUps?.sort((a: any, b: any) => a.timestamp - b.timestamp) ?? [],
        [timeline],
    )

    const itemGroups = useMemo(
        () => groupItemsByTimestamp(timeline?.itemPurchases ?? []),
        [timeline],
    )

    const primaryTree = useMemo(
        () => runes.find((r: any) => r.id === (p.primaryStyle ?? lp.primaryStyle)),
        [runes, p.primaryStyle, lp.primaryStyle],
    )

    const subTree = useMemo(
        () => runes.find((r: any) => r.id === (p.subStyle ?? lp.subStyle)),
        [runes, p.subStyle, lp.subStyle],
    )

    const ownerPerks = useMemo(() => [
        p.primaryPerk1 ?? lp.primaryPerk1,
        p.primaryPerk2 ?? lp.primaryPerk2,
        p.primaryPerk3 ?? lp.primaryPerk3,
        p.primaryPerk4 ?? lp.primaryPerk4,
        p.subPerk1 ?? lp.subPerk1,
        p.subPerk2 ?? lp.subPerk2,
    ].filter(Boolean) as number[], [p, lp])

    const statShards = useMemo(() => [
        p.runeOffense ?? lp.runeOffense,
        p.runeFlex ?? lp.runeFlex,
        p.runeDefense ?? lp.runeDefense,
    ].filter((v): v is number => v != null), [p, lp])

    const completeItems = [
        p.item0, p.item1, p.item2,
        p.item3, p.item4, p.item5,
    ].filter((id: number) => id > 0)

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-3 p-4 bg-white/[0.02]">
            <div className="flex flex-col items-start gap-4 p-4 rounded-2xl bg-[#181818]">
                {primaryTree && subTree && (
                    <div className="flex gap-4 w-full overflow-auto items-stretch">
                        <RuneTree
                            tree={primaryTree}
                            isPrimary
                            selectedPerks={ownerPerks}
                        />
                        <RuneTree
                            tree={subTree}
                            isPrimary={false}
                            selectedPerks={ownerPerks}
                            statShards={statShards}
                        />
                    </div>
                )}

                {skillLevelUps.length > 0 && (
                    <div className="flex gap-2 w-full">
                        <div className="flex flex-col gap-1 flex-shrink-0">
                            {(champDetail?.spells ?? SKILL_LABELS).map((s: any, i: number) => (
                                <div key={s?.id ?? i} className="h-[46px] flex flex-col items-center justify-center gap-0.5">
                                    {champDetail ? (
                                        <img
                                            src={spellIcon(s.image.full)}
                                            className="w-8 h-8 object-cover border border-[#333] rounded"
                                            alt={s.name}
                                        />
                                    ) : (
                                        <div className="w-8 h-8 bg-pb-grayhover rounded" />
                                    )}
                                    <span className="text-[10px] font-bold text-white/60 leading-none">{SKILL_LABELS[i]}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex overflow-auto gap-1 w-full">
                            {skillLevelUps.map((item: any, index: number) => (
                                <div key={index} className="flex flex-col gap-1 w-full">
                                    {Array.from({ length: 4 }, (_, i) => (
                                        <div
                                            key={i}
                                            className={cn(
                                                'min-w-5 w-auto h-[46px] flex items-center justify-center font-bold text-xs rounded-sm',
                                                item.skillSlot === i + 1
                                                    ? 'bg-pb-grayhover opacity-100'
                                                    : 'bg-pb-grayhover opacity-30',
                                            )}
                                        >
                                            {item.skillSlot === i + 1 && index + 1}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <div className="flex flex-col items-start gap-4 p-4 rounded-2xl bg-[#181818]">
                <div className="w-full flex flex-wrap items-start gap-4">
                    <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden">
                        <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                            Spells
                        </div>
                        <div className="flex px-4 py-3 gap-1">
                            <img src={summonerSpellIcon(player.summoner1Id)} className="w-10 h-10 object-cover border border-[#333] rounded" alt="" />
                            <img src={summonerSpellIcon(player.summoner2Id)} className="w-10 h-10 object-cover border border-[#333] rounded" alt="" />
                        </div>
                    </div>

                    {itemGroups.length > 0 && (
                        <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden">
                            <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                                Starters
                            </div>
                            <div className="flex px-4 py-3 gap-1">
                                {itemGroups[0].map((item: any, i: number) => (
                                    <img
                                        key={i}
                                        src={itemIcon(item.itemId)}
                                        className="w-10 h-10 object-cover border border-[#333] rounded"
                                        alt=""
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {completeItems.length > 0 && (
                    <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden w-full">
                        <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                            Complete Build
                        </div>
                        <div className="flex flex-wrap px-4 py-3 gap-1 items-center">
                            {completeItems.map((id: number, i: number) => (
                                <div key={i} className="flex items-center gap-1">
                                    <img src={itemIcon(id)} className="w-10 h-10 object-cover border border-[#333] rounded" alt="" />
                                    {i < completeItems.length - 1 && (
                                        <Icon type="chevron-double-right" className="w-4 h-4 text-white/30" />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {itemGroups.length > 1 && (
                    <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden w-full">
                        <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                            Build Path
                        </div>
                        <div className="flex px-4 py-3 gap-1 flex-wrap items-center">
                            {itemGroups.slice(1).map((group: any, i: number) => (
                                <div key={i} className="flex items-center gap-1">
                                    <div className="flex p-1 pb-2 flex-col items-center justify-center gap-2 rounded bg-pb-graylight text-xs font-bold leading-none">
                                        <div className="flex gap-1">
                                            {group.map((item: any, j: number) => (
                                                <img
                                                    key={j}
                                                    src={itemIcon(item.itemId)}
                                                    className="w-10 h-10 object-cover border border-[#333] rounded"
                                                    alt=""
                                                />
                                            ))}
                                        </div>
                                        <span className="opacity-80 tabular-nums">
                                            {group[0].minutes}:{group[0].seconds}
                                        </span>
                                    </div>
                                    {i < itemGroups.length - 2 && (
                                        <Icon type="chevron-double-right" className="w-[18px] h-[18px] text-white/30" />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

const RUNE_TREE_COLORS: Record<number, string> = {
    8100: '#F83B52',
    8300: '#26DDEB',
    8000: '#C8AA6E',
    8200: '#9FAF69',
    8400: '#A1D586',
}

function RuneTree({ tree, isPrimary, selectedPerks, statShards }: { tree: any; isPrimary: boolean; selectedPerks: number[]; statShards?: number[] }) {
    const treeColor = RUNE_TREE_COLORS[tree.id] ?? '#AD5CFF'

    return (
        <div className="flex-1 flex flex-col justify-start items-start rounded-xl border border-white/5 overflow-hidden flex-shrink-0 min-w-0">
            <div className="w-full flex px-4 py-2.5 items-center gap-2 bg-[#202020]">
                <img
                    src={getPerkIcon(tree.id, [tree])}
                    className="w-6 h-6 object-contain rounded-full"
                    alt=""
                />
                <span className="text-sm font-bold" style={{ color: treeColor }}>{tree.name}</span>
            </div>

            {isPrimary && tree.slots[0] && (
                <div className="w-full flex justify-center items-center py-2">
                    {tree.slots[0].runes.map((rune: any) => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="p-1 flex-shrink-0" key={rune.id}>
                                <img
                                    src={getPerkIcon(rune.id, [tree])}
                                    className={cn(
                                        'w-14 h-14 object-contain rounded-full',
                                        selected ? '' : 'grayscale opacity-40',
                                    )}
                                    alt={rune.name}
                                />
                            </div>
                        )
                    })}
                </div>
            )}

            <div className="grid grid-cols-3 gap-3 px-4 py-3 w-full">
                {tree.slots.slice(1).flatMap((slot: any) => slot.runes).map((rune: any) => {
                    const selected = selectedPerks.includes(rune.id)
                    return (
                        <div className="flex justify-center" key={rune.id}>
                            <img
                                src={getPerkIcon(rune.id, [tree])}
                                className={cn(
                                    'w-9 h-9 object-contain rounded-full transition-all',
                                    selected ? '' : 'grayscale opacity-40',
                                )}
                                style={selected ? {
                                    border: `1px solid ${treeColor}`,
                                    filter: `drop-shadow(0 0 4px ${treeColor}50)`,
                                } : undefined}
                                alt={rune.name}
                            />
                        </div>
                    )
                })}
            </div>

            {!isPrimary && statShards && statShards.length > 0 && (
                <div className="w-full flex justify-center items-center py-3 border-t border-white/5 gap-6">
                    {statShards.map((shardId, i) => {
                        const icon = statShardIcon(shardId)
                        return icon ? (
                            <img
                                key={i}
                                src={icon}
                                className="w-6 h-6 object-contain rounded-full"
                                style={{ border: `1px solid ${statShardColor(shardId)}` }}
                                alt=""
                            />
                        ) : null
                    })}
                </div>
            )}
        </div>
    )
}

function MatchPlayerRow({ player: p, runes }: { player: any; runes: any[] }) {
    const cs = (p.totalMinionsKilled ?? 0) + (p.totalAllyJungleMinionsKilled ?? 0) + (p.totalEnemyJungleMinionsKilled ?? 0)
    const items = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5].filter((id: number) => id > 0)

    return (
        <tr className="border-t border-white/5 hover:bg-white/[0.02] transition-colors">
            <td className="pl-4 py-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                    <ChampionIcon championId={p.championId} size="sm" />
                    <div className="flex flex-col gap-0.5 flex-shrink-0">
                        <img src={summonerSpellIcon(p.summoner1Id)} className="w-3.5 h-3.5 rounded flex-shrink-0" alt="" />
                        <img src={summonerSpellIcon(p.summoner2Id)} className="w-3.5 h-3.5 rounded flex-shrink-0" alt="" />
                    </div>
                    {p.primaryPerk1 && (
                        <img src={getPerkIcon(p.primaryPerk1, runes)} className="w-4 h-4 rounded-full flex-shrink-0" alt="" />
                    )}
                    <span className="text-xs font-semibold truncate min-w-0">
                        {p.gameName ?? 'Summoner'}
                    </span>
                </div>
            </td>
            <td className="text-center">
                <span className="text-xs font-bold tabular-nums">
                    {p.kills}/{p.deaths}/{p.assists}
                </span>
            </td>
            <td className="text-center">
                <span className="text-xs tabular-nums text-white/70">{cs}</span>
            </td>
            <td className="text-center">
                <span className="text-xs tabular-nums text-white/70">
                    {((p.totalDamageDealtToChampions ?? 0) / 1000).toFixed(1)}k
                </span>
            </td>
            <td className="text-center">
                <span className="text-xs tabular-nums text-white/70">{p.visionScore ?? 0}</span>
            </td>
            <td className="py-1.5">
                <div className="flex items-center gap-0.5">
                    {items.map((id: number, idx: number) => (
                        <img key={idx} src={itemIcon(id)} className="w-[18px] h-[18px] rounded flex-shrink-0" alt="" />
                    ))}
                    {p.item6 > 0 && (
                        <img src={itemIcon(p.item6)} className="w-3.5 h-3.5 rounded opacity-50 flex-shrink-0" alt="" />
                    )}
                </div>
            </td>
        </tr>
    )
}
