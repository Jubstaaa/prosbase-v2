import type {
    PlayerAccountPlacements,
    PlayerOverview,
    PlayerOverviewAccount,
    PlayerPeak,
    PlayerProfile,
} from '@prosbase/shared/player'

import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

const ROLE_LABELS = new Set(['adc', 'bot', 'jungle', 'mid', 'support', 'top'])

export interface OverviewSummary {
    allTimePeak: PlayerPeak | undefined
    countryLabel: string
    currentLp: number
    currentRank: null | string
    losses: number
    opggHref: string | undefined
    placements: null | PlayerAccountPlacements | undefined
    regionLabel: string
    roleLabel: string
    seasonPeak: PlayerPeak | undefined
    updatedAt: null | string | undefined
    wins: number
}

export type PlacementKind =
    | { country: string; kind: 'role-country'; role: string }
    | { kind: 'country' }
    | { kind: 'none' }
    | { kind: 'region' }
    | { kind: 'role' }

export function classifyPlacementLabel(label: string): PlacementKind {
    const [rolePart, countryPart] = label.split('/')
    if (rolePart !== undefined && countryPart && isRoleLabel(rolePart))
        return { country: countryPart, kind: 'role-country', role: rolePart }
    if (isRoleLabel(label)) return { kind: 'role' }
    if (/^[A-Z]{2,3}$/.test(label)) return { kind: 'country' }
    if (SUMMONER_REGIONS.some(region => region.code === label.toUpperCase()))
        return { kind: 'region' }
    return { kind: 'none' }
}

export function deriveOverviewSummary(
    overview: PlayerOverview | undefined,
    selectedAccount: PlayerOverviewAccount | undefined,
    player: PlayerProfile
): OverviewSummary {
    const summary = overview?.summary
    const accountPeaks = selectedAccount
        ? overview?.peakSummaryByAccount[selectedAccount.id]
        : null
    const placements = selectedAccount
        ? overview?.placementsByAccount[selectedAccount.id]
        : null

    return {
        allTimePeak: selectedAccount
            ? accountPeaks?.allTimePeak
            : summary?.allTimePeak,
        countryLabel:
            selectedAccount?.countryCode ??
            player.nationalities[0]?.code ??
            '-',
        currentLp: selectedAccount
            ? (selectedAccount.leaguePoints ?? 0)
            : (summary?.currentRank.leaguePoints ?? 0),
        currentRank: selectedAccount
            ? (selectedAccount.rank ?? null)
            : (summary?.currentRank.rank ?? null),
        losses: selectedAccount ? (selectedAccount.losses ?? 0) : 0,
        opggHref: selectedAccount
            ? `https://www.op.gg/summoners/${selectedAccount.region}/${selectedAccount.gameName}-${selectedAccount.tagLine}`
            : undefined,
        placements,
        regionLabel: placements?.region.label ?? selectedAccount?.region ?? '-',
        roleLabel: selectedAccount?.role
            ? selectedAccount.role.toLowerCase()
            : (player.role ?? '-').toLowerCase(),
        seasonPeak: selectedAccount
            ? accountPeaks?.seasonPeak
            : summary?.seasonPeak,
        updatedAt: selectedAccount?.updatedAt ?? summary?.lastUpdated,
        wins: selectedAccount ? (selectedAccount.wins ?? 0) : 0,
    }
}

function isRoleLabel(value: string) {
    return ROLE_LABELS.has(value.toLowerCase())
}
