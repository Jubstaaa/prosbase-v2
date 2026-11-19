import { useState, useMemo, memo } from 'react'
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
    type DdragonRuneTree,
} from '@/lib/ddragon.ts'
import { cn, timeAgo, matchEndedAt, getPlayerImage, formatDuration } from '@/lib/utils.ts'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { Icon } from '@/components/icons.tsx'
import { MatchScoreboard } from '@/features/probuilds/match-scoreboard.tsx'

import type { ScoreboardTeam } from '@/features/probuilds/match-scoreboard.types.ts'
import type { ProbuildDetailPlayer, ProbuildListRow } from '@prosbase/types'
import { Spinner } from '@heroui/react'

type ListingPerks = Pick<ProbuildListRow, 'primaryStyle' | 'primaryPerk1' | 'subStyle'>

function ownedItems(items: Array<number | null>) {
    return items.filter((id): id is number => id != null && id > 0)
}

export const ProbuildRow = memo(function ProbuildRow({ build, runes }: { build: ProbuildListRow; runes: DdragonRuneTree[] }) {
    const [isExpanded, setIsExpanded] = useState(false)

    const totalCS = (build.totalMinionsKilled ?? 0) + (build.totalAllyJungleMinionsKilled ?? 0) + (build.totalEnemyJungleMinionsKilled ?? 0)
    const itemIds = ownedItems([build.item0, build.item1, build.item2, build.item3, build.item4, build.item5])
    const roleBoundItem = build.roleBoundItem ?? 0
    const wardId = build.item6 ?? 0

    return (
        <div className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden">
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex items-center gap-2 lg:gap-3 px-3 lg:px-4 py-2 hover:bg-white/[0.02] transition-colors"
            >
                <div className={cn('w-1 self-stretch rounded-full flex-shrink-0', build.win ? 'bg-pb-green' : 'bg-pb-red')} />

                <div className="flex items-center gap-1 flex-shrink-0">
                    <div className="w-8 h-8 rounded-full overflow-hidden border border-white/10 bg-pb-grayhover flex-shrink-0">
                        <img
                            referrerPolicy="no-referrer"
                            src={getPlayerImage(build.playerPhoto ?? null)}
                            className="w-full h-full object-cover object-top"
                            width={32}
                            height={32}
                            loading="lazy"
                            alt=""
                        />
                    </div>
                    <div className="relative flex-shrink-0">
                        <ChampionIcon championId={build.championId} size="md" />
                        <span className="absolute -bottom-0.5 -right-0.5 bg-pb-graydark border border-white/10 rounded text-[9px] font-bold w-4 h-4 flex items-center justify-center leading-none">
                            {build.champLevel}
                        </span>
                    </div>
                </div>

                <div className="flex flex-col gap-0.5 flex-shrink-0">
                    <img
                        referrerPolicy="no-referrer"
                        src={summonerSpellIcon(build.summoner1Id ?? 0)}
                        className="w-[18px] h-[18px] rounded flex-shrink-0"
                        width={18}
                        height={18}
                        loading="lazy"
                        alt=""
                    />
                    <img
                        referrerPolicy="no-referrer"
                        src={summonerSpellIcon(build.summoner2Id ?? 0)}
                        className="w-[18px] h-[18px] rounded flex-shrink-0"
                        width={18}
                        height={18}
                        loading="lazy"
                        alt=""
                    />
                </div>

                <div className="hidden lg:flex flex-col gap-0.5 flex-shrink-0">
                    {build.primaryPerk1 && (
                        <img
                            referrerPolicy="no-referrer"
                            src={getPerkIcon(build.primaryPerk1, runes)}
                            className="w-[18px] h-[18px] rounded-full flex-shrink-0"
                            width={18}
                            height={18}
                            loading="lazy"
                            alt=""
                        />
                    )}
                    {build.subStyle && (
                        <img
                            referrerPolicy="no-referrer"
                            src={getPerkIcon(build.subStyle, runes)}
                            className="w-3.5 h-3.5 rounded-full mx-auto flex-shrink-0"
                            width={14}
                            height={14}
                            loading="lazy"
                            alt=""
                        />
                    )}
                </div>

                <div className="flex flex-col items-start min-w-0 w-[90px] lg:w-[110px] shrink lg:shrink-0">
                    <span className="font-bold text-sm truncate max-w-full">{build.rosterName}</span>
                    <span className={cn('text-2xs font-semibold', build.win ? 'text-pb-green' : 'text-pb-redlight')}>
                        {build.win ? 'Victory' : 'Defeat'}
                    </span>
                </div>

                <div className="flex items-center gap-0.5 text-sm font-bold flex-shrink-0 tabular-nums">
                    <span>{build.kills}</span>
                    <span className="text-white/50">/</span>
                    <span className="text-pb-redlight">{build.deaths}</span>
                    <span className="text-white/50">/</span>
                    <span>{build.assists}</span>
                </div>

                <div className="hidden md:flex flex-col items-center flex-shrink-0 w-[36px]">
                    <span className="text-xs font-bold tabular-nums">{totalCS}</span>
                    <span className="text-3xs text-white/50">CS</span>
                </div>

                <div className="hidden lg:flex items-center gap-0.5 flex-shrink-0">
                    {itemIds.map((id, idx) => (
                        <img
                            referrerPolicy="no-referrer"
                            key={idx}
                            src={itemIcon(id)}
                            className="w-[22px] h-[22px] rounded flex-shrink-0"
                            width={22}
                            height={22}
                            loading="lazy"
                            alt=""
                        />
                    ))}
                    {roleBoundItem > 0 && (
                        <img
                            referrerPolicy="no-referrer"
                            src={itemIcon(roleBoundItem)}
                            className="w-[18px] h-[18px] rounded opacity-70 flex-shrink-0"
                            width={18}
                            height={18}
                            loading="lazy"
                            title="Role Bound"
                            alt=""
                        />
                    )}
                    {wardId > 0 && (
                        <img
                            referrerPolicy="no-referrer"
                            src={itemIcon(wardId)}
                            className="w-[18px] h-[18px] rounded opacity-50 flex-shrink-0"
                            width={18}
                            height={18}
                            loading="lazy"
                            alt=""
                        />
                    )}
                </div>

                <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
                    <span className="hidden md:inline text-3xs font-bold text-brand-500">{build.region}</span>
                    {build.gameDurationMinutes != null && (
                        <span className="hidden sm:inline text-3xs text-white/50 tabular-nums">
                            {formatDuration(build.gameDurationMinutes * 60 + (build.gameDurationSeconds ?? 0))}
                        </span>
                    )}
                    <span className="text-3xs text-white/50">
                        {timeAgo(matchEndedAt(build.gameStartTime, build.gameDurationMinutes, build.gameDurationSeconds))}
                    </span>
                    <Icon type="arrow-bottom" className={cn('w-3 h-3 text-white/30 transition-transform', isExpanded && 'rotate-180')} />
                </div>
            </button>

            {isExpanded && <MatchDetail matchId={build.matchId} runes={runes} ownerMatchInfoId={build.matchInfoId} listingPerks={build} />}
        </div>
    )
})

export function useRunes() {
    return useQuery({
        queryKey: ['ddragon-runes'],
        queryFn: fetchRunes,
        staleTime: Infinity,
    })
}

function MatchDetail({
    matchId,
    runes,
    ownerMatchInfoId,
    listingPerks,
}: {
    matchId: string
    runes: DdragonRuneTree[]
    ownerMatchInfoId: number
    listingPerks: ListingPerks
}) {
    const [tab, setTab] = useState<'build' | 'summary'>('build')

    const { data, isLoading } = useQuery({
        queryKey: ['probuild-detail', matchId],
        queryFn: () => api.probuildDetail(matchId),
    })

    const { data: champions } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const scoreboardTeams = useMemo<ScoreboardTeam[]>(() => {
        if (!data?.teams) return []
        const durationSeconds =
            data.gameDurationMinutes != null ? data.gameDurationMinutes * 60 + (data.gameDurationSeconds ?? 0) : undefined
        return data.teams.map((team) => ({
            teamId: team.teamId,
            win: team.win,
            durationSeconds,
            objectives: team.objectives
                ? {
                      towerKills: team.objectives.towerKills,
                      dragonKills: team.objectives.dragonKills,
                      baronKills: team.objectives.baronKills,
                      inhibitorKills: team.objectives.inhibitorKills,
                      riftHeraldKills: team.objectives.riftHeraldKills,
                      voidMonsterKills: team.objectives.voidMonsterKills,
                  }
                : undefined,
            bans: [team.objectives?.ban1, team.objectives?.ban2, team.objectives?.ban3, team.objectives?.ban4, team.objectives?.ban5]
                .filter((id): id is number => id != null && id > 0)
                .map((id) => ({ championId: id })),
            players: team.players.map((p) => {
                const cs = (p.totalMinionsKilled ?? 0) + (p.totalAllyJungleMinionsKilled ?? 0) + (p.totalEnemyJungleMinionsKilled ?? 0)
                const items = ownedItems([p.item0, p.item1, p.item2, p.item3, p.item4, p.item5])
                const isGhost = !p.gameName
                return {
                    championId: p.championId ?? 0,
                    champLevel: p.champLevel ?? undefined,
                    spell1Id: p.summoner1Id ?? 0,
                    spell2Id: p.summoner2Id ?? 0,
                    mainRuneId: p.primaryPerk1 ?? undefined,
                    subStyleId: p.subStyle ?? undefined,
                    gameName: p.gameName ?? '',
                    tagLine: p.tagLine,
                    role: p.teamPosition ?? undefined,
                    kda: { kills: p.kills ?? 0, deaths: p.deaths ?? 0, assists: p.assists ?? 0 },
                    cs,
                    damage: p.totalDamageDealtToChampions ?? undefined,
                    visionScore: p.visionScore ?? undefined,
                    goldEarned: p.goldEarned ?? undefined,
                    items,
                    wardItem: p.item6 ?? undefined,
                    roleBoundItem: p.roleBoundItem ?? undefined,
                    isGhost,
                    pro: p.rosterName
                        ? {
                              name: p.rosterName,
                              slug: p.playerSlug ?? '',
                              role: p.teamPosition ?? '',
                              photo: p.playerPhoto,
                          }
                        : undefined,
                }
            }),
        }))
    }, [data])

    if (isLoading) {
        return (
            <div className="flex justify-center py-6 border-t border-white/5">
                <Spinner color="current" className="size-5 text-brand-500" />
            </div>
        )
    }

    if (!data?.teams) return null

    const ownerPlayer = data.teams.flatMap((t) => t.players).find((p) => p.id === ownerMatchInfoId)

    return (
        <div className="border-t border-white/5">
            {ownerPlayer && (
                <div className="flex gap-1.5 px-4 pt-3 pb-1">
                    <button
                        onClick={() => setTab('build')}
                        className={cn(
                            'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                            tab === 'build' ? 'bg-brand-700 text-white' : 'bg-pb-grayhover text-white/50 hover:text-white/80',
                        )}
                    >
                        Build
                    </button>
                    <button
                        onClick={() => setTab('summary')}
                        className={cn(
                            'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                            tab === 'summary' ? 'bg-brand-700 text-white' : 'bg-pb-grayhover text-white/50 hover:text-white/80',
                        )}
                    >
                        Summary
                    </button>
                </div>
            )}

            {tab === 'build' && ownerPlayer && <PlayerBuild player={ownerPlayer} runes={runes} listingPerks={listingPerks} />}

            {tab === 'summary' && (
                <div className="p-3">
                    <MatchScoreboard teams={scoreboardTeams} mode="completed" champions={champions ?? {}} runes={runes} />
                </div>
            )}
        </div>
    )
}

const SKILL_LABELS = ['Q', 'W', 'E', 'R']

function PlayerBuild({
    player,
    runes,
    listingPerks,
}: {
    player: ProbuildDetailPlayer
    runes: DdragonRuneTree[]
    listingPerks: ListingPerks
}) {
    const p = player
    const lp = listingPerks

    const { data: champData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const champStringId = useMemo(() => {
        if (!champData) return null
        const champ = Object.values(champData).find((c) => parseInt(c.key) === p.championId)
        return champ?.id ?? null
    }, [champData, p.championId])

    const { data: champDetail } = useQuery({
        queryKey: ['ddragon-champion-detail', champStringId],
        queryFn: () => fetchChampionDetail(champStringId!),
        enabled: !!champStringId,
        staleTime: Infinity,
    })

    const timeline = p.timeline
    const skillLevelUps = useMemo(() => [...(timeline?.skillLevelUps ?? [])].sort((a, b) => a.timestamp - b.timestamp), [timeline])

    const itemGroups = useMemo(() => groupItemsByTimestamp(timeline?.itemPurchases ?? []), [timeline])

    const primaryTree = useMemo(
        () => runes.find((r) => r.id === (p.primaryStyle ?? lp.primaryStyle)),
        [runes, p.primaryStyle, lp.primaryStyle],
    )

    const subTree = useMemo(() => runes.find((r) => r.id === (p.subStyle ?? lp.subStyle)), [runes, p.subStyle, lp.subStyle])

    const ownerPerks = useMemo(
        () =>
            [p.primaryPerk1 ?? lp.primaryPerk1, p.primaryPerk2, p.primaryPerk3, p.primaryPerk4, p.subPerk1, p.subPerk2].filter(
                Boolean,
            ) as number[],
        [p, lp],
    )

    const statShards = useMemo(() => [p.runeOffense, p.runeFlex, p.runeDefense].filter((v): v is number => v != null), [p])

    const completeItems = ownedItems([p.item0, p.item1, p.item2, p.item3, p.item4, p.item5])
    const roleBoundItem = p.roleBoundItem ?? 0

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-3 p-4 bg-white/[0.02]">
            <div className="flex flex-col items-start gap-4 p-4 rounded-2xl bg-[#181818]">
                {primaryTree && subTree && (
                    <div className="flex gap-4 w-full overflow-auto items-stretch">
                        <RuneTree tree={primaryTree} isPrimary selectedPerks={ownerPerks} />
                        <RuneTree tree={subTree} isPrimary={false} selectedPerks={ownerPerks} statShards={statShards} />
                    </div>
                )}

                {skillLevelUps.length > 0 && (
                    <div className="flex gap-2 w-full">
                        <div className="flex flex-col gap-1 flex-shrink-0">
                            {(champDetail?.spells ?? SKILL_LABELS).map((s, i) => (
                                <div
                                    key={typeof s === 'string' ? i : s.id}
                                    className="h-[46px] flex flex-col items-center justify-center gap-0.5"
                                >
                                    {typeof s !== 'string' ? (
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={spellIcon(s.image.full)}
                                            className="w-8 h-8 object-cover border border-[#333] rounded"
                                            alt={s.name}
                                        />
                                    ) : (
                                        <div className="w-8 h-8 bg-pb-grayhover rounded" />
                                    )}
                                    <span className="text-3xs font-bold text-white/60 leading-none">{SKILL_LABELS[i]}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex overflow-auto gap-1 w-full">
                            {skillLevelUps.map((item, index) => (
                                <div key={index} className="flex flex-col gap-1 w-full">
                                    {Array.from({ length: 4 }, (_, i) => (
                                        <div
                                            key={i}
                                            className={cn(
                                                'min-w-5 w-auto h-[46px] flex items-center justify-center font-bold text-xs rounded-sm',
                                                item.skillSlot === i + 1 ? 'bg-pb-grayhover opacity-100' : 'bg-pb-grayhover opacity-30',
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
                            <img
                                referrerPolicy="no-referrer"
                                src={summonerSpellIcon(p.summoner1Id ?? 0)}
                                className="w-10 h-10 object-cover border border-[#333] rounded"
                                alt=""
                            />
                            <img
                                referrerPolicy="no-referrer"
                                src={summonerSpellIcon(p.summoner2Id ?? 0)}
                                className="w-10 h-10 object-cover border border-[#333] rounded"
                                alt=""
                            />
                        </div>
                    </div>

                    {itemGroups.length > 0 && (
                        <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden">
                            <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                                Starters
                            </div>
                            <div className="flex px-4 py-3 gap-1">
                                {itemGroups[0].map((item, i) => (
                                    <img
                                        referrerPolicy="no-referrer"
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
                            {completeItems.map((id, i) => (
                                <div key={i} className="flex items-center gap-1">
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={itemIcon(id)}
                                        className="w-10 h-10 object-cover border border-[#333] rounded"
                                        alt=""
                                    />
                                    {(i < completeItems.length - 1 || roleBoundItem > 0) && (
                                        <Icon type="chevron-double-right" className="w-4 h-4 text-white/30" />
                                    )}
                                </div>
                            ))}
                            {roleBoundItem > 0 && (
                                <img
                                    referrerPolicy="no-referrer"
                                    src={itemIcon(roleBoundItem)}
                                    className="w-9 h-9 object-cover border border-[#333] rounded opacity-70"
                                    title="Role Bound"
                                    alt=""
                                />
                            )}
                        </div>
                    </div>
                )}

                {itemGroups.length > 1 && (
                    <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden w-full">
                        <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                            Build Path
                        </div>
                        <div className="flex px-4 py-3 gap-1 flex-wrap items-center">
                            {itemGroups.slice(1).map((group, i) => (
                                <div key={i} className="flex items-center gap-1">
                                    <div className="flex p-1 pb-2 flex-col items-center justify-center gap-2 rounded bg-pb-graylight text-xs font-bold leading-none">
                                        <div className="flex gap-1">
                                            {group.map((item, j) => (
                                                <img
                                                    referrerPolicy="no-referrer"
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

function RuneTree({
    tree,
    isPrimary,
    selectedPerks,
    statShards,
}: {
    tree: DdragonRuneTree
    isPrimary: boolean
    selectedPerks: number[]
    statShards?: number[]
}) {
    const treeColor = RUNE_TREE_COLORS[tree.id] ?? '#AD5CFF'

    return (
        <div className="flex-1 flex flex-col justify-start items-start rounded-xl border border-white/5 overflow-hidden flex-shrink-0 min-w-0">
            <div className="w-full flex px-4 py-2.5 items-center gap-2 bg-[#202020]">
                <img
                    referrerPolicy="no-referrer"
                    src={getPerkIcon(tree.id, [tree])}
                    className="w-6 h-6 object-contain rounded-full"
                    alt=""
                />
                <span className="text-sm font-bold" style={{ color: treeColor }}>
                    {tree.name}
                </span>
            </div>

            {isPrimary && tree.slots[0] && (
                <div className="w-full flex justify-center items-center py-2">
                    {tree.slots[0].runes.map((rune) => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="p-1 flex-shrink-0" key={rune.id}>
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getPerkIcon(rune.id, [tree])}
                                    className={cn('w-14 h-14 object-contain rounded-full', selected ? '' : 'grayscale opacity-40')}
                                    alt={rune.name}
                                />
                            </div>
                        )
                    })}
                </div>
            )}

            <div className="grid grid-cols-3 gap-3 px-4 py-3 w-full">
                {tree.slots
                    .slice(1)
                    .flatMap((slot) => slot.runes)
                    .filter((rune) => rune.id >= 8000)
                    .map((rune) => {
                        const selected = selectedPerks.includes(rune.id)
                        return (
                            <div className="flex justify-center" key={rune.id}>
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getPerkIcon(rune.id, [tree])}
                                    className={cn(
                                        'w-9 h-9 object-contain rounded-full transition-all',
                                        selected ? '' : 'grayscale opacity-40',
                                    )}
                                    style={
                                        selected
                                            ? {
                                                  border: `1px solid ${treeColor}`,
                                                  filter: `drop-shadow(0 0 4px ${treeColor}50)`,
                                              }
                                            : undefined
                                    }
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
                                referrerPolicy="no-referrer"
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
