import { db, playerNationalities, players, teams } from '@prosbase/db'
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm'
import type { CursorResponse, PlayerListFilters, PlayerListRow } from '@prosbase/types'
import { playerFilter } from '../../lib/search-filters.ts'
import { decodeCursor, encodeCursor } from '../../lib/pagination.ts'
import { visiblePlayerCondition } from './visibility.ts'

export async function getPlayers(filters: PlayerListFilters): Promise<CursorResponse<PlayerListRow<Date>>> {
    const limit = Number(filters.limit) || 20
    const cursor = decodeCursor(filters.cursor)

    const conditions = [visiblePlayerCondition()]

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${players.role})`, filters.role.toLowerCase()))
    }
    if (filters.search) {
        conditions.push(playerFilter(filters.search))
    }
    if (filters.women) {
        conditions.push(eq(players.womenLeague, true))
    }
    if (cursor) {
        const keyset = or(lt(players.peakLp, cursor.value), and(eq(players.peakLp, cursor.value), lt(players.id, cursor.id)))
        if (keyset) conditions.push(keyset)
    }

    const where = and(...conditions)

    const raw = await db
        .select({
            id: players.id,
            rosterName: players.rosterName,
            realName: players.realName,
            slug: players.slug,
            role: players.role,
            photo: players.photo,
            teamId: players.teamId,
            isRetired: players.isRetired,
            birthdate: players.birthdate,
            createdAt: players.createdAt,
            updatedAt: players.updatedAt,
            peakLp: players.peakLp,
        })
        .from(players)
        .where(where)
        .orderBy(desc(players.peakLp), desc(players.id))
        .limit(limit + 1)

    const hasMore = raw.length > limit
    const playerRows = hasMore ? raw.slice(0, limit) : raw

    const playerIds = playerRows.map((p) => p.id)

    const [teamData, natData] = await Promise.all([
        playerIds.length > 0
            ? db
                  .select()
                  .from(teams)
                  .where(inArray(teams.id, playerRows.map((p) => p.teamId).filter(Boolean) as number[]))
            : [],
        playerIds.length > 0 ? db.select().from(playerNationalities).where(inArray(playerNationalities.playerId, playerIds)) : [],
    ])

    const teamMap = new Map(teamData.map((t) => [t.id, t]))
    const natMap = new Map<number, { code: string }[]>()
    for (const n of natData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.countryCode })
        natMap.set(n.playerId, arr)
    }

    const mapped = playerRows.map((p) => ({
        ...p,
        team: p.teamId ? (teamMap.get(p.teamId) ?? null) : null,
        nationalities: natMap.get(p.id) ?? [],
    }))

    const last = playerRows[playerRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.peakLp, last.id) : null
    return { data: mapped, meta: { limit, hasNextPage: hasMore, nextCursor } }
}
