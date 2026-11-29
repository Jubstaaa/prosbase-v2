import type {
    PlayerOverview,
    PlayerOverviewAccount,
    PlayerPeak,
    PlayerProfile,
    PlayerSummoner,
} from '@prosbase/shared'

import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { useQuery } from '@tanstack/react-query'
import useEmblaCarousel from 'embla-carousel-react'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router'

import { ErrorMessage } from '@/components/error-message.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { cn } from '@/lib/cn.ts'
import { getProfileIconUrl } from '@/lib/ddragon.ts'
import { formatRank, timeAgo, winRate } from '@/lib/format.ts'
import { getRankImage } from '@/lib/images.ts'
import { twitchEmbedUrl, twitchUsername } from '@/lib/twitch.ts'
import { useDdragonVersion } from '@/lib/use-ddragon.ts'
import { playerQueries } from '@/pages/player/player.queries.ts'
import { getStreamSource } from '@/pages/player/player.utils.ts'
import { usePlayerQuery } from '@/pages/player/use-player.ts'

import { PlayerPeakContext } from './player-peak-context.tsx'

export function PlayerOverviewTab() {
    const { slug } = useParams()
    const { data: player } = usePlayerQuery(slug)
    const {
        data: overview,
        isLoadingError: isOverviewError,
        refetch: refetchOverview,
    } = useQuery({ ...playerQueries.overview(slug ?? ''), enabled: !!slug })

    const sortedAccounts = useMemo(
        () =>
            [...(player?.summoners ?? [])].sort(
                (a, b) => (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)
            ),
        [player?.summoners]
    )
    const hasAccounts = sortedAccounts.length > 0
    const streamSource = getStreamSource(player)
    const hasStreamCard = !!streamSource
    const defaultAccountId =
        overview?.summary.selectedAccountId ?? sortedAccounts[0]?.id ?? null
    const [selectedAccountId, setSelectedAccountId] = useState<null | string>(
        defaultAccountId
    )

    const [appliedDefaultAccountId, setAppliedDefaultAccountId] =
        useState(defaultAccountId)
    if (appliedDefaultAccountId !== defaultAccountId) {
        setAppliedDefaultAccountId(defaultAccountId)
        setSelectedAccountId(defaultAccountId)
    }

    const selectedSummoner =
        sortedAccounts.find(account => account.id === selectedAccountId) ??
        sortedAccounts[0] ??
        null
    const selectedAccount =
        overview?.accounts.find(account => account.id === selectedAccountId) ??
        overview?.accounts.find(
            account => account.id === selectedSummoner?.id
        ) ??
        overview?.accounts[0]

    if (!player) return null

    return (
        <div
            className={cn(
                'items-start gap-6',
                hasAccounts && hasStreamCard
                    ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px]'
                    : 'flex flex-col'
            )}>
            <div className="flex flex-col gap-6">
                {hasAccounts && (
                    <div className="bg-pb-graymid rounded-[28px] border border-white/5 p-5 lg:p-6">
                        {isOverviewError && (
                            <ErrorMessage
                                className="py-4"
                                message="Failed to load this player's ranked overview."
                                onRetry={() => void refetchOverview()}
                            />
                        )}
                        <OverviewSummaryCard
                            onSelectAccount={setSelectedAccountId}
                            overview={overview}
                            player={player}
                            selectedAccount={selectedAccount}
                            selectedSummoner={selectedSummoner}
                            sortedAccounts={sortedAccounts}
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
    onSelectAccount,
    overview,
    player,
    selectedAccount,
    selectedSummoner,
    sortedAccounts,
}: {
    onSelectAccount: (accountId: string) => void
    overview?: PlayerOverview | undefined
    player: PlayerProfile
    selectedAccount?: PlayerOverviewAccount | undefined
    selectedSummoner?: null | PlayerSummoner | undefined
    sortedAccounts: PlayerSummoner[]
}) {
    const { data: ddragonVersion } = useDdragonVersion()
    const summary = overview?.summary
    const accountPeakSummary = selectedAccount
        ? overview?.peakSummaryByAccount[selectedAccount.id]
        : null
    const accountLabel = selectedAccount
        ? `${selectedAccount.gameName}#${selectedAccount.tagLine}`
        : null
    const currentRank = selectedAccount
        ? (selectedAccount.rank ?? null)
        : (summary?.currentRank.rank ?? null)
    const currentLp = selectedAccount
        ? (selectedAccount.leaguePoints ?? 0)
        : (summary?.currentRank.leaguePoints ?? 0)
    const seasonPeak: PlayerPeak | undefined = selectedAccount
        ? accountPeakSummary?.seasonPeak
        : summary?.seasonPeak
    const allTimePeak: PlayerPeak | undefined = selectedAccount
        ? accountPeakSummary?.allTimePeak
        : summary?.allTimePeak
    const wins = selectedAccount ? (selectedAccount.wins ?? 0) : 0
    const losses = selectedAccount ? (selectedAccount.losses ?? 0) : 0
    const placements = selectedAccount
        ? overview?.placementsByAccount[selectedAccount.id]
        : null
    const roleLabel = selectedAccount?.role
        ? selectedAccount.role.toLowerCase()
        : (player.role ?? '-').toLowerCase()
    const countryLabel =
        selectedAccount?.countryCode ?? player.nationalities[0]?.code ?? '-'
    const regionLabel =
        placements?.region.label ?? selectedAccount?.region ?? '-'
    const [accountsEmblaRef] = useEmblaCarousel({
        align: 'start',
        containScroll: 'trimSnaps',
        dragFree: true,
    })

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                    {selectedSummoner?.profileIcon && ddragonVersion ? (
                        <img
                            alt={accountLabel ?? player.rosterName ?? ''}
                            className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                            referrerPolicy="no-referrer"
                            src={getProfileIconUrl(
                                selectedSummoner.profileIcon,
                                ddragonVersion
                            )}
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
                    <PlacementCard
                        icon="world"
                        label={placements?.global.label ?? 'GB'}
                        value={placements?.global.overall}
                    />
                    <PlacementCard
                        label={roleLabel}
                        value={placements?.global.role}
                    />
                    <PlacementCard
                        label={countryLabel}
                        value={placements?.global.country}
                    />
                    <PlacementCard
                        label={`${roleLabel}/${countryLabel}`}
                        value={placements?.global.roleCountry}
                    />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 uppercase text-xs font-bold w-full">
                    <PlacementCard
                        label={regionLabel}
                        regionCode={regionLabel}
                        value={placements?.region.overall}
                    />
                    <PlacementCard
                        label={roleLabel}
                        value={placements?.region.role}
                    />
                    <PlacementCard
                        label={countryLabel}
                        value={placements?.region.country}
                    />
                    <PlacementCard
                        label={`${roleLabel}/${countryLabel}`}
                        value={placements?.region.roleCountry}
                    />
                </div>
            </div>

            <div className="py-3 border-y border-white/5 w-full">
                <div className="flex flex-col items-start justify-center gap-4">
                    <span className="font-bold">Accounts</span>
                    <div
                        className="w-full overflow-hidden"
                        ref={accountsEmblaRef}>
                        <ToggleButtonGroup
                            aria-label="Account"
                            className="flex items-center gap-3"
                            disallowEmptySelection
                            onSelectionChange={keys => {
                                const [id] = keys
                                if (id !== undefined)
                                    onSelectAccount(String(id))
                            }}
                            selectedKeys={
                                selectedSummoner ? [selectedSummoner.id] : []
                            }
                            selectionMode="single">
                            {sortedAccounts.map(summoner => (
                                <ToggleButton
                                    className="inline-flex h-8 min-w-0 shrink-0 items-center gap-2 rounded-lg border border-transparent bg-pb-graydark px-4 text-xs font-bold text-pb-white opacity-70 data-[hovered=true]:bg-pb-graydark data-[selected=true]:border-white/10 data-[selected=true]:bg-pb-graydark data-[selected=true]:opacity-100"
                                    id={summoner.id}
                                    key={summoner.id}>
                                    {summoner.profileIcon && ddragonVersion ? (
                                        <img
                                            alt=""
                                            className="w-4 h-4 rounded-full"
                                            referrerPolicy="no-referrer"
                                            src={getProfileIconUrl(
                                                summoner.profileIcon,
                                                ddragonVersion
                                            )}
                                        />
                                    ) : (
                                        <div className="w-4 h-4 rounded-full bg-white/10" />
                                    )}
                                    {summoner.gameName}#{summoner.tagLine}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    </div>
                </div>
            </div>

            <div className="flex flex-col items-start border-t border-white/5 w-full">
                <RankRow
                    createdAt={selectedAccount?.createdAt}
                    leaguePoints={currentLp}
                    losses={losses}
                    opggHref={
                        selectedAccount
                            ? `https://www.op.gg/summoners/${selectedAccount.region}/${selectedAccount.gameName}-${selectedAccount.tagLine}`
                            : undefined
                    }
                    rank={currentRank}
                    title="Current Rank"
                    updatedAt={
                        selectedAccount?.updatedAt ?? summary?.lastUpdated
                    }
                    wins={wins}
                />
                <RankRow
                    className="border-t border-white/5"
                    leaguePoints={seasonPeak?.leaguePoints ?? 0}
                    peak={seasonPeak}
                    rank={seasonPeak?.rank ?? null}
                    title="Season Peak"
                />
                <RankRow
                    className="border-t border-white/5"
                    leaguePoints={allTimePeak?.leaguePoints ?? 0}
                    peak={allTimePeak}
                    rank={allTimePeak?.rank ?? null}
                    title="All Time Peak"
                />
            </div>
        </div>
    )
}

function PlacementCard({
    icon,
    label,
    regionCode,
    showIcon = true,
    value,
}: {
    icon?: IconType | undefined
    label: string
    regionCode?: string | undefined
    showIcon?: boolean | undefined
    value?: null | number | undefined
}) {
    const normalizedLabel = label.toLowerCase()
    const [rolePart, countryPart] = label.split('/')
    const isCountry = /^[A-Z]{2,3}$/.test(label)
    const isRole = ['adc', 'bot', 'jungle', 'mid', 'support', 'top'].includes(
        normalizedLabel
    )
    const isRoleCountry =
        rolePart !== undefined &&
        Boolean(countryPart) &&
        ['adc', 'bot', 'jungle', 'mid', 'support', 'top'].includes(
            rolePart.toLowerCase()
        )
    const isRegion = SUMMONER_REGIONS.some(
        region => region.code === label.toUpperCase()
    )

    return (
        <div className="flex min-h-6 items-center gap-2 border-r border-white/5 last:border-r-0">
            <div className="flex gap-1 items-center">
                {regionCode ? (
                    <RegionIcon className="w-5 h-5" region={regionCode} />
                ) : icon ? (
                    <Icon className="w-5 h-5 text-white" type={icon} />
                ) : showIcon && isRoleCountry ? (
                    <>
                        <RoleIcon
                            className="w-4 h-4 text-white"
                            role={rolePart}
                        />
                        <Flag className="!w-5 !h-3.5" code={countryPart} />
                    </>
                ) : showIcon && isRole ? (
                    <RoleIcon className="w-4 h-4 text-white" role={label} />
                ) : showIcon && isCountry ? (
                    <>
                        <Icon className="w-4 h-4 text-white" type="all-roles" />
                        <Flag className="!w-5 !h-3.5" code={label} />
                    </>
                ) : showIcon && isRegion ? (
                    <Icon className="w-4 h-4 text-white" type="all-roles" />
                ) : null}
                <span>{label}</span>
                <span className="font-medium">#{value ?? '-'}</span>
            </div>
        </div>
    )
}

function PlayerStreamCard({
    source,
}: {
    source: ReturnType<typeof getStreamSource>
}) {
    if (!source) {
        return null
    }

    const stream = source.type === 'live' ? source.stream : null
    const channel = stream?.username ?? twitchUsername(source.link)
    const twitchHref = channel
        ? `https://twitch.tv/${encodeURIComponent(channel)}`
        : source.link
    const canEmbedTwitch = !!channel

    return (
        <div className="bg-pb-graymid rounded-[28px] flex flex-col overflow-hidden border border-white/5">
            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2">
                    <div
                        className={cn(
                            'w-2.5 h-2.5 rounded-full',
                            stream
                                ? 'bg-[#EA1616] shadow-[0_0_6px_rgba(234,22,22,0.5)]'
                                : 'bg-white/25'
                        )}
                    />
                    <span className="font-bold text-sm">
                        {stream ? 'Live on Twitch' : 'Twitch'}
                    </span>
                    {stream && stream.viewerCount > 0 && (
                        <span className="text-xs opacity-70">
                            {stream.viewerCount} viewers
                        </span>
                    )}
                </div>
                <a
                    className="text-xs bg-pb-grayhover px-3 py-1.5 rounded-lg hover:bg-pb-graylight transition-colors font-semibold"
                    href={twitchHref}
                    rel="noopener noreferrer"
                    target="_blank">
                    Open Twitch
                </a>
            </div>
            {canEmbedTwitch ? (
                stream ? (
                    <iframe
                        allowFullScreen
                        className="w-full aspect-video"
                        src={twitchEmbedUrl(channel)}
                        title={`${channel} on Twitch`}
                    />
                ) : (
                    <div className="px-4 pb-4 text-sm text-white/60">
                        Not live right now.
                    </div>
                )
            ) : (
                <div className="px-4 pb-4 text-sm text-white/60">
                    Twitch link available.
                </div>
            )}
        </div>
    )
}

function RankRow({
    className,
    createdAt,
    leaguePoints,
    losses,
    opggHref,
    peak,
    rank,
    title,
    updatedAt,
    wins,
}: {
    className?: string | undefined
    createdAt?: null | string | undefined
    leaguePoints: number
    losses?: number | undefined
    opggHref?: string | undefined
    peak?: PlayerPeak | undefined
    rank: null | string
    title: string
    updatedAt?: null | string | undefined
    wins?: number | undefined
}) {
    const totalGames = (wins ?? 0) + (losses ?? 0)
    const timestamp = updatedAt ?? createdAt ?? null

    return (
        <div
            className={cn(
                'grid grid-cols-1 lg:grid-cols-2 justify-center items-center w-full p-4',
                className
            )}>
            <div className="flex gap-6 items-center">
                <img
                    alt={rank ?? 'Unranked'}
                    className="w-[88px] h-[88px] object-contain"
                    referrerPolicy="no-referrer"
                    src={getRankImage(rank)}
                />
                <div className="flex flex-col justify-center items-start gap-1">
                    <span className="flex items-center gap-2 text-xs font-medium text-brand-500 tracking-wide uppercase">
                        {title}
                        {opggHref && (
                            <a
                                className="bg-blue-600 px-2 py-1 leading-none text-pb-white"
                                href={opggHref}
                                rel="noopener noreferrer"
                                target="_blank">
                                OP.GG
                            </a>
                        )}
                    </span>
                    <div className="flex flex-col item-start justify-center text-lg font-bold">
                        {formatRank(rank)}
                        <span className="text-[15px] leading-none">
                            {leaguePoints} LP
                        </span>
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
                            <span className="opacity-80">
                                {winRate(wins ?? 0, losses ?? 0)}
                            </span>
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
