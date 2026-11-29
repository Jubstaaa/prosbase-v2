import type {
    PlayerOverview,
    PlayerOverviewAccount,
    PlayerProfile,
    PlayerSummoner,
} from '@prosbase/shared/player'

import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import useEmblaCarousel from 'embla-carousel-react'

import { getProfileIconUrl } from '@/lib/lol/ddragon.ts'
import { useDdragonVersion } from '@/lib/lol/use-ddragon.ts'

import {
    deriveOverviewSummary,
    type OverviewSummary,
} from './overview-summary.ts'
import { PlacementCard } from './placement-card.tsx'
import { RankRow } from './rank-row.tsx'

interface OverviewSummaryCardProps {
    onSelectAccount: (accountId: string) => void
    overview?: PlayerOverview | undefined
    player: PlayerProfile
    selectedAccount?: PlayerOverviewAccount | undefined
    selectedSummoner?: null | PlayerSummoner | undefined
    sortedAccounts: PlayerSummoner[]
}

export function OverviewSummaryCard({
    onSelectAccount,
    overview,
    player,
    selectedAccount,
    selectedSummoner,
    sortedAccounts,
}: OverviewSummaryCardProps) {
    const { data: ddragonVersion } = useDdragonVersion()
    const summary = deriveOverviewSummary(overview, selectedAccount, player)
    const accountLabel = selectedAccount
        ? `${selectedAccount.gameName}#${selectedAccount.tagLine}`
        : null

    return (
        <div className="flex flex-col gap-6">
            <OverviewHeader
                accountLabel={accountLabel}
                ddragonVersion={ddragonVersion}
                player={player}
                selectedSummoner={selectedSummoner}
            />
            <PlacementGrid summary={summary} />
            <AccountSwitcher
                accounts={sortedAccounts}
                ddragonVersion={ddragonVersion}
                onSelectAccount={onSelectAccount}
                selected={selectedSummoner}
            />
            <div className="flex flex-col items-start border-t border-white/5 w-full">
                <RankRow
                    createdAt={selectedAccount?.createdAt}
                    leaguePoints={summary.currentLp}
                    losses={summary.losses}
                    opggHref={summary.opggHref}
                    rank={summary.currentRank}
                    title="Current Rank"
                    updatedAt={summary.updatedAt}
                    wins={summary.wins}
                />
                <RankRow
                    className="border-t border-white/5"
                    leaguePoints={summary.seasonPeak?.leaguePoints ?? 0}
                    peak={summary.seasonPeak}
                    rank={summary.seasonPeak?.rank ?? null}
                    title="Season Peak"
                />
                <RankRow
                    className="border-t border-white/5"
                    leaguePoints={summary.allTimePeak?.leaguePoints ?? 0}
                    peak={summary.allTimePeak}
                    rank={summary.allTimePeak?.rank ?? null}
                    title="All Time Peak"
                />
            </div>
        </div>
    )
}

function AccountSwitcher({
    accounts,
    ddragonVersion,
    onSelectAccount,
    selected,
}: {
    accounts: PlayerSummoner[]
    ddragonVersion: string | undefined
    onSelectAccount: (accountId: string) => void
    selected: null | PlayerSummoner | undefined
}) {
    const [emblaRef] = useEmblaCarousel({
        align: 'start',
        containScroll: 'trimSnaps',
        dragFree: true,
    })

    return (
        <div className="py-3 border-y border-white/5 w-full">
            <div className="flex flex-col items-start justify-center gap-4">
                <span className="font-bold">Accounts</span>
                <div className="w-full overflow-hidden" ref={emblaRef}>
                    <ToggleButtonGroup
                        aria-label="Account"
                        className="flex items-center gap-3"
                        disallowEmptySelection
                        onSelectionChange={keys => {
                            const [id] = keys
                            if (id !== undefined) onSelectAccount(String(id))
                        }}
                        selectedKeys={selected ? [selected.id] : []}
                        selectionMode="single">
                        {accounts.map(summoner => (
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
    )
}

function OverviewHeader({
    accountLabel,
    ddragonVersion,
    player,
    selectedSummoner,
}: {
    accountLabel: null | string
    ddragonVersion: string | undefined
    player: PlayerProfile
    selectedSummoner: null | PlayerSummoner | undefined
}) {
    return (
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
    )
}

function PlacementGrid({ summary }: { summary: OverviewSummary }) {
    const { countryLabel, placements, regionLabel, roleLabel } = summary
    const roleCountry = `${roleLabel}/${countryLabel}`

    return (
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
                    label={roleCountry}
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
                    label={roleCountry}
                    value={placements?.region.roleCountry}
                />
            </div>
        </div>
    )
}
