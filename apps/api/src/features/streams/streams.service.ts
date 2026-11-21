import { z } from 'zod'
import { redis } from '../../redis.ts'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import type { LiveStream } from '@prosbase/shared'
import { createLogger } from '../../logger.ts'

const log = createLogger('streams')

const REDIS_KEY = SHARED_REDIS_KEYS.liveStreams

const liveStreamsSchema = z.array(
    z.object({
        username: z.string(),
        viewerCount: z.number(),
        player: z.object({
            rosterName: z.string().nullable(),
            slug: z.string(),
            photo: z.string().nullable(),
            role: z.string().nullable(),
            nationalities: z.array(z.object({ code: z.string() })),
        }),
    }) satisfies z.ZodType<LiveStream>,
)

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
    if (!raw) return []
    // Written by the worker, which deploys separately: a corrupt value or a list in another
    // shape shows none.
    let json: unknown
    try {
        json = JSON.parse(raw)
    } catch (error) {
        log.error({ err: error }, 'Stored live streams are not JSON, showing none')
        return []
    }
    const parsed = liveStreamsSchema.safeParse(json)
    if (parsed.success) return parsed.data
    log.error({ issue: z.prettifyError(parsed.error) }, 'Stored live streams do not match their schema, showing none')
    return []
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
