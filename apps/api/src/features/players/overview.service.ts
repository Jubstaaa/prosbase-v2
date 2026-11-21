import { db, peakScore, splits, summoners } from '@prosbase/db'
import { and, desc, eq } from 'drizzle-orm'
import type {
    PlayerAccountPeaks,
    PlayerAccountPlacements,
    PlayerOverview,
    PlayerOverviewAccount,
    PlayerOverviewSummary,
} from '@prosbase/shared'
import { playerSlugIs } from '../../lib/player-slug.ts'
import { loadPeakHistory, toPeak, type PeakRow } from './peaks.ts'
import { findPlacement, getPlacementRows } from './placements.ts'
import { visiblePlayerCondition, playerNotFound } from './visibility.ts'

type Account = PlayerOverviewAccount<Date>
type PlacementRows = Awaited<ReturnType<typeof getPlacementRows>>

interface PlacementFilter {
    role: string | null
    countryCode: string | null
}

export async function getPlayerOverviewBySlug(slug: string): Promise<PlayerOverview<Date>> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        with: { nationalities: true },
    })
    if (!player) throw playerNotFound()

    const role = player.role?.toLowerCase() ?? null
    const countryCode = player.nationalities[0]?.countryCode ?? null
    const accounts = await loadAccounts(player.id, { role, countryCode })

    const [placementsByAccount, peaks] = await Promise.all([
        loadPlacements(player.id, accounts, { role, countryCode }),
        loadPeaks(player.id, accounts),
    ])

    return {
        playerId: player.id,
        slug: player.slug,
        rosterName: player.rosterName,
        realName: player.realName,
        role: player.role,
        countryCode,
        summary: { ...summarizeAccounts(accounts), seasonPeak: peaks.seasonPeak, allTimePeak: peaks.allTimePeak },
        peakSummaryByAccount: peaks.byAccount,
        placementsByAccount,
        accounts,
    }
}

// Best account first: the summary's current rank and selected account are accounts[0].
async function loadAccounts(playerId: number, { role, countryCode }: PlacementFilter): Promise<Account[]> {
    const rows = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            profileIcon: summoners.profileIcon,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            peakedRank: summoners.peakedRank,
            peakedLp: summoners.peakedLp,
            createdAt: summoners.createdAt,
            updatedAt: summoners.updatedAt,
        })
        .from(summoners)
        .where(eq(summoners.playerId, playerId))
        .orderBy(desc(peakScore(summoners.rank, summoners.leaguePoints)))

    return rows.map(({ id, gameName, tagLine, region, profileIcon, ...ranked }) => ({
        id,
        gameName,
        tagLine,
        region,
        profileIcon,
        role,
        countryCode,
        ...ranked,
    }))
}

function summarizeAccounts(accounts: Account[]): Omit<PlayerOverviewSummary<Date>, keyof PlayerAccountPeaks> {
    const best = accounts[0] ?? null
    const totalWins = accounts.reduce((sum, account) => sum + (account.wins ?? 0), 0)
    const totalLosses = accounts.reduce((sum, account) => sum + (account.losses ?? 0), 0)
    const totalGames = totalWins + totalLosses
    const updates = accounts.flatMap((account) => (account.updatedAt ? [account.updatedAt] : []))

    return {
        selectedAccountId: best?.id ?? null,
        currentRank: { rank: best?.rank ?? null, leaguePoints: best?.leaguePoints ?? 0 },
        totalWins,
        totalLosses,
        totalGames,
        winRate: totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
        lastUpdated: updates.length > 0 ? new Date(Math.max(...updates.map((date) => date.getTime()))) : null,
    }
}

async function loadPlacements(
    playerId: number,
    accounts: Account[],
    filter: PlacementFilter,
): Promise<Record<string, PlayerAccountPlacements>> {
    const regions = [...new Set(accounts.map((account) => account.region))]
    const [globalRows, ...regionalRows] = await Promise.all([getPlacementRows(), ...regions.map((region) => getPlacementRows(region))])
    const rowsByRegion = new Map(regions.map((region, index) => [region, regionalRows[index] ?? []]))

    return Object.fromEntries(
        accounts.map((account) => [
            account.id,
            {
                global: placementIn(globalRows, 'GB', playerId, filter),
                region: placementIn(rowsByRegion.get(account.region) ?? [], account.region, playerId, filter),
            },
        ]),
    )
}

function placementIn(rows: PlacementRows, label: string, playerId: number, { role, countryCode }: PlacementFilter) {
    return {
        label,
        overall: findPlacement(rows, playerId),
        role: findPlacement(rows, playerId, { role }),
        country: findPlacement(rows, playerId, { countryCode }),
        roleCountry: findPlacement(rows, playerId, { role, countryCode }),
    }
}

async function loadPeaks(playerId: number, accounts: Account[]) {
    const [currentSplit, history] = await Promise.all([
        db.query.splits.findFirst({ where: eq(splits.isCurrent, true), with: { season: true } }),
        loadPeakHistory(playerId),
    ])
    // The live split's rows have no split id yet; archived rows count when they belong to
    // the current season.
    const inCurrentSeason = (row: PeakRow) => row.splitId === null || (!!currentSplit && row.seasonId === currentSplit.seasonId)

    const byAccount: Record<string, PlayerAccountPeaks> = Object.fromEntries(
        accounts.map((account) => {
            const puuid = account.id
            return [
                puuid,
                {
                    seasonPeak: toPeak(history.find((row) => row.summonerId === puuid && inCurrentSeason(row))),
                    allTimePeak: toPeak(history.find((row) => row.summonerId === puuid)),
                },
            ]
        }),
    )

    return { byAccount, seasonPeak: toPeak(history.find(inCurrentSeason)), allTimePeak: toPeak(history[0]) }
}
