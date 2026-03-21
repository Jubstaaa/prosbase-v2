import { db } from '@prosbase/db'
import { streams, players, playerNationalities, countries } from '@prosbase/db'
import { eq, desc, like, inArray } from 'drizzle-orm'

export async function getStreams(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = []

    if (filters.search) {
        conditions.push(like(players.rosterName, `%${filters.search}%`))
    }

    const rows = await db
        .select({
            viewerCount: streams.viewerCount,
            isOnline: streams.isOnline,
            username: streams.username,
            playerId: players.id,
            rosterName: players.rosterName,
            slug: players.slug,
            photo: players.photo,
            roleType: players.roleType,
            countryCode: countries.code,
        })
        .from(streams)
        .innerJoin(players, eq(streams.playerId, players.id))
        .leftJoin(countries, eq(players.countryOfBirthId, countries.id))
        .where(conditions.length > 0 ? conditions[0] : undefined)
        .orderBy(desc(streams.viewerCount))
        .limit(filters.limit)
        .offset(filters.offset)

    const playerIds = rows.map((r) => r.playerId)
    const nationalities = playerIds.length > 0
        ? await db
            .select({
                playerId: playerNationalities.playerId,
                code: countries.code,
            })
            .from(playerNationalities)
            .innerJoin(countries, eq(playerNationalities.countryId, countries.id))
            .where(inArray(playerNationalities.playerId, playerIds))
        : []

    const natMap = new Map<number, string[]>()
    for (const n of nationalities) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push(n.code)
        natMap.set(n.playerId, arr)
    }

    return rows.map((row) => ({
        viewerCount: row.viewerCount,
        isOnline: row.isOnline,
        username: row.username,
        player: {
            rosterName: row.rosterName,
            slug: row.slug,
            photo: row.photo,
            roleType: row.roleType,
            countryOfBirth: row.countryCode ? { code: row.countryCode } : null,
            nationalities: (natMap.get(row.playerId) ?? []).map((code) => ({ code })),
        },
    }))
}
