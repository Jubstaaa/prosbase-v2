import type { CursorResponse } from '@prosbase/shared/api'
import type { PlayerListRow } from '@prosbase/shared/player'

import { db, loadNationalities, players, teams } from '@prosbase/db'
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm'

import {
    cursorResponse,
    decodeCursor,
    encodeCursor,
} from '../../lib/pagination.ts'
import { playerFilter } from '../../lib/sql/search-filters.ts'
import { visiblePlayerCondition } from './visibility.ts'

interface PlayerListInput {
    cursor?: string | undefined
    limit: number
    role?: string | undefined
    search?: string | undefined
    women: boolean
}

export async function getPlayers(
    filters: PlayerListInput
): Promise<CursorResponse<PlayerListRow<Date>>> {
    const { limit } = filters
    const cursor = decodeCursor(filters.cursor)

    const conditions = [visiblePlayerCondition()]

    if (filters.role) {
        conditions.push(
            eq(sql`LOWER(${players.role})`, filters.role.toLowerCase())
        )
    }
    if (filters.search) {
        conditions.push(playerFilter(filters.search))
    }
    if (filters.women) {
        conditions.push(eq(players.womenLeague, true))
    }
    if (cursor) {
        const keyset = or(
            lt(players.peakLp, cursor.value),
            and(eq(players.peakLp, cursor.value), lt(players.id, cursor.id))
        )
        if (keyset) conditions.push(keyset)
    }

    const where = and(...conditions)

    const raw = await db
        .select({
            birthdate: players.birthdate,
            createdAt: players.createdAt,
            id: players.id,
            isRetired: players.isRetired,
            peakLp: players.peakLp,
            photo: players.photo,
            realName: players.realName,
            role: players.role,
            rosterName: players.rosterName,
            slug: players.slug,
            teamId: players.teamId,
            updatedAt: players.updatedAt,
        })
        .from(players)
        .where(where)
        .orderBy(desc(players.peakLp), desc(players.id))
        .limit(limit + 1)

    const page = cursorResponse(raw, limit, row =>
        encodeCursor(row.peakLp, row.id)
    )
    const playerRows = page.data

    const playerIds = playerRows.map(p => p.id)

    const [teamData, natMap] = await Promise.all([
        playerIds.length > 0
            ? db
                  .select()
                  .from(teams)
                  .where(
                      inArray(
                          teams.id,
                          playerRows
                              .map(p => p.teamId)
                              .filter(Boolean) as number[]
                      )
                  )
            : [],
        loadNationalities(db, playerIds),
    ])

    const teamMap = new Map(teamData.map(t => [t.id, t]))

    const mapped = playerRows.map(p => ({
        ...p,
        nationalities: natMap.get(p.id) ?? [],
        team: p.teamId ? (teamMap.get(p.teamId) ?? null) : null,
    }))

    return { ...page, data: mapped }
}
