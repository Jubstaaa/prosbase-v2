import { db, players } from '@prosbase/db'
import { and, isNull } from 'drizzle-orm'
import { NotFoundError } from '../../lib/errors.ts'
import { playerSlugIs } from '../../lib/player-slug.ts'

export function visiblePlayerCondition() {
    return isNull(players.deathdate)
}

export async function findVisiblePlayerId(slug: string): Promise<number | null> {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
        columns: { id: true },
    })
    return player?.id ?? null
}

// Every player page answers the same way for a slug that is unknown or of a deceased player.
export function playerNotFound() {
    return new NotFoundError('Player not found')
}
