import { db } from '@prosbase/db'
import { streams, players, playerNationalities } from '@prosbase/db'
import { eq, desc, ilike, inArray, count as countFn } from 'drizzle-orm'

export async function getStreams(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = []

    if (filters.search) {
        conditions.push(ilike(players.rosterName, `%${filters.search}%`))
    }

    const where = conditions.length > 0 ? conditions[0] : undefined

    const [rows, [{ total }]] = await Promise.all([
        db
            .select({
                viewerCount: streams.viewerCount,
                isOnline: streams.isOnline,
                username: streams.username,
                playerId: players.id,
                rosterName: players.rosterName,
                slug: players.slug,
                photo: players.photo,
                role: players.role,
            })
            .from(streams)
            .innerJoin(players, eq(streams.playerId, players.id))
            .where(where)
            .orderBy(desc(streams.viewerCount))
            .limit(filters.limit)
            .offset(filters.offset),
        db
            .select({ total: countFn() })
            .from(streams)
            .innerJoin(players, eq(streams.playerId, players.id))
            .where(where),
    ])

    const playerIds = rows.map((r) => r.playerId)
    const nationalities = playerIds.length > 0
        ? await db
            .select({
                playerId: playerNationalities.playerId,
                code: playerNationalities.countryCode,
            })
            .from(playerNationalities)
            .where(inArray(playerNationalities.playerId, playerIds))
        : []

    const natMap = new Map<number, string[]>()
    for (const n of nationalities) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push(n.code)
        natMap.set(n.playerId, arr)
    }

    const data = rows.map((row) => ({
        viewerCount: row.viewerCount,
        isOnline: row.isOnline,
        username: row.username,
        player: {
            rosterName: row.rosterName,
            slug: row.slug,
            photo: row.photo,
            role: row.role,
            nationalities: (natMap.get(row.playerId) ?? []).map((code) => ({ code })),
        },
    }))

    return { data, total: Number(total) }
}
