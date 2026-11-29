import { db, loadNationalities, players, summoners } from '@prosbase/db'
import { and, desc, eq, isNotNull, isNull, type SQL } from 'drizzle-orm'
import { LRUCache } from 'lru-cache'

import {
    byRankThenLeaguePoints,
    summonerRankScore,
} from '../../domain/rank-score.ts'

const PLACEMENT_TTL_MS = 60_000

type PlacementRow = Awaited<ReturnType<typeof loadPlacementRows>>[number]

const placementCache = new LRUCache<string, PlacementRow[]>({
    fetchMethod: region => loadPlacementRows(region),
    max: 128,
    ttl: PLACEMENT_TTL_MS,
})

export function findPlacement(
    rows: {
        countryCodes: string[]
        placement: number
        playerId: number
        role: null | string
    }[],
    playerId: number,
    filters: { countryCode?: null | string; role?: null | string } = {}
) {
    const filteredRows = rows.filter(row => {
        if (filters.role && row.role !== filters.role.toLowerCase())
            return false
        if (
            filters.countryCode &&
            !row.countryCodes.includes(filters.countryCode)
        )
            return false
        return true
    })

    const placement = filteredRows.findIndex(row => row.playerId === playerId)
    return placement === -1 ? null : placement + 1
}

export async function getPlacementRows(
    region?: null | string
): Promise<PlacementRow[]> {
    const rows = await placementCache.fetch(region ?? '')

    if (rows === undefined)
        throw new Error(`Placement load for "${region}" was aborted`)
    return rows
}

async function loadPlacementRows(region?: null | string) {
    const conditions: SQL[] = [
        isNotNull(summoners.playerId),
        isNull(players.deathdate),
    ]

    if (region) {
        conditions.push(eq(summoners.region, region))
    }

    const rows = await db
        .selectDistinctOn([summoners.playerId], {
            leaguePoints: summoners.leaguePoints,
            playerId: players.id,
            rankScore: summonerRankScore,
            region: summoners.region,
            role: players.role,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(and(...conditions))
        .orderBy(
            summoners.playerId,
            desc(summonerRankScore),
            desc(summoners.leaguePoints)
        )

    rows.sort(byRankThenLeaguePoints)

    const playerIds = rows.map(row => row.playerId)
    const nationalityMap = await loadNationalities(db, playerIds)

    return rows.map((row, index) => ({
        countryCodes: (nationalityMap.get(row.playerId) ?? []).map(
            ({ code }) => code
        ),
        placement: index + 1,
        playerId: row.playerId,
        region: row.region,
        role: row.role?.toLowerCase() ?? null,
    }))
}
