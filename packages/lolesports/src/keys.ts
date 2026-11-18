// Redis contract between the esports worker (writer) and the API (reader).
export const ESPORTS_KEYS = {
    schedule: 'esports:schedule',
    liveGames: 'esports:live-games',
    catalog: 'esports:catalog',
    liveSnapshot: (gameId: string) => `esports:game:${gameId}:live`,
    finalSnapshot: (gameId: string) => `esports:game:${gameId}:final`,
    timeline: (gameId: string) => `esports:game:${gameId}:timeline`,
    match: (matchId: string) => `esports:match:${matchId}`,
    events: (gameId: string) => `esports:game:${gameId}:events`,
    eventCursor: (gameId: string) => `esports:game:${gameId}:event-cursor`,
    eventGames: 'esports:event-games',
}

export interface LiveGameRef {
    gameId: string
    matchId: string
    teamCodes: Record<string, string>
}

// The slice of an ioredis client both processes use, so this package stays free of a
// Redis dependency.
export interface JsonStore {
    get: (key: string) => Promise<string | null>
    set: (key: string, value: string, mode: 'EX', seconds: number) => Promise<unknown>
}

export async function readJson<T>(store: JsonStore, key: string): Promise<T | null> {
    const raw = await store.get(key)
    return raw ? (JSON.parse(raw) as T) : null
}

export async function writeJson(store: JsonStore, key: string, value: unknown, ttlSeconds: number) {
    await store.set(key, JSON.stringify(value), 'EX', ttlSeconds)
}
