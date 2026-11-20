import { ESPORTS_KEYS, gameEventSchema, readStoredJson, writeJson, type JsonStore } from '@prosbase/lolesports'
import type { EsportsGameEvent } from '@prosbase/shared'
import { z } from 'zod'

const gameEvents = z.array(gameEventSchema)

// Appends a game's new events to its stored history. A stored copy that does not match the
// schema is left untouched and nothing is written: overwriting it, or keeping only the
// events that still parse, would destroy history for good, while a mismatch usually means
// the schema and a writer have drifted apart, which a deploy can fix. Returns whether the
// events were stored, so the caller can hold its cursor and diff the same frames again.
export async function appendGameEvents(store: JsonStore, gameId: string, events: EsportsGameEvent[], ttlSeconds: number) {
    const key = ESPORTS_KEYS.events(gameId)
    const stored = await readStoredJson(store, key, gameEvents)
    if (stored.status === 'invalid') return false
    const recorded = stored.status === 'ok' ? stored.data : []
    await writeJson(store, key, [...recorded, ...events], ttlSeconds)
    return true
}
