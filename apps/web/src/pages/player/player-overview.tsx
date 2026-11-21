import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import useEmblaCarousel from 'embla-carousel-react'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { getProfileIconUrl } from '@/lib/ddragon.ts'
import { useDdragonVersion } from '@/lib/use-ddragon.ts'
import { cn } from '@/lib/cn.ts'
import { formatRank, timeAgo, winRate } from '@/lib/format.ts'
import { getRankImage } from '@/lib/images.ts'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { usePlayerQuery } from '@/pages/player/use-player.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { getStreamSource } from '@/pages/player/player.utils.ts'
import { PlayerPeakContext } from './player-peak-context.tsx'
import type { PlayerOverview, PlayerOverviewAccount, PlayerPeak, PlayerProfile, PlayerSummoner } from '@prosbase/shared'

export function PlayerOverviewTab() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    const {
        data: overview,
        isLoadingError: isOverviewError,
        refetch: refetchOverview,
    } = useQuery({ ...playerQueries.overview(slug ?? ''), enabled: !!slug })

    const sortedAccounts = useMemo(
        () => [...(player?.summoners ?? [])].sort((a, b) => (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)),
        [player?.summoners],
    )
    const hasAccounts = sortedAccounts.length > 0
    const streamSource = getStreamSource(player)
    const hasStreamCard = !!streamSource
    const defaultAccountId = overview?.summary?.selectedAccountId ?? sortedAccounts[0]?.id ?? null
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(defaultAccountId)

    const [appliedDefaultAccountId, setAppliedDefaultAccountId] = useState(defaultAccountId)
    if (appliedDefaultAccountId !== defaultAccountId) {
        setAppliedDefaultAccountId(defaultAccountId)
        setSelectedAccountId(defaultAccountId)
    }

    const selectedSummoner = sortedAccounts.find((account) => account.id === selectedAccountId) ?? sortedAccounts[0] ?? null
    const selectedAccount =
        overview?.accounts?.find((account) => account.id === selectedAccountId) ??
        overview?.accounts?.find((account) => account.id === selectedSummoner?.id) ??
        overview?.accounts?.[0]

    if (!player) return null

    return (
        <div
            className={cn(
                'items-start gap-6',
                hasAccounts && hasStreamCard ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px]' : 'flex flex-col',
            )}
        >
            <div className="flex flex-col gap-6">
                {hasAccounts && (
                    <div className="bg-pb-graymid rounded-[28px] border border-white/5 p-5 lg:p-6">
                        {isOverviewError && (
                            <ErrorMessage
                                message="Failed to load this player's ranked overview."
                                onRetry={() => void refetchOverview()}
                                className="py-4"
                            />
                        )}
                        <OverviewSummaryCard
                            player={player}
                            overview={overview}
                            sortedAccounts={sortedAccounts}
                            selectedSummoner={selectedSummoner}
                            selectedAccount={selectedAccount}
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
    onSelectAccount,
}: {
    player: PlayerProfile
    overview?: PlayerOverview
    sortedAccounts: PlayerSummoner[]
    selectedSummoner?: PlayerSummoner | null
    selectedAccount?: PlayerOverviewAccount
    onSelectAccount: (accountId: string) => void
}) {
    // Icons wait for the version: drawn with the fallback version first, each one was
    // downloaded twice, competing with the hero photo for bandwidth.
    const { data: ddragonVersion } = useDdragonVersion()
    const summary = overview?.summary
    const accountPeakSummary = selectedAccount ? overview?.peakSummaryByAccount?.[selectedAccount.id] : null
    const accountLabel = selectedAccount ? `${selectedAccount.gameName}#${selectedAccount.tagLine}` : null
    const currentRank = selectedAccount ? (selectedAccount.rank ?? null) : (summary?.currentRank?.rank ?? null)
    const currentLp = selectedAccount ? (selectedAccount.leaguePoints ?? 0) : (summary?.currentRank?.leaguePoints ?? 0)
    const seasonPeak: PlayerPeak | undefined = selectedAccount ? accountPeakSummary?.seasonPeak : summary?.seasonPeak
    const allTimePeak: PlayerPeak | undefined = selectedAccount ? accountPeakSummary?.allTimePeak : summary?.allTimePeak
    const wins = selectedAccount ? (selectedAccount.wins ?? 0) : 0
    const losses = selectedAccount ? (selectedAccount.losses ?? 0) : 0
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
                    {selectedSummoner?.profileIcon && ddragonVersion ? (
                        <img
                            referrerPolicy="no-referrer"
                            src={getProfileIconUrl(selectedSummoner.profileIcon, ddragonVersion)}
                            alt={accountLabel ?? player.rosterName ?? ''}
                            className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                        />
                    ) : (
                        <div className="w-16 h-16 rounded-xl bg-pb-graydark border border-white/5" />
                    )}

                    <div className="min-w-0">
                        <div className="text-xl font-bold truncate">{player.rosterName}</div>
                        <div className="text-xs font-medium tracking-wide uppercase text-white/55">Player Ranked Overview</div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col gap-2 border-y border-white/5 w-full p-4">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 uppercase text-xs font-bold w-full">
                    <PlacementCard label={placements?.global?.label ?? 'GB'} value={placements?.global?.overall} icon="world" />
                    <PlacementCard label={roleLabel} value={placements?.global?.role} />
                    <PlacementCard label={countryLabel} value={placements?.global?.country} />
                    <PlacementCard label={`${roleLabel}/${countryLabel}`} value={placements?.global?.roleCountry} />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 uppercase text-xs font-bold w-full">
                    <PlacementCard label={regionLabel} value={placements?.region?.overall} regionCode={regionLabel} />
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
                            {sortedAccounts.map((summoner) => (
                                <button
                                    key={summoner.id}
                                    type="button"
                                    onClick={() => onSelectAccount(summoner.id)}
                                    className={cn(
                                        'inline-flex items-center gap-2 rounded-lg bg-pb-graydark px-4 h-8 text-pb-white font-bold text-xs opacity-70 shrink-0 border border-transparent',
                                        summoner.id === selectedSummoner?.id && '!opacity-100 border-l border-brand-500 border-white/10',
                                    )}
                                >
                                    {summoner.profileIcon && ddragonVersion ? (
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={getProfileIconUrl(summoner.profileIcon, ddragonVersion)}
                                            alt=""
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
                    opggHref={
                        selectedAccount
                            ? `https://www.op.gg/summoners/${selectedAccount.region}/${selectedAccount.gameName}-${selectedAccount.tagLine}`
                            : undefined
                    }
                />
                <RankRow
                    title="Season Peak"
                    rank={seasonPeak?.rank ?? null}
                    leaguePoints={seasonPeak?.leaguePoints ?? 0}
                    peak={seasonPeak}
                    className="border-t border-white/5"
                />
                <RankRow
                    title="All Time Peak"
                    rank={allTimePeak?.rank ?? null}
                    leaguePoints={allTimePeak?.leaguePoints ?? 0}
                    peak={allTimePeak}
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
    peak,
    className,
}: {
    title: string
    rank: string | null
    leaguePoints: number
    peak?: PlayerPeak
    wins?: number
    losses?: number
    updatedAt?: string | null
    createdAt?: string | null
    opggHref?: string
    className?: string
}) {
    const totalGames = (wins ?? 0) + (losses ?? 0)
    const timestamp = updatedAt ?? createdAt ?? null

    return (
        <div className={cn('grid grid-cols-1 lg:grid-cols-2 justify-center items-center w-full p-4', className)}>
            <div className="flex gap-6 items-center">
                <img
                    referrerPolicy="no-referrer"
                    src={getRankImage(rank)}
                    alt={rank ?? 'Unranked'}
                    className="w-[88px] h-[88px] object-contain"
                />
                <div className="flex flex-col justify-center items-start gap-1">
                    <span className="flex items-center gap-2 text-xs font-medium text-brand-500 tracking-wide uppercase">
                        {title}
                        {opggHref && (
                            <a
                                className="bg-blue-600 px-2 py-1 leading-none text-pb-white"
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
                    <PlayerPeakContext peak={peak} />
                </div>
            </div>

            <div className="flex items-center justify-around lg:justify-end gap-3">
                {totalGames > 0 && (
                    <>
                        <div className="flex flex-col justify-center items-center gap-1 text-sm font-bold">
                            <span className="text-brand-500">W/L</span>
                            <span className="opacity-80">
                                {wins}/{losses}
                            </span>
                        </div>
                        <div className="flex flex-col justify-center items-center gap-1 text-sm font-bold">
                            <span className="text-brand-500">WR</span>
                            <span className="opacity-80">{winRate(wins ?? 0, losses ?? 0)}</span>
                        </div>
                    </>
                )}
                {timestamp && (
                    <div className="flex flex-col justify-center items-center gap-1 opacity-50 text-xs font-bold">
                        <span className="font-medium">Updated</span>
                        <span>{timeAgo(timestamp).toUpperCase()}</span>
                    </div>
                )}
            </div>
        </div>
    )
}

function PlacementCard({
    label,
    value,
    showIcon = true,
    icon,
    regionCode,
}: {
    label: string
    value?: number | null
    showIcon?: boolean
    icon?: string
    regionCode?: string
}) {
    const normalizedLabel = label.toLowerCase()
    const [rolePart, countryPart] = label.split('/')
    const isCountry = /^[A-Z]{2,3}$/.test(label)
    const isRole = ['top', 'jungle', 'mid', 'adc', 'support', 'bot'].includes(normalizedLabel)
    const isRoleCountry =
        rolePart !== undefined && Boolean(countryPart) && ['top', 'jungle', 'mid', 'adc', 'support', 'bot'].includes(rolePart.toLowerCase())
    const isRegion = SUMMONER_REGIONS.some((region) => region.code === label.toUpperCase())

    return (
        <div className="flex min-h-6 items-center gap-2 border-r border-white/5 last:border-r-0">
            <div className="flex gap-1 items-center">
                {regionCode ? (
                    <RegionIcon region={regionCode} className="w-5 h-5" />
                ) : icon ? (
                    <Icon type={icon} className="w-5 h-5 text-white" />
                ) : showIcon && isRoleCountry ? (
                    <>
                        <RoleIcon role={rolePart} className="w-4 h-4 text-white" />
                        <Flag code={countryPart} className="!w-5 !h-3.5" />
                    </>
                ) : showIcon && isRole ? (
                    <RoleIcon role={label} className="w-4 h-4 text-white" />
                ) : showIcon && isCountry ? (
                    <>
                        <Icon type="all-roles" className="w-4 h-4 text-white" />
                        <Flag code={label} className="!w-5 !h-3.5" />
                    </>
                ) : showIcon && isRegion ? (
                    <Icon type="all-roles" className="w-4 h-4 text-white" />
                ) : null}
                <span>{label}</span>
                <span className="font-medium">#{value ?? '-'}</span>
            </div>
        </div>
    )
}

function PlayerStreamCard({ source }: { source: ReturnType<typeof getStreamSource> }) {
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
                    <div
                        className={cn(
                            'w-2.5 h-2.5 rounded-full',
                            stream ? 'bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]' : 'bg-white/25',
                        )}
                    />
                    <span className="font-bold text-sm">{stream ? 'Live on Twitch' : 'Twitch'}</span>
                    {stream && stream.viewerCount > 0 && <span className="text-xs opacity-70">{stream.viewerCount} viewers</span>}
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
        // Stream links are stored as free text; one that is not a URL has no username.
        return null
    }
}
