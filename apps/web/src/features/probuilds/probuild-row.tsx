import type { ProbuildListRow } from '@prosbase/shared/player'

import { memo, useId, useState } from 'react'

import type { DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { Icon } from '@/components/icons/icon.tsx'
import { ChampionIcon } from '@/components/lol/champion-icon.tsx'
import { cn } from '@/lib/cn.ts'
import { formatDuration, timeAgo } from '@/lib/format.ts'
import { getPlayerImage } from '@/lib/images.ts'
import { matchEndedAt } from '@/lib/lol/match-ended-at.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import { ownedItems } from './owned-items.ts'
import { MatchDetail } from './probuild-match-detail.tsx'

function LoadoutBlock({ build }: { build: ProbuildListRow }) {
    const ddragon = useDdragon()
    return (
        <div className="flex flex-col gap-0.5 flex-shrink-0">
            <img
                alt=""
                className="w-[18px] h-[18px] rounded flex-shrink-0"
                height={18}
                loading="lazy"
                referrerPolicy="no-referrer"
                src={ddragon.summonerSpell(build.summoner1Id ?? 0)}
                width={18}
            />
            <img
                alt=""
                className="w-[18px] h-[18px] rounded flex-shrink-0"
                height={18}
                loading="lazy"
                referrerPolicy="no-referrer"
                src={ddragon.summonerSpell(build.summoner2Id ?? 0)}
                width={18}
            />
        </div>
    )
}

function PlayerAndChampion({ build }: { build: ProbuildListRow }) {
    return (
        <div className="flex items-center gap-1 flex-shrink-0">
            <div className="w-8 h-8 rounded-full overflow-hidden border border-white/10 bg-pb-grayhover flex-shrink-0">
                <img
                    alt=""
                    className="w-full h-full object-cover object-top"
                    height={32}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={getPlayerImage(build.playerPhoto ?? null)}
                    width={32}
                />
            </div>
            <div className="relative flex-shrink-0">
                <ChampionIcon championId={build.championId} size="md" />
                <span className="absolute -bottom-0.5 -right-0.5 bg-pb-graydark border border-white/10 rounded text-[9px] font-bold w-4 h-4 flex items-center justify-center leading-none">
                    {build.champLevel}
                </span>
            </div>
        </div>
    )
}

function RowItems({
    itemIds,
    roleBoundItem,
    wardId,
}: {
    itemIds: number[]
    roleBoundItem: number
    wardId: number
}) {
    const ddragon = useDdragon()
    return (
        <div className="hidden lg:flex items-center gap-0.5 flex-shrink-0">
            {itemIds.map((id, idx) => (
                <img
                    alt=""
                    className="w-[22px] h-[22px] rounded flex-shrink-0"
                    height={22}
                    key={idx}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={ddragon.item(id)}
                    width={22}
                />
            ))}
            {roleBoundItem > 0 && (
                <img
                    alt=""
                    className="w-[18px] h-[18px] rounded opacity-70 flex-shrink-0"
                    height={18}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={ddragon.item(roleBoundItem)}
                    title="Role Bound"
                    width={18}
                />
            )}
            {wardId > 0 && (
                <img
                    alt=""
                    className="w-[18px] h-[18px] rounded opacity-50 flex-shrink-0"
                    height={18}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={ddragon.item(wardId)}
                    width={18}
                />
            )}
        </div>
    )
}

function RowMeta({
    build,
    isExpanded,
}: {
    build: ProbuildListRow
    isExpanded: boolean
}) {
    return (
        <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
            <span className="hidden md:inline text-3xs font-bold text-brand-500">
                {build.region}
            </span>
            {build.gameDurationMinutes != null && (
                <span className="hidden sm:inline text-3xs text-white/50 tabular-nums">
                    {formatDuration(
                        build.gameDurationMinutes * 60 +
                            (build.gameDurationSeconds ?? 0)
                    )}
                </span>
            )}
            <span className="text-3xs text-white/50">
                {timeAgo(
                    matchEndedAt(
                        build.gameStartTime,
                        build.gameDurationMinutes,
                        build.gameDurationSeconds
                    )
                )}
            </span>
            <Icon
                className={cn(
                    'w-3 h-3 text-white/30 transition-transform',
                    isExpanded && 'rotate-180'
                )}
                type="arrow-bottom"
            />
        </div>
    )
}

function RuneBlock({
    build,
    runes,
}: {
    build: ProbuildListRow
    runes: DdragonRuneTree[]
}) {
    const ddragon = useDdragon()
    return (
        <div className="hidden lg:flex flex-col gap-0.5 flex-shrink-0">
            {build.primaryPerk1 && (
                <img
                    alt=""
                    className="w-[18px] h-[18px] rounded-full flex-shrink-0"
                    height={18}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={ddragon.perk(build.primaryPerk1, runes)}
                    width={18}
                />
            )}
            {build.subStyle && (
                <img
                    alt=""
                    className="w-3.5 h-3.5 rounded-full mx-auto flex-shrink-0"
                    height={14}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    src={ddragon.perk(build.subStyle, runes)}
                    width={14}
                />
            )}
        </div>
    )
}

export const ProbuildRow = memo(function ProbuildRow({
    build,
    runes,
}: {
    build: ProbuildListRow
    runes: DdragonRuneTree[]
}) {
    const [isExpanded, setIsExpanded] = useState(false)
    const detailId = useId()

    const totalCS =
        (build.totalMinionsKilled ?? 0) +
        (build.totalAllyJungleMinionsKilled ?? 0) +
        (build.totalEnemyJungleMinionsKilled ?? 0)
    const itemIds = ownedItems([
        build.item0,
        build.item1,
        build.item2,
        build.item3,
        build.item4,
        build.item5,
    ])
    const roleBoundItem = build.roleBoundItem ?? 0
    const wardId = build.item6 ?? 0

    return (
        <div className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden">
            <button
                aria-controls={detailId}
                aria-expanded={isExpanded}
                className="w-full flex items-center gap-2 lg:gap-3 px-3 lg:px-4 py-2 hover:bg-white/[0.02] transition-colors"
                onClick={() => {
                    setIsExpanded(!isExpanded)
                }}>
                <div
                    className={cn(
                        'w-1 self-stretch rounded-full flex-shrink-0',
                        build.win ? 'bg-pb-green' : 'bg-pb-red'
                    )}
                />

                <PlayerAndChampion build={build} />

                <LoadoutBlock build={build} />

                <RuneBlock build={build} runes={runes} />

                <div className="flex flex-col items-start min-w-0 w-[90px] lg:w-[110px] shrink lg:shrink-0">
                    <span className="font-bold text-sm truncate max-w-full">
                        {build.rosterName}
                    </span>
                    <span
                        className={cn(
                            'text-2xs font-semibold',
                            build.win ? 'text-pb-green' : 'text-pb-redlight'
                        )}>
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
                    <span className="text-xs font-bold tabular-nums">
                        {totalCS}
                    </span>
                    <span className="text-3xs text-white/50">CS</span>
                </div>

                <RowItems
                    itemIds={itemIds}
                    roleBoundItem={roleBoundItem}
                    wardId={wardId}
                />

                <RowMeta build={build} isExpanded={isExpanded} />
            </button>

            <div id={detailId}>
                {isExpanded && (
                    <MatchDetail
                        listingPerks={build}
                        matchId={build.matchId}
                        ownerMatchInfoId={build.matchInfoId}
                        runes={runes}
                    />
                )}
            </div>
        </div>
    )
})
