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
    return selectedAccount
        ? accountSummary(overview, selectedAccount, player)
        : playerSummary(overview, player)
}

function accountRecord(account: PlayerOverviewAccount) {
    return {
        currentLp: account.leaguePoints ?? 0,
        currentRank: account.rank ?? null,
        losses: account.losses ?? 0,
        wins: account.wins ?? 0,
    }
}

function accountSummary(
    overview: PlayerOverview | undefined,
    account: PlayerOverviewAccount,
    player: PlayerProfile
): OverviewSummary {
    const accountPeaks = overview?.peakSummaryByAccount[account.id]
    const placements = overview?.placementsByAccount[account.id]

    return {
        allTimePeak: accountPeaks?.allTimePeak,
        countryLabel:
            account.countryCode ?? player.nationalities[0]?.code ?? '-',
        ...accountRecord(account),
        opggHref: `https://www.op.gg/summoners/${account.region}/${account.gameName}-${account.tagLine}`,
        placements,
        regionLabel: placements?.region.label ?? account.region,
        roleLabel: roleLabelOf(account.role, player),
        seasonPeak: accountPeaks?.seasonPeak,
        updatedAt: account.updatedAt ?? overview?.summary.lastUpdated,
        wins: account.wins ?? 0,
    }
}

function countryLabelOf(accountCode: null | string, player: PlayerProfile) {
    return accountCode ?? player.nationalities[0]?.code ?? '-'
}

function isRoleLabel(value: string) {
    return ROLE_LABELS.has(value.toLowerCase())
}

function playerSummary(
    overview: PlayerOverview | undefined,
    player: PlayerProfile
): OverviewSummary {
    const summary = overview?.summary

    return {
        allTimePeak: summary?.allTimePeak,
        countryLabel: countryLabelOf(null, player),
        currentLp: summary?.currentRank.leaguePoints ?? 0,
        currentRank: summary?.currentRank.rank ?? null,
        losses: 0,
        opggHref: undefined,
        placements: null,
        regionLabel: '-',
        roleLabel: roleLabelOf(null, player),
        seasonPeak: summary?.seasonPeak,
        updatedAt: summary?.lastUpdated,
        wins: 0,
    }
}

function roleLabelOf(accountRole: null | string, player: PlayerProfile) {
    return accountRole
        ? accountRole.toLowerCase()
        : (player.role ?? '-').toLowerCase()
}
