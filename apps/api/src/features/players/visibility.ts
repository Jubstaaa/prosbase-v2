import { db, players } from '@prosbase/db'
import { and, isNull } from 'drizzle-orm'

import { playerSlugIs } from '../../domain/player-slug.ts'
import { NotFoundError } from '../../lib/errors.ts'

export async function findVisiblePlayerId(
    slug: string
): Promise<null | number> {
    const player = await db.query.players.findFirst({
        columns: { id: true },
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
    })
    return player?.id ?? null
}

export function playerNotFound() {
    return new NotFoundError('Player not found')
}

export function visiblePlayerCondition() {
    return isNull(players.deathdate)
}
