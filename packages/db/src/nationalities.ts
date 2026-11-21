import { inArray } from 'drizzle-orm'
import type { Database } from './connection.ts'
import { playerNationalities } from './schema/players.ts'

export interface Nationality {
    code: string
}

// A player without nationalities has no entry, so callers default with `?? []`.
export async function loadNationalities(db: Database, playerIds: readonly number[]): Promise<Map<number, Nationality[]>> {
    const ids = [...new Set(playerIds)]
    if (ids.length === 0) return new Map()

    const rows = await db
        .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
        .from(playerNationalities)
        .where(inArray(playerNationalities.playerId, ids))

    return new Map(
        Array.from(
            Map.groupBy(rows, (row) => row.playerId),
            ([playerId, list]) => [playerId, list.map(({ code }) => ({ code }))],
        ),
    )
}
