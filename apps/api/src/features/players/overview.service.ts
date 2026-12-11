import type {
    PlayerAccountPeaks,
    PlayerAccountPlacements,
    PlayerOverview,
    PlayerOverviewAccount,
    PlayerOverviewSummary,
} from '@prosbase/shared/player'

import { db, peakScore, splits, summoners } from '@prosbase/db'
import { and, desc, eq } from 'drizzle-orm'

import { ladderPlacement, ladderWhere } from '@/domain/ladder.ts'
import { playerSlugIs } from '@/domain/player-slug.ts'

import { loadPeakHistory, type PeakRow, toPeak } from './peaks.ts'
import { playerNotFound, visiblePlayerCondition } from './visibility.ts'

type Account = PlayerOverviewAccount<Date>
interface PlacementFilter {
    countryCode: null | string
    role: null | string
}

export async function getPlayerOverviewBySlug(
    slug: string
): Promise<PlayerOverview<Date>> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        with: { nationalities: true },
    })
    if (!player) throw playerNotFound()

    const role = player.role?.toLowerCase() ?? null
    const countryCode = player.nationalities[0]?.countryCode ?? null
    const accounts = await loadAccounts(player.id, { countryCode, role })

    const [placementsByAccount, peaks] = await Promise.all([
        loadPlacements(player.id, accounts, { countryCode, role }),
        loadPeaks(player.id, accounts),
    ])

    return {
        accounts,
        countryCode,
        peakSummaryByAccount: peaks.byAccount,
        placementsByAccount,
        playerId: player.id,
        realName: player.realName,
        role: player.role,
        rosterName: player.rosterName,
        slug: player.slug,
        summary: {
            ...summarizeAccounts(accounts),
            allTimePeak: peaks.allTimePeak,
            seasonPeak: peaks.seasonPeak,
        },
    }
}

async function loadAccounts(
    playerId: number,
    { countryCode, role }: PlacementFilter
): Promise<Account[]> {
    const rows = await db
        .select({
            createdAt: summoners.createdAt,
            gameName: summoners.gameName,
            id: summoners.id,
            leaguePoints: summoners.leaguePoints,
            losses: summoners.losses,
            peakedLp: summoners.peakedLp,
            peakedRank: summoners.peakedRank,
            profileIcon: summoners.profileIcon,
            rank: summoners.rank,
            region: summoners.region,
            tagLine: summoners.tagLine,
            updatedAt: summoners.updatedAt,
            wins: summoners.wins,
        })
        .from(summoners)
        .where(eq(summoners.playerId, playerId))
        .orderBy(desc(peakScore(summoners.rank, summoners.leaguePoints)))

    return rows.map(
        ({ gameName, id, profileIcon, region, tagLine, ...ranked }) => ({
            countryCode,
            gameName,
            id,
            profileIcon,
            region,
            role,
            tagLine,
            ...ranked,
        })
    )
}

async function loadPeaks(playerId: number, accounts: Account[]) {
    const [currentSplit, history] = await Promise.all([
        db.query.splits.findFirst({
            where: eq(splits.isCurrent, true),
            with: { season: true },
        }),
        loadPeakHistory(playerId),
    ])

    const inCurrentSeason = (row: PeakRow) =>
        row.splitId === null ||
        (!!currentSplit && row.seasonId === currentSplit.seasonId)

    const byAccount: Record<string, PlayerAccountPeaks> = Object.fromEntries(
        accounts.map(account => {
            const puuid = account.id
            return [
                puuid,
                {
                    allTimePeak: toPeak(
                        history.find(row => row.puuid === puuid)
                    ),
                    seasonPeak: toPeak(
                        history.find(
                            row => row.puuid === puuid && inCurrentSeason(row)
                        )
                    ),
                },
            ]
        })
    )

    return {
        allTimePeak: toPeak(history[0]),
        byAccount,
        seasonPeak: toPeak(history.find(inCurrentSeason)),
    }
}

async function loadPlacements(
    playerId: number,
    accounts: Account[],
    filter: PlacementFilter
): Promise<Record<string, PlayerAccountPlacements>> {
    const regions = [...new Set(accounts.map(account => account.region))]
    const [global, regional] = await Promise.all([
        placementsIn([], 'GB', playerId, filter),
        Promise.all(
            regions.map(
                async region =>
                    [
                        region,
                        await placementsIn([region], region, playerId, filter),
                    ] as const
            )
        ),
    ])
    const byRegion = new Map(regional)

    return Object.fromEntries(
        accounts.map(account => [
            account.id,
            {
                global,
                region:
                    byRegion.get(account.region) ?? notOnLadder(account.region),
            },
        ])
    )
}

function notOnLadder(label: string) {
    return {
        country: null,
        label,
        overall: null,
        role: null,
        roleCountry: null,
    }
}

async function placementsIn(
    regionCodes: string[],
    label: string,
    playerId: number,
    { countryCode, role }: PlacementFilter
) {
    const countryCodes = countryCode ? [countryCode] : []
    const roles = role ? [role] : []
    const placement = (filters: {
        countryCodes?: string[]
        roles?: string[]
    }) => ladderPlacement(ladderWhere({ regionCodes, ...filters }), playerId)

    const [overall, byRole, byCountry, byRoleCountry] = await Promise.all([
        placement({}),
        placement({ roles }),
        placement({ countryCodes }),
        placement({ countryCodes, roles }),
    ])
    return {
        country: byCountry,
        label,
        overall,
        role: byRole,
        roleCountry: byRoleCountry,
    }
}

function summarizeAccounts(
    accounts: Account[]
): Omit<PlayerOverviewSummary<Date>, keyof PlayerAccountPeaks> {
    const best = accounts[0] ?? null
    const totalWins = accounts.reduce(
        (sum, account) => sum + (account.wins ?? 0),
        0
    )
    const totalLosses = accounts.reduce(
        (sum, account) => sum + (account.losses ?? 0),
        0
    )
    const totalGames = totalWins + totalLosses
    const updates = accounts.flatMap(account =>
        account.updatedAt ? [account.updatedAt] : []
    )

    return {
        currentRank: {
            leaguePoints: best?.leaguePoints ?? 0,
            rank: best?.rank ?? null,
        },
        lastUpdated:
            updates.length > 0
                ? new Date(Math.max(...updates.map(date => date.getTime())))
                : null,
        selectedAccountId: best?.id ?? null,
        totalGames,
        totalLosses,
        totalWins,
        winRate:
            totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
    }
}
