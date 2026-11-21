import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { ApiResult } from '@/lib/api.ts'
import { cn } from '@/lib/cn.ts'
import { formatNumber, formatPercent } from '@/lib/format.ts'
import { getChampionIcon } from '@/lib/ddragon.ts'
import { useChampions } from '@/lib/use-ddragon.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Skeleton, Tabs } from '@heroui/react'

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

function dec(n: number, digits = 1) {
    return (n ?? 0).toFixed(digits)
}
function pct(n: number) {
    return formatPercent(n ?? 0, 1)
}

type StatGroup = ApiResult<'playerStats'>['tournaments'][number]
type StatLine = StatGroup['overall'] | StatGroup['champions'][number]

function averageCells(s: StatLine) {
    return {
        g: String(s.games),
        w: String(s.wins),
        l: String(s.losses),
        wr: pct(s.winRate),
        k: dec(s.kills),
        d: dec(s.deaths),
        a: dec(s.assists),
        kda: dec(s.kda, 2),
        cs: dec(s.cs),
        csm: dec(s.csPerMin, 2),
        vs: dec(s.visionScore),
        vsm: dec(s.visionPerMin, 2),
        gold: formatNumber(Math.round(s.gold)),
        goldm: String(Math.round(s.goldPerMin)),
        dmg: formatNumber(Math.round(s.damage)),
        dmgm: String(Math.round(s.damagePerMin)),
        kpar: pct(s.killParticipation),
        ks: pct(s.killShare),
        gs: pct(s.goldShare),
    }
}

function totalCells(s: StatLine) {
    return {
        g: String(s.games),
        w: String(s.wins),
        l: String(s.losses),
        wr: pct(s.winRate),
        k: String(s.totalKills),
        d: String(s.totalDeaths),
        a: String(s.totalAssists),
        kda: '-',
        cs: String(s.totalCs),
        csm: '-',
        vs: String(s.totalVision),
        vsm: '-',
        gold: formatNumber(Math.round(s.totalGold)),
        goldm: '-',
        dmg: formatNumber(Math.round(s.totalDamage)),
        dmgm: '-',
        kpar: '-',
        ks: '-',
        gs: '-',
    }
}

function StatRow({
    label,
    cells,
    index,
    variant,
}: {
    label: React.ReactNode
    cells: Record<string, string>
    index?: number
    variant?: 'champion' | 'overall' | 'total'
}) {
    return (
        <div
            className={cn(
                'flex items-center min-h-[44px] text-xs font-semibold',
                variant === 'champion' && index != null && index % 2 !== 0 && 'bg-white/[0.02]',
                variant !== 'champion' && 'bg-pb-grayhover/40 font-bold',
            )}
        >
            <div className="w-[160px] shrink-0 px-3 flex items-center gap-2">{label}</div>
            {COLUMNS.map((col) => (
                <div key={col.key} className={cn('shrink-0 px-1 text-center tabular-nums text-white/80', col.w)}>
                    {cells[col.key]}
                </div>
            ))}
        </div>
    )
}

function StatTable({
    title,
    champions,
    overall,
    champIcon,
}: {
    title: string
    champions: StatGroup['champions']
    overall: StatGroup['overall']
    champIcon: Map<string, string>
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
                        <div className="w-[160px] shrink-0 px-3 flex items-center">Champion</div>
                        {COLUMNS.map((col) => (
                            <div key={col.key} className={cn('shrink-0 px-1 text-center', col.w)}>
                                {col.label}
                            </div>
                        ))}
                    </div>

                    {champions.map((champ, index) => {
                        const icon = champIcon.get(String(champ.champion).toLowerCase())
                        return (
                            <StatRow
                                key={champ.champion}
                                index={index}
                                variant="champion"
                                cells={averageCells(champ)}
                                label={
                                    <>
                                        <div className="w-6 h-6 rounded-md overflow-hidden bg-pb-graydark border border-white/10 shrink-0">
                                            {icon ? (
                                                <img
                                                    referrerPolicy="no-referrer"
                                                    src={icon}
                                                    alt={champ.champion}
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-white/5" />
                                            )}
                                        </div>
                                        <span className="truncate text-white/90">{champ.champion}</span>
                                    </>
                                }
                            />
                        )
                    })}

                    <StatRow
                        variant="overall"
                        cells={averageCells(overall)}
                        label={<span className="text-brand-400 uppercase text-2xs tracking-wide">Overall</span>}
                    />
                    <StatRow
                        variant="total"
                        cells={totalCells(overall)}
                        label={<span className="text-white/60 uppercase text-2xs tracking-wide">Total</span>}
                    />
                </div>
            </div>
        </div>
    )
}

export function PlayerStatsTab() {
    const { slug } = useParams()
    const [activeTab, setActiveTab] = useState<string | null>(null)

    const { data, isLoading, isLoadingError, refetch } = useQuery({ ...playerQueries.stats(slug ?? ''), enabled: !!slug })
    const { data: champData } = useChampions()

    const champIcon = useMemo(() => {
        const map = new Map<string, string>()
        for (const champ of Object.values(champData ?? {})) {
            if (champ?.name && champ?.image?.full) map.set(String(champ.name).toLowerCase(), getChampionIcon(champ.image.full))
        }
        return map
    }, [champData])

    if (isLoading) {
        return (
            <div className="flex flex-col gap-4">
                {Array.from({ length: 2 }).map((_, idx) => (
                    <Skeleton key={idx} animationType="pulse" className="h-64 rounded-2xl bg-pb-graymid border border-white/5" />
                ))}
            </div>
        )
    }

    if (isLoadingError) return <ErrorMessage message="Failed to load this player's statistics." onRetry={() => void refetch()} />

    const tournaments = data?.tournaments ?? []
    const career = data?.career ?? null

    if (tournaments.length === 0) {
        return <EmptyState message="No esports statistics available for this player yet" icon="leaderboard" />
    }

    const years = Array.from(new Set(tournaments.map((t) => t.year).filter((y): y is number => y != null))).sort((a, b) => a - b)
    const currentTab = activeTab ?? (years.length ? String(years[years.length - 1]) : 'career')
    const visibleTournaments = tournaments.filter((t) => String(t.year) === currentTab)

    const tabs = ['career', ...years.map(String)]

    return (
        <div className="flex flex-col">
            <Tabs selectedKey={currentTab} onSelectionChange={(key) => setActiveTab(String(key))}>
                <Tabs.ListContainer className="w-full lg:w-fit">
                    <Tabs.List aria-label="Statistics period" className="flex flex-wrap gap-1 rounded-xl bg-pb-graymid p-1">
                        {tabs.map((tab) => (
                            <Tabs.Tab
                                key={tab}
                                id={tab}
                                className="flex h-8 items-center justify-center rounded-lg px-3.5 text-xs font-bold text-white/70 transition-colors data-[hovered=true]:bg-pb-grayhover data-[hovered=true]:text-white data-[selected=true]:bg-brand-700 data-[selected=true]:text-white"
                            >
                                {tab === 'career' ? 'Career' : tab}
                            </Tabs.Tab>
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                <Tabs.Panel id={currentTab} className="mt-4 flex flex-col gap-4">
                    {currentTab === 'career' ? (
                        career && career.overall.games > 0 ? (
                            <StatTable title="Career" champions={career.champions} overall={career.overall} champIcon={champIcon} />
                        ) : (
                            <EmptyState message="No esports statistics available for this player yet" icon="leaderboard" />
                        )
                    ) : (
                        visibleTournaments.map((t) => (
                            <StatTable
                                key={t.overviewPage}
                                title={t.tournament || t.overviewPage}
                                champions={t.champions}
                                overall={t.overall}
                                champIcon={champIcon}
                            />
                        ))
                    )}
                </Tabs.Panel>
            </Tabs>
        </div>
    )
}
