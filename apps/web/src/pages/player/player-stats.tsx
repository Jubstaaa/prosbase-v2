import { Skeleton, Tabs } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router'

import type { ApiResult } from '@/lib/api.ts'

import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { cn } from '@/lib/cn.ts'
import { formatNumber, formatPercent } from '@/lib/format.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'
import { useChampions } from '@/lib/lol/use-ddragon.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'

const COLUMNS = [
    { key: 'g', label: 'G', w: 'w-10' },
    { key: 'w', label: 'W', w: 'w-10' },
    { key: 'l', label: 'L', w: 'w-10' },
    { key: 'wr', label: 'WR', w: 'w-14' },
    { key: 'k', label: 'K', w: 'w-12' },
    { key: 'd', label: 'D', w: 'w-12' },
    { key: 'a', label: 'A', w: 'w-12' },
    { key: 'kda', label: 'KDA', w: 'w-14' },
    { key: 'cs', label: 'CS', w: 'w-16' },
    { key: 'csm', label: 'CS/M', w: 'w-14' },
    { key: 'vs', label: 'VS', w: 'w-14' },
    { key: 'vsm', label: 'VS/M', w: 'w-14' },
    { key: 'gold', label: 'G', w: 'w-14' },
    { key: 'goldm', label: 'G/M', w: 'w-14' },
    { key: 'dmg', label: 'DMG', w: 'w-16' },
    { key: 'dmgm', label: 'DMG/M', w: 'w-16' },
    { key: 'kpar', label: 'KPAR', w: 'w-14' },
    { key: 'ks', label: 'KS', w: 'w-14' },
    { key: 'gs', label: 'GS', w: 'w-14' },
]

type StatGroup = ApiResult<'playerStats'>['tournaments'][number]
type StatLine = StatGroup['champions'][number] | StatGroup['overall']

export function PlayerStatsTab() {
    const { slug } = useParams()
    const [activeTab, setActiveTab] = useState<null | string>(null)

    const { data, isLoading, isLoadingError, refetch } = useQuery({
        ...playerQueries.stats(slug ?? ''),
        enabled: !!slug,
    })
    const champIcon = useChampionIconMap()

    if (isLoading) {
        return <StatsSkeleton />
    }

    if (isLoadingError)
        return (
            <ErrorMessage
                message="Failed to load this player's statistics."
                onRetry={() => void refetch()}
            />
        )

    const tournaments = data?.tournaments ?? []
    const career = data?.career ?? null

    if (tournaments.length === 0) {
        return (
            <EmptyState
                icon="leaderboard"
                message="No esports statistics available for this player yet"
            />
        )
    }

    const years = Array.from(
        new Set(
            tournaments.map(t => t.year).filter((y): y is number => y != null)
        )
    ).sort((a, b) => a - b)
    const currentTab =
        activeTab ?? (years.length ? String(years[years.length - 1]) : 'career')
    const visibleTournaments = tournaments.filter(
        t => String(t.year) === currentTab
    )

    const tabs = ['career', ...years.map(String)]

    return (
        <div className="flex flex-col">
            <Tabs
                onSelectionChange={key => {
                    setActiveTab(String(key))
                }}
                selectedKey={currentTab}>
                <Tabs.ListContainer className="w-full lg:w-fit">
                    <Tabs.List
                        aria-label="Statistics period"
                        className="flex flex-wrap gap-1 rounded-xl bg-pb-graymid p-1">
                        {tabs.map(tab => (
                            <Tabs.Tab
                                className="flex h-8 items-center justify-center rounded-lg px-3.5 text-xs font-bold text-white/70 transition-colors data-[hovered=true]:bg-pb-grayhover data-[hovered=true]:text-white data-[selected=true]:bg-brand-700 data-[selected=true]:text-white"
                                id={tab}
                                key={tab}>
                                {tab === 'career' ? 'Career' : tab}
                            </Tabs.Tab>
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                <Tabs.Panel
                    className="mt-4 flex flex-col gap-4"
                    id={currentTab}>
                    {currentTab === 'career' ? (
                        career && career.overall.games > 0 ? (
                            <StatTable
                                champIcon={champIcon}
                                champions={career.champions}
                                overall={career.overall}
                                title="Career"
                            />
                        ) : (
                            <EmptyState
                                icon="leaderboard"
                                message="No esports statistics available for this player yet"
                            />
                        )
                    ) : (
                        visibleTournaments.map(t => (
                            <StatTable
                                champIcon={champIcon}
                                champions={t.champions}
                                key={t.overviewPage}
                                overall={t.overall}
                                title={t.tournament || t.overviewPage}
                            />
                        ))
                    )}
                </Tabs.Panel>
            </Tabs>
        </div>
    )
}

function averageCells(s: StatLine) {
    return {
        a: dec(s.assists),
        cs: dec(s.cs),
        csm: dec(s.csPerMin, 2),
        d: dec(s.deaths),
        dmg: formatNumber(Math.round(s.damage)),
        dmgm: String(Math.round(s.damagePerMin)),
        g: String(s.games),
        gold: formatNumber(Math.round(s.gold)),
        goldm: String(Math.round(s.goldPerMin)),
        gs: pct(s.goldShare),
        k: dec(s.kills),
        kda: dec(s.kda, 2),
        kpar: pct(s.killParticipation),
        ks: pct(s.killShare),
        l: String(s.losses),
        vs: dec(s.visionScore),
        vsm: dec(s.visionPerMin, 2),
        w: String(s.wins),
        wr: pct(s.winRate),
    }
}

function dec(n: number | undefined, digits = 1) {
    return (n ?? 0).toFixed(digits)
}
function pct(n: number | undefined) {
    return formatPercent(n ?? 0, 1)
}

function StatRow({
    cells,
    index,
    label,
    variant,
}: {
    cells: Record<string, string>
    index?: number
    label: React.ReactNode
    variant?: 'champion' | 'overall' | 'total'
}) {
    return (
        <div
            className={cn(
                'flex items-center min-h-[44px] text-xs font-semibold',
                variant === 'champion' &&
                    index != null &&
                    index % 2 !== 0 &&
                    'bg-white/[0.02]',
                variant !== 'champion' && 'bg-pb-grayhover/40 font-bold'
            )}>
            <div className="w-[160px] shrink-0 px-3 flex items-center gap-2">
                {label}
            </div>
            {COLUMNS.map(col => (
                <div
                    className={cn(
                        'shrink-0 px-1 text-center tabular-nums text-white/80',
                        col.w
                    )}
                    key={col.key}>
                    {cells[col.key]}
                </div>
            ))}
        </div>
    )
}

function StatsSkeleton() {
    return (
        <div className="flex flex-col gap-4">
            {Array.from({ length: 2 }).map((_, idx) => (
                <Skeleton
                    animationType="pulse"
                    className="h-64 rounded-2xl bg-pb-graymid border border-white/5"
                    key={idx}
                />
            ))}
        </div>
    )
}

function StatTable({
    champIcon,
    champions,
    overall,
    title,
}: {
    champIcon: Map<string, string>
    champions: StatGroup['champions']
    overall: StatGroup['overall']
    title: string
}) {
    return (
        <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
            <div className="flex items-center justify-between gap-3 px-4 h-12 border-b border-white/5">
                <span className="text-sm font-bold truncate">{title}</span>
                <span className="text-xs font-semibold text-white/50 shrink-0">
                    {overall.games} Games · {champions.length} Champions
                </span>
            </div>

            <div className="overflow-x-auto">
                <div className="min-w-[900px]">
                    <div className="flex items-center h-10 bg-pb-grayhover/60 text-2xs font-extrabold uppercase text-white/60">
                        <div className="w-[160px] shrink-0 px-3 flex items-center">
                            Champion
                        </div>
                        {COLUMNS.map(col => (
                            <div
                                className={cn(
                                    'shrink-0 px-1 text-center',
                                    col.w
                                )}
                                key={col.key}>
                                {col.label}
                            </div>
                        ))}
                    </div>

                    {champions.map((champ, index) => {
                        const icon = champIcon.get(champ.champion.toLowerCase())
                        return (
                            <StatRow
                                cells={averageCells(champ)}
                                index={index}
                                key={champ.champion}
                                label={
                                    <>
                                        <div className="w-6 h-6 rounded-md overflow-hidden bg-pb-graydark border border-white/10 shrink-0">
                                            {icon ? (
                                                <img
                                                    alt={champ.champion}
                                                    className="w-full h-full object-cover"
                                                    referrerPolicy="no-referrer"
                                                    src={icon}
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-white/5" />
                                            )}
                                        </div>
                                        <span className="truncate text-white/90">
                                            {champ.champion}
                                        </span>
                                    </>
                                }
                                variant="champion"
                            />
                        )
                    })}

                    <StatRow
                        cells={averageCells(overall)}
                        label={
                            <span className="text-brand-400 uppercase text-2xs tracking-wide">
                                Overall
                            </span>
                        }
                        variant="overall"
                    />
                    <StatRow
                        cells={totalCells(overall)}
                        label={
                            <span className="text-white/60 uppercase text-2xs tracking-wide">
                                Total
                            </span>
                        }
                        variant="total"
                    />
                </div>
            </div>
        </div>
    )
}

function totalCells(s: StatLine) {
    return {
        a: String(s.totalAssists),
        cs: String(s.totalCs),
        csm: '-',
        d: String(s.totalDeaths),
        dmg: formatNumber(Math.round(s.totalDamage)),
        dmgm: '-',
        g: String(s.games),
        gold: formatNumber(Math.round(s.totalGold)),
        goldm: '-',
        gs: '-',
        k: String(s.totalKills),
        kda: '-',
        kpar: '-',
        ks: '-',
        l: String(s.losses),
        vs: String(s.totalVision),
        vsm: '-',
        w: String(s.wins),
        wr: pct(s.winRate),
    }
}

function useChampionIconMap() {
    const { data: champData } = useChampions()
    const ddragon = useDdragon()

    return useMemo(() => {
        const map = new Map<string, string>()
        for (const champ of Object.values(champData ?? {})) {
            if (champ.name && champ.image.full)
                map.set(
                    champ.name.toLowerCase(),
                    ddragon.champion(champ.image.full)
                )
        }
        return map
    }, [champData, ddragon])
}
