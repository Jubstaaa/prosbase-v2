import { useId, useState, memo } from 'react'
import { itemIcon, summonerSpellIcon, getPerkIcon, type DdragonRuneTree } from '@/lib/ddragon.ts'
import { cn } from '@/lib/cn.ts'
import { timeAgo, formatDuration } from '@/lib/format.ts'
import { matchEndedAt } from '@/lib/match-ended-at.ts'
import { getPlayerImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { Icon } from '@/components/icons.tsx'

import type { ProbuildListRow } from '@prosbase/shared'
import { MatchDetail } from './probuild-match-detail.tsx'
import { ownedItems } from './owned-items.ts'

export const ProbuildRow = memo(function ProbuildRow({ build, runes }: { build: ProbuildListRow; runes: DdragonRuneTree[] }) {
    const [isExpanded, setIsExpanded] = useState(false)
    const detailId = useId()

    const totalCS = (build.totalMinionsKilled ?? 0) + (build.totalAllyJungleMinionsKilled ?? 0) + (build.totalEnemyJungleMinionsKilled ?? 0)
    const itemIds = ownedItems([build.item0, build.item1, build.item2, build.item3, build.item4, build.item5])
    const roleBoundItem = build.roleBoundItem ?? 0
    const wardId = build.item6 ?? 0

    return (
        <div className="bg-pb-graymid rounded-xl border border-white/5 overflow-hidden">
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                aria-expanded={isExpanded}
                aria-controls={detailId}
                className="w-full flex items-center gap-2 lg:gap-3 px-3 lg:px-4 py-2 hover:bg-white/[0.02] transition-colors"
            >
                <div className={cn('w-1 self-stretch rounded-full flex-shrink-0', build.win ? 'bg-pb-green' : 'bg-pb-red')} />

                <div className="flex items-center gap-1 flex-shrink-0">
                    <div className="w-8 h-8 rounded-full overflow-hidden border border-white/10 bg-pb-grayhover flex-shrink-0">
                        <img
                            referrerPolicy="no-referrer"
                            src={getPlayerImage(build.playerPhoto ?? null, SMALL_IMAGE_WIDTH)}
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

            <div id={detailId}>
                {isExpanded && (
                    <MatchDetail matchId={build.matchId} runes={runes} ownerMatchInfoId={build.matchInfoId} listingPerks={build} />
                )}
            </div>
        </div>
    )
})
