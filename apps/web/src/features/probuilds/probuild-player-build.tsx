import type {
    ProbuildDetailPlayer,
    ProbuildListRow,
} from '@prosbase/shared/player'

import { useMemo } from 'react'

import { Icon } from '@/components/icons/icon.tsx'
import { cn } from '@/lib/cn.ts'
import {
    type DdragonRuneTree,
    groupItemsByTimestamp,
    itemIcon,
    spellIcon,
    summonerSpellIcon,
} from '@/lib/lol/ddragon.ts'
import { useChampionDetail, useChampionsByKey } from '@/lib/lol/use-ddragon.ts'

import { ownedItems } from './owned-items.ts'
import { RuneTree } from './probuild-rune-tree.tsx'

export type ListingPerks = Pick<
    ProbuildListRow,
    'primaryPerk1' | 'primaryStyle' | 'subStyle'
>

const SKILL_LABELS = ['Q', 'W', 'E', 'R']

export function PlayerBuild({
    listingPerks,
    player,
    runes,
}: {
    listingPerks: ListingPerks
    player: ProbuildDetailPlayer
    runes: DdragonRuneTree[]
}) {
    const p = player
    const lp = listingPerks

    const { data: champions } = useChampionsByKey()
    const { data: champDetail } = useChampionDetail(
        p.championId == null ? undefined : champions?.get(p.championId)?.id
    )

    const timeline = p.timeline
    const skillLevelUps = useMemo(
        () =>
            [...(timeline?.skillLevelUps ?? [])].sort(
                (a, b) => a.timestamp - b.timestamp
            ),
        [timeline]
    )

    const itemGroups = useMemo(
        () => groupItemsByTimestamp(timeline?.itemPurchases ?? []),
        [timeline]
    )
    const starterGroup = itemGroups[0]

    const primaryTree = useMemo(
        () => runes.find(r => r.id === (p.primaryStyle ?? lp.primaryStyle)),
        [runes, p.primaryStyle, lp.primaryStyle]
    )

    const subTree = useMemo(
        () => runes.find(r => r.id === (p.subStyle ?? lp.subStyle)),
        [runes, p.subStyle, lp.subStyle]
    )

    const ownerPerks = useMemo(
        () =>
            [
                p.primaryPerk1 ?? lp.primaryPerk1,
                p.primaryPerk2,
                p.primaryPerk3,
                p.primaryPerk4,
                p.subPerk1,
                p.subPerk2,
            ].filter(Boolean) as number[],
        [p, lp]
    )

    const statShards = useMemo(
        () =>
            [p.runeOffense, p.runeFlex, p.runeDefense].filter(
                (v): v is number => v != null
            ),
        [p]
    )

    const completeItems = ownedItems([
        p.item0,
        p.item1,
        p.item2,
        p.item3,
        p.item4,
        p.item5,
    ])
    const roleBoundItem = p.roleBoundItem ?? 0

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-3 p-4 bg-white/[0.02]">
            <div className="flex flex-col items-start gap-4 p-4 rounded-2xl bg-[#181818]">
                {primaryTree && subTree && (
                    <div className="flex gap-4 w-full overflow-auto items-stretch">
                        <RuneTree
                            isPrimary
                            selectedPerks={ownerPerks}
                            tree={primaryTree}
                        />
                        <RuneTree
                            isPrimary={false}
                            selectedPerks={ownerPerks}
                            statShards={statShards}
                            tree={subTree}
                        />
                    </div>
                )}

                {skillLevelUps.length > 0 && (
                    <div className="flex gap-2 w-full">
                        <div className="flex flex-col gap-1 flex-shrink-0">
                            {(champDetail?.spells ?? SKILL_LABELS).map(
                                (s, i) => (
                                    <div
                                        className="h-[46px] flex flex-col items-center justify-center gap-0.5"
                                        key={typeof s === 'string' ? i : s.id}>
                                        {typeof s !== 'string' ? (
                                            <img
                                                alt={s.name}
                                                className="w-8 h-8 object-cover border border-[#333] rounded"
                                                referrerPolicy="no-referrer"
                                                src={spellIcon(s.image.full)}
                                            />
                                        ) : (
                                            <div className="w-8 h-8 bg-pb-grayhover rounded" />
                                        )}
                                        <span className="text-3xs font-bold text-white/60 leading-none">
                                            {SKILL_LABELS[i]}
                                        </span>
                                    </div>
                                )
                            )}
                        </div>
                        <div className="flex overflow-auto gap-1 w-full">
                            {skillLevelUps.map((item, index) => (
                                <div
                                    className="flex flex-col gap-1 w-full"
                                    key={index}>
                                    {Array.from({ length: 4 }, (_, i) => (
                                        <div
                                            className={cn(
                                                'min-w-5 w-auto h-[46px] flex items-center justify-center font-bold text-xs rounded-sm',
                                                item.skillSlot === i + 1
                                                    ? 'bg-pb-grayhover opacity-100'
                                                    : 'bg-pb-grayhover opacity-30'
                                            )}
                                            key={i}>
                                            {item.skillSlot === i + 1 &&
                                                index + 1}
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
                                alt=""
                                className="w-10 h-10 object-cover border border-[#333] rounded"
                                referrerPolicy="no-referrer"
                                src={summonerSpellIcon(p.summoner1Id ?? 0)}
                            />
                            <img
                                alt=""
                                className="w-10 h-10 object-cover border border-[#333] rounded"
                                referrerPolicy="no-referrer"
                                src={summonerSpellIcon(p.summoner2Id ?? 0)}
                            />
                        </div>
                    </div>

                    {starterGroup && (
                        <div className="flex flex-col justify-center items-start rounded-xl border border-white/5 overflow-hidden">
                            <div className="w-full flex px-4 py-2.5 flex-col justify-center items-start bg-[#202020] text-sm font-semibold">
                                Starters
                            </div>
                            <div className="flex px-4 py-3 gap-1">
                                {starterGroup.map((item, i) => (
                                    <img
                                        alt=""
                                        className="w-10 h-10 object-cover border border-[#333] rounded"
                                        key={i}
                                        referrerPolicy="no-referrer"
                                        src={itemIcon(item.itemId)}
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
                                <div
                                    className="flex items-center gap-1"
                                    key={i}>
                                    <img
                                        alt=""
                                        className="w-10 h-10 object-cover border border-[#333] rounded"
                                        referrerPolicy="no-referrer"
                                        src={itemIcon(id)}
                                    />
                                    {(i < completeItems.length - 1 ||
                                        roleBoundItem > 0) && (
                                        <Icon
                                            className="w-4 h-4 text-white/30"
                                            type="chevron-double-right"
                                        />
                                    )}
                                </div>
                            ))}
                            {roleBoundItem > 0 && (
                                <img
                                    alt=""
                                    className="w-9 h-9 object-cover border border-[#333] rounded opacity-70"
                                    referrerPolicy="no-referrer"
                                    src={itemIcon(roleBoundItem)}
                                    title="Role Bound"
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
                                <div
                                    className="flex items-center gap-1"
                                    key={i}>
                                    <div className="flex p-1 pb-2 flex-col items-center justify-center gap-2 rounded bg-pb-graylight text-xs font-bold leading-none">
                                        <div className="flex gap-1">
                                            {group.map((item, j) => (
                                                <img
                                                    alt=""
                                                    className="w-10 h-10 object-cover border border-[#333] rounded"
                                                    key={j}
                                                    referrerPolicy="no-referrer"
                                                    src={itemIcon(item.itemId)}
                                                />
                                            ))}
                                        </div>
                                        <span className="opacity-80 tabular-nums">
                                            {group[0].minutes}:
                                            {group[0].seconds}
                                        </span>
                                    </div>
                                    {i < itemGroups.length - 2 && (
                                        <Icon
                                            className="w-[18px] h-[18px] text-white/30"
                                            type="chevron-double-right"
                                        />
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
