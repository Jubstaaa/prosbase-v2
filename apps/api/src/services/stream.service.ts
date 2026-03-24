import { redis } from '../redis.ts'

const REDIS_KEY = 'streams:live'

interface StreamEntry {
    username: string
    viewerCount: number
    player: {
        rosterName: string
        slug: string
        photo: string | null
        role: string | null
        nationalities: Array<{ code: string }>
    }
}

export async function getStreams(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const raw = await redis.get(REDIS_KEY)
    const all: StreamEntry[] = raw ? JSON.parse(raw) : []

    let filtered = all
    if (filters.search) {
        const q = filters.search.toLowerCase()
        filtered = filtered.filter((s) =>
            s.player.rosterName.toLowerCase().includes(q) ||
            s.username.toLowerCase().includes(q)
        )
    }

    const total = filtered.length
    const data = filtered.slice(filters.offset, filters.offset + filters.limit)

    return { data, total }
}

export async function getStreamByPlayerId(playerId: number, playerSlug: string) {
    const raw = await redis.get(REDIS_KEY)
    if (!raw) return null

    const all: StreamEntry[] = JSON.parse(raw)
    return all.find((s) => s.player.slug === playerSlug) ?? null
}
