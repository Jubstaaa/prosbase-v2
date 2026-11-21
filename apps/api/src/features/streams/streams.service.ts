import { redis } from '../../redis.ts'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import type { LiveStream } from '@prosbase/shared'
import { createLogger } from '../../logger.ts'

const log = createLogger('streams')

const REDIS_KEY = SHARED_REDIS_KEYS.liveStreams

interface StreamFilters {
    search?: string
    limit: number
    offset: number
}

interface StreamPage {
    data: LiveStream[]
    total: number
}

async function readLiveStreams(): Promise<LiveStream[]> {
    // Live streams are an extra on the player page and the streams list, so a Redis failure
    // shows none rather than failing those pages, but it must not pass for "nobody is live".
    const raw = await redis.get(REDIS_KEY).catch((error: unknown) => {
        log.error({ err: error }, 'Reading live streams failed, showing none')
        return null
    })
    return raw ? (JSON.parse(raw) as LiveStream[]) : []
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

export async function findStreamByPlayerSlug(playerSlug: string): Promise<LiveStream | null> {
    const all = await readLiveStreams()
    return all.find((s) => s.player.slug === playerSlug) ?? null
}
