import type { EsportsGameEvent } from '@prosbase/shared/esports'

import {
    ESPORTS_KEYS,
    gameEventSchema,
    type JsonStore,
    readStoredJson,
    writeJson,
} from '@prosbase/lolesports'
import { z } from 'zod'

const gameEvents = z.array(gameEventSchema)

export async function appendGameEvents(
    store: JsonStore,
    gameId: string,
    events: EsportsGameEvent[],
    ttlSeconds: number
) {
    const key = ESPORTS_KEYS.events(gameId)
    const stored = await readStoredJson(store, key, gameEvents)
    if (stored.status === 'invalid') return false
    const recorded = stored.status === 'ok' ? stored.data : []
    await writeJson(store, key, [...recorded, ...events], ttlSeconds)
    return true
}
