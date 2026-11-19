import { redis } from '../redis.ts'
import { SHARED_REDIS_KEYS } from '@prosbase/types'
import type { LiveStream, StreamFilters } from '@prosbase/types'

const REDIS_KEY = SHARED_REDIS_KEYS.liveStreams

interface StreamPage {
    data: LiveStream[]
    total: number
}

async function readLiveStreams(): Promise<LiveStream[]> {
    // Live streams are an extra on the player page and the streams list, so a Redis failure
    // shows none rather than failing those pages, but it must not pass for "nobody is live".
    const raw = await redis.get(REDIS_KEY).catch((error: unknown) => {
        console.error('[Streams] Reading live streams failed, showing none:', error)
        return null
    })
    return raw ? JSON.parse(raw) : []
}

export async function getStreams(filters: StreamFilters): Promise<StreamPage> {
    let filtered = await readLiveStreams()
    if (filters.search) {
        const q = filters.search.toLowerCase()
        filtered = filtered.filter((s) => s.player.rosterName?.toLowerCase().includes(q) || s.username.toLowerCase().includes(q))
    }

    const total = filtered.length
    const data = filtered.slice(filters.offset, filters.offset + filters.limit)

    return { data, total }
}

export async function getStreamByPlayerId(playerId: number, playerSlug: string): Promise<LiveStream | null> {
    const all = await readLiveStreams()
    return all.find((s) => s.player.slug === playerSlug) ?? null
}
