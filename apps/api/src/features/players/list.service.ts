import { db, loadNationalities, players, teams } from '@prosbase/db'
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm'
import type { CursorResponse, PlayerListRow } from '@prosbase/shared'
import { playerFilter } from '../../lib/search-filters.ts'
import { cursorResponse, decodeCursor, encodeCursor } from '../../lib/pagination.ts'
import { visiblePlayerCondition } from './visibility.ts'

interface PlayerListInput {
    search?: string
    role?: string
    women: boolean
    cursor?: string
    limit: number
}

export async function getPlayers(filters: PlayerListInput): Promise<CursorResponse<PlayerListRow<Date>>> {
    const { limit } = filters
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

    const page = cursorResponse(raw, limit, (row) => encodeCursor(row.peakLp, row.id))
    const playerRows = page.data

    const playerIds = playerRows.map((p) => p.id)

    const [teamData, natMap] = await Promise.all([
        playerIds.length > 0
            ? db
                  .select()
                  .from(teams)
                  .where(inArray(teams.id, playerRows.map((p) => p.teamId).filter(Boolean) as number[]))
            : [],
        loadNationalities(db, playerIds),
    ])

    const teamMap = new Map(teamData.map((t) => [t.id, t]))

    const mapped = playerRows.map((p) => ({
        ...p,
        team: p.teamId ? (teamMap.get(p.teamId) ?? null) : null,
        nationalities: natMap.get(p.id) ?? [],
    }))

    return { ...page, data: mapped }
}
