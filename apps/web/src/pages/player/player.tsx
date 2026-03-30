import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Clipboard } from 'lucide-react'
import useEmblaCarousel from 'embla-carousel-react'
import { api } from '@/lib/api.ts'
import { fetchChampions, getChampionIcon, getProfileIconUrl, useDdragonVersion } from '@/lib/ddragon.ts'
import { cn, formatRank, getPlayerImage, getRankImage, getTeamLogo, timeAgo } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon } from '@/components/icons.tsx'
import { LivePulse } from '@/components/live-pulse.tsx'
import { LiveGamePanel } from '@/components/live-game-panel.tsx'
import { PlayerProbuilds } from '@/components/player-probuilds.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { SocialLinks } from '@/components/social-links.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

type PlayerTab = 'overview' | 'records' | 'probuilds' | 'pentakills' | 'live-game'

const TABS: Array<{ id: PlayerTab; label: string; icon?: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'records', label: 'Records' },
    { id: 'probuilds', label: 'Probuilds', icon: 'probuilds' },
    { id: 'pentakills', label: 'Pentakills' },
    { id: 'live-game', label: 'Live Game' },
]

function getStreamSource(player: any) {
    if (player?.stream) {
        return { type: 'live' as const, stream: player.stream }
    }

    const twitchLink = player?.socialLinks?.find((link: any) => link.platform === 'TWITCH' || link.link?.includes('twitch.tv/'))
    if (twitchLink) {
        return { type: 'social' as const, platform: 'TWITCH', link: twitchLink.link }
    }

    return null
}

export function PlayerPage() {
    const { slug } = useParams()
    const [activeTab, setActiveTab] = useState<PlayerTab>('overview')
    const { data: ddragonVersion } = useDdragonVersion()

    const { data: player, isLoading, isError, error } = useQuery({
        queryKey: ['player', slug],
        queryFn: () => api.player(slug!),
        enabled: !!slug,
    })

    const hasSummoners = (player?.summoners?.length ?? 0) > 0
    const streamSource = getStreamSource(player)
    const hasStream = !!streamSource
    const hasDetailSections = hasSummoners || hasStream

    const { data: overview } = useQuery({
        queryKey: ['player-overview', slug],
        queryFn: () => api.playerOverview(slug!),
        enabled: !!slug,
    })

    const { data: liveGame } = useQuery({
        queryKey: ['player-live-game', slug],
        queryFn: () => api.playerLiveGame(slug!),
        enabled: !!slug,
    })

    const { data: records } = useQuery({
        queryKey: ['player-records', slug],
        queryFn: () => api.playerRecords(slug!),
        enabled: !!slug,
    })

    useEffect(() => {
        if (activeTab === 'live-game' && !liveGame) {
            setActiveTab('overview')
        }
    }, [activeTab, liveGame])

    useEffect(() => {
        if (!hasSummoners && activeTab !== 'overview') {
            setActiveTab('overview')
        }
    }, [activeTab, hasSummoners])

    if (isLoading) return <Loading />
    if ((error as { status?: number } | null)?.status === 404) return <NotFoundPage />
    if (isError || !player) return <ErrorMessage />

    const visibleTabs = TABS.filter((tab) => {
        if (!hasSummoners) return tab.id === 'overview' && hasStream
        if (tab.id === 'live-game') return !!liveGame
        return true
    })

    return (
        <div className="flex flex-col gap-6">
            <PlayerHero player={player} />

            {hasDetailSections && (
                <>
                    {visibleTabs.length > 0 && (
                        <div className="w-full lg:w-fit flex flex-col lg:flex-row bg-pb-graymid rounded-xl p-1">
                            {visibleTabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        'px-4 min-w-20 h-10 text-sm gap-2 rounded-lg transition-colors flex items-center justify-center font-semibold text-white/70',
                                        activeTab === tab.id ? 'bg-brand-500 text-white' : 'bg-transparent hover:bg-pb-grayhover hover:text-white',
                                    )}
                                >
                                    {tab.id === 'live-game' ? (
                                        <LivePulse />
                                    ) : tab.icon ? (
                                        <Icon type={tab.icon} className="w-4 h-4" />
                                    ) : null}
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {activeTab === 'overview' && hasDetailSections && <PlayerOverviewTab player={player} overview={overview} streamSource={streamSource} />}
                    {activeTab === 'records' && hasSummoners && <PlayerRecordsTab records={records} />}
                    {activeTab === 'probuilds' && hasSummoners && <PlayerProbuilds playerSlug={player.slug} />}
                    {activeTab === 'pentakills' && hasSummoners && <PlayerPentakillsTab playerSlug={player.slug} />}
                    {activeTab === 'live-game' && liveGame && (
                        <LiveGamePanel
                            queryKey={['player-live-game', slug]}
                            queryFn={() => api.playerLiveGame(player.slug)}
                            emptyMessage="This player is not currently in a live game"
                        />
                    )}
                </>
            )}
        </div>
    )
}

function PlayerRecordsTab({ records }: { records?: any }) {
    const seasons = records?.seasons ?? []

    if (!records) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="rounded-[20px] bg-pb-graymid p-5 border border-white/5">
                        <div className="h-24 rounded-2xl bg-white/5 animate-pulse" />
                        <div className="mt-4 h-20 rounded-2xl bg-white/5 animate-pulse" />
                    </div>
                ))}
            </div>
        )
    }

    if (seasons.length === 0) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                <h2 className="text-lg font-bold">Records</h2>
                <p className="mt-2 text-sm text-white/40">No archived season records available for this player yet.</p>
            </div>
        )
    }

    return (
        <div className="flex flex-col gap-4">
            {seasons.map((season: any) => (
                <div key={season.seasonId} className="flex p-4 lg:p-5 flex-col items-start justify-center gap-4 rounded-[20px] bg-pb-graymid">
                    <div className="w-full flex items-center justify-between pl-4 lg:pl-0 pr-4 lg:pr-6 rounded-2xl bg-pb-graylight h-24 lg:h-28 overflow-hidden">
                        <div className="flex items-center gap-8">
                            <img
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className="w-20 lg:w-52 h-20 lg:h-52"
                                src={getRankImage(season.seasonPeak.rank)}
                                alt={season.seasonPeak.rank ?? 'Unranked'}
                            />
                            <div className="flex flex-col items-start justify-center gap-0.5 text-xs lg:text-[13px] font-semibold uppercase text-brand-500 leading-none">
                                {season.seasonName} Season Peak Rank
                                <div className="flex flex-col items-start justify-center gap-0.5 text-lg lg:text-2xl font-bold text-pb-white">
                                    {formatRank(season.seasonPeak.rank)}
                                    <span className="text-sm lg:text-base font-bold opacity-80">{season.seasonPeak.leaguePoints} LP</span>
                                </div>
                            </div>
                        </div>
                        <span className="hidden lg:block text-5xl font-semibold text-brand-500">{season.seasonName}</span>
                    </div>

                    <div className="flex flex-col lg:flex-row items-start gap-2 w-full">
                        {season.splits.map((split: any) => (
                            <div key={split.splitId} className="justify-center items-center w-full px-5 py-3 border border-pb-grayhover rounded-2xl hover:bg-pb-graylight">
                                <div className="flex gap-6 items-center w-full">
                                    <img
                                        referrerPolicy="no-referrer"
                                        loading="lazy"
                                        className="w-[88px] h-[88px] object-contain"
                                        src={getRankImage(split.peak.rank)}
                                        alt={split.peak.rank ?? 'Unranked'}
                                    />
                                    <div className="flex flex-col justify-center items-start gap-1">
                                        <span className="flex items-center gap-2 text-xs font-medium text-brand-500 tracking-wide uppercase">{split.splitName} Peak</span>
                                        <div className="flex flex-col item-start justify-center text-lg font-bold">
                                            {formatRank(split.peak.rank)}
                                            <span className="text-[15px] leading-none">{split.peak.leaguePoints} LP</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    )
}

function PlayerHero({ player }: { player: any }) {
    const age = player.birthdate
        ? Math.floor((Date.now() - new Date(player.birthdate).getTime()) / 31557600000)
        : null

    const handleCopy = () => {
        navigator.clipboard.writeText(`https://prosbase.com/player/${player.slug}`)
    }

    return (
        <div className="relative overflow-hidden rounded-[32px] border border-white/5 bg-pb-graymid">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(167,242,5,0.18),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_35%)]" />
            <div className="relative grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_280px] gap-6 p-6 lg:p-8">
                <div className="rounded-[28px] overflow-hidden bg-pb-graydark border border-white/5 h-[260px] lg:h-[300px]">
                    <img referrerPolicy="no-referrer"
                        src={getPlayerImage(player.photo)}
                        alt={player.rosterName}
                        className="w-full h-full object-cover object-top"
                    />
                </div>

                <div className="flex flex-col justify-between gap-6 min-w-0">
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-white/35">
                            <span>League of Legends</span>
                            <span className="text-brand-500">{player.role}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {player.nationalities?.map((n: any) => (
                                <Flag key={n.code} code={n.code} className="!w-8 !h-5" />
                            ))}
                            <h1 className="text-3xl lg:text-5xl font-black tracking-tight">{player.rosterName}</h1>
                            <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center">
                                <RoleIcon role={player.role} className="w-4 h-4 lg:w-5 lg:h-5" />
                            </div>
                            <button
                                onClick={handleCopy}
                                className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                                title="Copy player link"
                            >
                                <Clipboard className="w-4 h-4" />
                            </button>
                        </div>

                        {player.realName && (
                            <p className="text-lg text-white/70 font-medium">{player.realName}</p>
                        )}

                        <div className="flex flex-wrap gap-2.5">
                            {player.team && (
                                <Link
                                    to={`/teams/${player.team.slug}`}
                                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors"
                                >
                                    {player.team.logo && (
                                        <img referrerPolicy="no-referrer"
                                            src={getTeamLogo(player.team.logo)}
                                            alt={player.team.name}
                                            className="w-5 h-5 object-contain"
                                        />
                                    )}
                                    <span className="text-sm font-semibold">{player.team.name}</span>
                                </Link>
                            )}

                            {age && (
                                <div className="flex items-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white/70">
                                    {age} years old
                                </div>
                            )}
                        </div>
                    </div>

                    <SocialLinks links={player.socialLinks} />
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 h-fit">
                    <InfoCard label="Team" value={player.team?.name ?? 'Free Agent'} />
                    <InfoCard
                        label="Birthday"
                        value={player.birthdate ? new Date(player.birthdate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'}
                    />
                </div>
            </div>
        </div>
    )
}

function PlayerOverviewTab({ player, overview, streamSource }: { player: any; overview?: any; streamSource?: any }) {
    const sortedAccounts = useMemo(() => [...(player.summoners ?? [])].sort((a: any, b: any) => (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)), [player.summoners])
    const hasAccounts = sortedAccounts.length > 0
    const hasStreamCard = !!streamSource
    const defaultAccountId = overview?.summary?.selectedAccountId ?? sortedAccounts[0]?.id ?? null
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(defaultAccountId)

    useEffect(() => {
        setSelectedAccountId(defaultAccountId)
    }, [defaultAccountId])

    const selectedSummoner = sortedAccounts.find((account: any) => account.id === selectedAccountId) ?? sortedAccounts[0] ?? null
    const selectedAccount = overview?.accounts?.find((account: any) => account.id === selectedAccountId)
        ?? overview?.accounts?.find((account: any) => account.id === selectedSummoner?.id)
        ?? overview?.accounts?.[0]

    return (
        <div className={cn(
            'items-start gap-6',
            hasAccounts && hasStreamCard
                ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px]'
                : 'flex flex-col',
        )}>
            <div className="flex flex-col gap-6">
                {hasAccounts && (
                    <div className="bg-pb-graymid rounded-[28px] border border-white/5 p-5 lg:p-6">
                        <OverviewSummaryCard
                            player={player}
                            overview={overview}
                            sortedAccounts={sortedAccounts}
                            selectedSummoner={selectedSummoner}
                            selectedAccount={selectedAccount}
                            ddragonVersion={ddragonVersion}
                            onSelectAccount={setSelectedAccountId}
                        />
                    </div>
                )}
            </div>

            {hasStreamCard && (
                <div className="flex flex-col gap-6">
                    <PlayerStreamCard source={streamSource} />
                </div>
            )}
        </div>
    )
}

function OverviewSummaryCard({
    player,
    overview,
    sortedAccounts,
    selectedSummoner,
    selectedAccount,
    ddragonVersion,
    onSelectAccount,
}: {
    player: any
    overview?: any
    sortedAccounts: any[]
    selectedSummoner?: any
    selectedAccount?: any
    ddragonVersion?: string
    onSelectAccount: (accountId: string) => void
}) {
    const summary = overview?.summary
    const accountPeakSummary = selectedAccount ? overview?.peakSummaryByAccount?.[selectedAccount.id] : null
    const accountLabel = selectedAccount ? `${selectedAccount.gameName}#${selectedAccount.tagLine}` : null
    const currentRank = selectedAccount ? (selectedAccount.rank ?? null) : (summary?.currentRank?.rank ?? null)
    const currentLp = selectedAccount ? (selectedAccount.leaguePoints ?? 0) : (summary?.currentRank?.leaguePoints ?? 0)
    const seasonPeakRank = selectedAccount ? (accountPeakSummary?.seasonPeak?.rank ?? null) : (summary?.seasonPeak?.rank ?? null)
    const seasonPeakLp = selectedAccount ? (accountPeakSummary?.seasonPeak?.leaguePoints ?? 0) : (summary?.seasonPeak?.leaguePoints ?? 0)
    const allTimePeakRank = selectedAccount ? (accountPeakSummary?.allTimePeak?.rank ?? null) : (summary?.allTimePeak?.rank ?? null)
    const allTimePeakLp = selectedAccount ? (accountPeakSummary?.allTimePeak?.leaguePoints ?? 0) : (summary?.allTimePeak?.leaguePoints ?? 0)
    const wins = selectedAccount ? (selectedAccount.wins ?? 0) : 0
    const losses = selectedAccount ? (selectedAccount.losses ?? 0) : 0
    const totalGames = wins + losses
    const winRate = totalGames > 0 ? Math.floor((wins / totalGames) * 100) : 0
    const placements = selectedAccount ? overview?.placementsByAccount?.[selectedAccount.id] : null
    const roleLabel = selectedAccount?.role ? String(selectedAccount.role).toLowerCase() : String(player.role ?? '-').toLowerCase()
    const countryLabel = selectedAccount?.countryCode ?? player.nationalities?.[0]?.code ?? '-'
    const regionLabel = placements?.region?.label ?? selectedAccount?.region ?? '-'
    const [accountsEmblaRef] = useEmblaCarousel({
        align: 'start',
        dragFree: true,
        containScroll: 'trimSnaps',
    })

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                    {selectedSummoner?.profileIcon ? (
                        <img referrerPolicy="no-referrer"
                            src={getProfileIconUrl(selectedSummoner.profileIcon, ddragonVersion)}
                            alt={accountLabel ?? player.rosterName}
                            className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                        />
                    ) : (
                        <div className="w-16 h-16 rounded-xl bg-pb-graydark border border-white/5" />
                    )}

                    <div className="min-w-0">
                        <div className="text-xl font-bold truncate">
                            {player.rosterName}
                        </div>
                        <div className="text-xs font-medium tracking-wide uppercase text-white/55">
                            Player Ranked Overview
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col gap-2 border-y border-white/5 w-full p-4">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 uppercase text-xs font-bold w-full">
                    <PlacementCard label={placements?.global?.label ?? 'GB'} value={placements?.global?.overall} showIcon={false} />
                    <PlacementCard label={roleLabel} value={placements?.global?.role} />
                    <PlacementCard label={countryLabel} value={placements?.global?.country} />
                    <PlacementCard label={`${roleLabel}/${countryLabel}`} value={placements?.global?.roleCountry} />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 uppercase text-xs font-bold w-full">
                    <PlacementCard label={regionLabel} value={placements?.region?.overall} showIcon={false} />
                    <PlacementCard label={roleLabel} value={placements?.region?.role} />
                    <PlacementCard label={countryLabel} value={placements?.region?.country} />
                    <PlacementCard label={`${roleLabel}/${countryLabel}`} value={placements?.region?.roleCountry} />
                </div>
            </div>

            <div className="py-3 border-y border-white/5 w-full">
                <div className="flex flex-col items-start justify-center gap-4">
                    <span className="font-bold">Accounts</span>
                    <div className="w-full overflow-hidden" ref={accountsEmblaRef}>
                        <div className="flex items-center gap-3">
                            {sortedAccounts.map((summoner: any) => (
                                <button
                                    key={summoner.id}
                                    type="button"
                                    onClick={() => onSelectAccount(summoner.id)}
                                    className={cn(
                                        'inline-flex items-center gap-2 rounded-lg bg-pb-graydark px-4 h-8 text-pb-white font-bold text-xs opacity-70 shrink-0 border border-transparent',
                                        summoner.id === selectedSummoner?.id && '!opacity-100 border-l border-brand-500 border-white/10',
                                    )}
                                >
                                    {summoner.profileIcon ? (
                                        <img referrerPolicy="no-referrer"
                                            src={getProfileIconUrl(summoner.profileIcon, ddragonVersion)}
                                            alt={`${summoner.gameName}#${summoner.tagLine}`}
                                            className="w-4 h-4 rounded-full"
                                        />
                                    ) : (
                                        <div className="w-4 h-4 rounded-full bg-white/10" />
                                    )}
                                    {summoner.gameName}#{summoner.tagLine}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col items-start border-t border-white/5 w-full">
                <RankRow
                    title="Current Rank"
                    rank={currentRank}
                    leaguePoints={currentLp}
                    wins={wins}
                    losses={losses}
                    updatedAt={selectedAccount?.updatedAt ?? summary?.lastUpdated}
                    createdAt={selectedAccount?.createdAt}
                    opggHref={selectedAccount ? `https://www.op.gg/summoners/${selectedAccount.region}/${selectedAccount.gameName}-${selectedAccount.tagLine}` : undefined}
                />
                <RankRow
                    title="Season Peak"
                    rank={seasonPeakRank}
                    leaguePoints={seasonPeakLp}
                    className="border-t border-white/5"
                />
                <RankRow
                    title="All Time Peak"
                    rank={allTimePeakRank}
                    leaguePoints={allTimePeakLp}
                    className="border-t border-white/5"
                />
            </div>
        </div>
    )
}

function RankRow({
    title,
    rank,
    leaguePoints,
    wins,
    losses,
    updatedAt,
    createdAt,
    opggHref,
    className,
}: {
    title: string
    rank: string | null
    leaguePoints: number
    wins?: number
    losses?: number
    updatedAt?: string | null
    createdAt?: string | null
    opggHref?: string
    className?: string
}) {
    const totalGames = (wins ?? 0) + (losses ?? 0)
    const winRate = totalGames > 0 ? Math.floor(((wins ?? 0) / totalGames) * 100) : 0
    const timestamp = updatedAt ?? createdAt ?? null

    return (
        <div className={cn('grid grid-cols-1 lg:grid-cols-2 justify-center items-center w-full p-4', className)}>
            <div className="flex gap-6 items-center">
                <img referrerPolicy="no-referrer"
                    src={getRankImage(rank)}
                    alt={rank ?? 'Unranked'}
                    className="w-[88px] h-[88px] object-contain"
                />
                <div className="flex flex-col justify-center items-start gap-1">
                    <span className="flex items-center gap-2 text-xs font-medium text-brand-500 tracking-wide uppercase">
                        {title}
                        {opggHref && (
                            <a
                                className="bg-blue-500 px-2 py-1 leading-none text-pb-white"
                                target="_blank"
                                rel="noopener noreferrer"
                                href={opggHref}
                            >
                                OP.GG
                            </a>
                        )}
                    </span>
                    <div className="flex flex-col item-start justify-center text-lg font-bold">
                        {formatRank(rank)}
                        <span className="text-[15px] leading-none">{leaguePoints} LP</span>
                    </div>
                </div>
            </div>

            <div className="flex items-center justify-around lg:justify-end gap-3">
                {totalGames > 0 && (
                    <>
                        <div className="flex flex-col justify-center items-center gap-1 text-sm font-bold">
                            <span className="text-brand-500">W/L</span>
                            <span className="opacity-80">{wins}/{losses}</span>
                        </div>
                        <div className="flex flex-col justify-center items-center gap-1 text-sm font-bold">
                            <span className="text-brand-500">WR</span>
                            <span className="opacity-80">{winRate}%</span>
                        </div>
                    </>
                )}
                {timestamp && (
                    <div className="flex flex-col justify-center items-center gap-1 opacity-40 text-xs font-bold">
                        <span className="font-medium">Updated</span>
                        <span>{timeAgo(timestamp).toUpperCase()}</span>
                    </div>
                )}
            </div>
        </div>
    )
}

function InfoCard({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-white/5 bg-pb-graydark/70 px-4 py-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/35">{label}</div>
            <div className="mt-2 text-sm font-semibold text-white/90 leading-snug">{value}</div>
        </div>
    )
}

function PlacementCard({ label, value, showIcon = true }: { label: string; value?: number | null; showIcon?: boolean }) {
    const normalizedLabel = label.toLowerCase()
    const [rolePart, countryPart] = label.split('/')
    const isCountry = /^[A-Z]{2,3}$/.test(label)
    const isRole = ['top', 'jungle', 'mid', 'adc', 'support', 'bot'].includes(normalizedLabel)
    const isRoleCountry = Boolean(countryPart) && ['top', 'jungle', 'mid', 'adc', 'support', 'bot'].includes(rolePart?.toLowerCase())
    const isRegion = ['EUW', 'EUNE', 'NA', 'KR', 'TR', 'BR', 'JP', 'LAS', 'LAN', 'OCE', 'RU', 'PH', 'SG', 'TH', 'TW', 'VN'].includes(label.toUpperCase())

    return (
        <div className="flex min-h-6 items-center gap-2 border-r border-white/5 last:border-r-0">
            <div className="flex gap-1 items-center">
                {showIcon && isRoleCountry ? (
                    <>
                        <RoleIcon role={rolePart} className="w-4 h-4 text-white" />
                        <Flag code={countryPart} className="!w-5 !h-3.5" />
                    </>
                ) : showIcon && isRole ? (
                    <RoleIcon role={label} className="w-4 h-4 text-white" />
                ) : showIcon && isCountry ? (
                    <Flag code={label} className="!w-5 !h-3.5" />
                ) : showIcon && isRegion ? (
                    <Icon type="leagues" className="w-4 h-4 text-white" />
                ) : null}
                <span>{label}</span>
                <span className="font-medium">#{value ?? '-'}</span>
            </div>
        </div>
    )
}

function PlayerStreamCard({ source }: { source: any }) {
    if (!source) {
        return null
    }

    const stream = source.type === 'live' ? source.stream : null
    const twitchUsername = stream?.username ?? getTwitchUsername(source.link)
    const twitchHref = twitchUsername ? `https://twitch.tv/${twitchUsername}` : source.link
    const canEmbedTwitch = !!twitchUsername

    return (
        <div className="bg-pb-graymid rounded-[28px] flex flex-col overflow-hidden border border-white/5">
            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                    <div className={cn(
                        'w-2.5 h-2.5 rounded-full',
                        stream ? 'bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]' : 'bg-white/25',
                    )} />
                    <span className="font-bold text-sm">{stream ? 'Live on Twitch' : 'Twitch'}</span>
                    {stream?.viewerCount > 0 && (
                        <span className="text-xs opacity-70">{stream.viewerCount} viewers</span>
                    )}
                </div>
                <a
                    href={twitchHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs bg-pb-grayhover px-3 py-1.5 rounded-lg hover:bg-pb-graylight transition-colors font-semibold"
                >
                    Open Twitch
                </a>
            </div>
            {canEmbedTwitch ? (
                stream ? (
                    <iframe
                        src={`https://player.twitch.tv/?channel=${twitchUsername}&parent=${window.location.hostname}`}
                        className="w-full aspect-video"
                        allowFullScreen
                    />
                ) : (
                    <div className="px-4 pb-4 text-sm text-white/60">Not live right now.</div>
                )
            ) : (
                <div className="px-4 pb-4 text-sm text-white/60">Twitch link available.</div>
            )}
        </div>
    )
}

function getTwitchUsername(link?: string | null) {
    if (!link) return null
    try {
        const url = new URL(link)
        if (!url.hostname.includes('twitch.tv')) return null
        const username = url.pathname.replace(/^\/+/, '').split('/')[0]
        return username || null
    } catch {
        return null
    }
}

function extractYoutubeId(url: string) {
    try {
        const parsed = new URL(url)
        if (parsed.hostname.includes('youtu.be')) {
            return parsed.pathname.replace('/', '')
        }
        if (parsed.pathname.startsWith('/shorts/')) {
            return parsed.pathname.split('/')[2] ?? null
        }
        return parsed.searchParams.get('v')
    } catch {
        return null
    }
}

function getYoutubeEmbedUrl(url: string) {
    try {
        const parsed = new URL(url)
        let videoId: string | null = null

        if (parsed.hostname.includes('youtu.be')) {
            videoId = parsed.pathname.substring(1)
        } else if (parsed.pathname.startsWith('/shorts/')) {
            videoId = parsed.pathname.split('/')[2]
        } else {
            videoId = parsed.searchParams.get('v')
        }

        if (!videoId) return null

        let start = parsed.searchParams.get('t') || parsed.searchParams.get('start')
        if (start) {
            start = start.replace(/[^0-9]/g, '')
        }

        const startQuery = start ? `?start=${start}` : ''

        return `https://www.youtube.com/embed/${videoId}${startQuery}`
    } catch {
        return null
    }
}

function PlayerPentakillsTab({ playerSlug }: { playerSlug: string }) {
    const { data: championData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const { data, isLoading } = useQuery({
        queryKey: ['player-pentakills', playerSlug],
        queryFn: () => api.playerPentakills(playerSlug),
        staleTime: 120_000,
    })

    const rows = data?.data ?? []

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="rounded-[28px] border border-white/5 bg-pb-graymid p-5">
                        <div className="aspect-video rounded-2xl bg-white/5 animate-pulse" />
                        <div className="mt-4 h-4 w-40 rounded bg-white/5 animate-pulse" />
                        <div className="mt-2 h-3 w-24 rounded bg-white/5 animate-pulse" />
                    </div>
                ))}
            </div>
        )
    }

    if (rows.length === 0) {
        return (
            <div className="rounded-[28px] border border-white/5 bg-pb-graymid p-6">
                <h2 className="text-lg font-bold">Pentakills</h2>
                <p className="mt-2 text-sm text-white/40">No pentakill videos available for this player yet.</p>
            </div>
        )
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rows.map((row: any) => {
                const champion = championData
                    ? Object.values(championData).find((item) => Number(item.key) === row.championId)
                    : null
                const embedUrl = getYoutubeEmbedUrl(row.url)

                return (
                    <div
                        key={row.id}
                        className="relative overflow-hidden rounded-t-[24px] bg-pb-graymid border border-white/5"
                    >
                        <div className="flex h-14 pl-3 pr-4 justify-between items-center w-full">
                            <div className="flex items-center gap-2 min-w-0">
                                {champion ? (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0">
                                        <img referrerPolicy="no-referrer"
                                            src={getChampionIcon(champion.image.full)}
                                            alt={champion.name}
                                            className="flex object-cover w-full h-full"
                                        />
                                    </span>
                                ) : (
                                    <span className="flex relative justify-center items-center overflow-hidden w-8 h-8 rounded-full bg-[#151515] flex-shrink-0 text-[10px] font-bold text-white/60">
                                        #{row.championId}
                                    </span>
                                )}

                                <div className="flex flex-col items-start gap-0.5 min-w-0">
                                    <div className="flex items-center gap-1 text-[13px] font-bold truncate">
                                        {champion?.name ?? `Champion #${row.championId}`}
                                    </div>
                                    <div className="text-[11px] text-white/45 uppercase tracking-wide">
                                        Pentakill Video
                                    </div>
                                </div>
                            </div>

                            <a
                                href={row.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-bold uppercase tracking-wide text-brand-500 hover:text-brand-400 flex-shrink-0"
                            >
                                YouTube
                            </a>
                        </div>

                        <div className="w-full aspect-video bg-pb-graydark">
                            {embedUrl ? (
                                <iframe
                                    className="w-full aspect-video"
                                    src={embedUrl}
                                    title={champion?.name ?? 'Pentakill video'}
                                    referrerPolicy="strict-origin-when-cross-origin"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                    allowFullScreen
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-sm text-white/45">
                                    Video unavailable
                                </div>
                            )}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}
