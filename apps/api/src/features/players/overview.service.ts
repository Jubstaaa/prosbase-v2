import { db, peakScore, splits, summoners } from '@prosbase/db'
import { and, desc, eq } from 'drizzle-orm'
import type { PlayerOverview } from '@prosbase/shared'
import { playerSlugIs } from '../../lib/player-slug.ts'
import { loadPeakHistory, toPeak, type PeakRow } from './peaks.ts'
import { findPlacement, getPlacementRows } from './placements.ts'
import { visiblePlayerCondition, playerNotFound } from './visibility.ts'

export async function getPlayerOverviewBySlug(slug: string): Promise<PlayerOverview<Date>> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        with: {
            nationalities: true,
        },
    })

    if (!player) throw playerNotFound()

    const summonerList = await db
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
        .where(eq(summoners.playerId, player.id))
        .orderBy(desc(peakScore(summoners.rank, summoners.leaguePoints)))

    const primaryCountryCode = player.nationalities?.[0]?.countryCode ?? null

    const accounts = summonerList.map((summoner) => ({
        id: summoner.id,
        gameName: summoner.gameName,
        tagLine: summoner.tagLine,
        region: summoner.region,
        profileIcon: summoner.profileIcon,
        role: player.role?.toLowerCase() ?? null,
        countryCode: primaryCountryCode,
        rank: summoner.rank,
        leaguePoints: summoner.leaguePoints,
        wins: summoner.wins,
        losses: summoner.losses,
        peakedRank: summoner.peakedRank,
        peakedLp: summoner.peakedLp,
        createdAt: summoner.createdAt,
        updatedAt: summoner.updatedAt,
    }))

    const currentBestAccount = accounts[0] ?? null
    const totalWins = accounts.reduce((sum, account) => sum + (account.wins ?? 0), 0)
    const totalLosses = accounts.reduce((sum, account) => sum + (account.losses ?? 0), 0)
    const totalGames = totalWins + totalLosses
    const selectedAccount = currentBestAccount ?? accounts[0] ?? null
    const lastUpdated =
        accounts
            .map((account) => account.updatedAt)
            .filter(Boolean)
            .sort((a, b) => new Date(b!).getTime() - new Date(a!).getTime())[0] ?? null
    const uniqueRegions = [...new Set(accounts.map((a) => a.region).filter(Boolean))]
    const [globalRows, ...regionalRows] = await Promise.all([
        getPlacementRows(),
        ...uniqueRegions.map((region) => getPlacementRows(region)),
    ])
    const regionalRowsMap = new Map(uniqueRegions.map((region, idx) => [region, regionalRows[idx]]))

    const placementsByAccount = Object.fromEntries(
        accounts.map((account) => {
            const regionRows = regionalRowsMap.get(account.region) ?? []
            const role = player.role?.toLowerCase() ?? null
            const countryCode = primaryCountryCode

            return [
                account.id,
                {
                    global: {
                        label: 'GB',
                        overall: findPlacement(globalRows, player.id),
                        role: findPlacement(globalRows, player.id, { role }),
                        country: findPlacement(globalRows, player.id, { countryCode }),
                        roleCountry: findPlacement(globalRows, player.id, { role, countryCode }),
                    },
                    region: {
                        label: account.region,
                        overall: findPlacement(regionRows, player.id),
                        role: findPlacement(regionRows, player.id, { role }),
                        country: findPlacement(regionRows, player.id, { countryCode }),
                        roleCountry: findPlacement(regionRows, player.id, { role, countryCode }),
                    },
                },
            ]
        }),
    )

    const currentSplit = await db.query.splits.findFirst({
        where: eq(splits.isCurrent, true),
        with: {
            season: true,
        },
    })

    const history = await loadPeakHistory(player.id)
    const inCurrentSeason = (row: PeakRow) => row.splitId === null || (!!currentSplit && row.seasonId === currentSplit.seasonId)

    const peakSummaryByAccount = Object.fromEntries(
        accounts.map((account) => [
            account.id,
            {
                seasonPeak: toPeak(history.find((row) => row.summonerId === account.id && inCurrentSeason(row))),
                allTimePeak: toPeak(history.find((row) => row.summonerId === account.id)),
            },
        ]),
    )

    const seasonPeak = toPeak(history.find(inCurrentSeason))
    const allTimePeak = toPeak(history[0])

    return {
        playerId: player.id,
        slug: player.slug,
        rosterName: player.rosterName,
        realName: player.realName,
        role: player.role,
        countryCode: primaryCountryCode,
        summary: {
            selectedAccountId: selectedAccount?.id ?? null,
            currentRank: {
                rank: currentBestAccount?.rank ?? null,
                leaguePoints: currentBestAccount?.leaguePoints ?? 0,
            },
            seasonPeak,
            allTimePeak,
            totalWins,
            totalLosses,
            totalGames,
            winRate: totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
            lastUpdated,
        },
        peakSummaryByAccount,
        placementsByAccount,
        accounts,
    }
}
