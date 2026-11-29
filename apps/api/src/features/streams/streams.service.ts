import type { LiveStream } from '@prosbase/shared/player'

import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import { z } from 'zod'

import { createLogger } from '../../logger.ts'
import { redis } from '../../redis.ts'

const log = createLogger('streams')

const REDIS_KEY = SHARED_REDIS_KEYS.liveStreams

const liveStreamsSchema = z.array(
    z.object({
        player: z.object({
            nationalities: z.array(z.object({ code: z.string() })),
            photo: z.string().nullable(),
            role: z.string().nullable(),
            rosterName: z.string().nullable(),
            slug: z.string(),
        }),
        username: z.string(),
        viewerCount: z.number(),
    }) satisfies z.ZodType<LiveStream>
)

interface StreamFilters {
    limit: number
    offset: number
    search?: string | undefined
}

interface StreamPage {
    data: LiveStream[]
    total: number
}

export async function findStreamByPlayerSlug(
    playerSlug: string
): Promise<LiveStream | null> {
    const all = await readLiveStreams()
    return all.find(s => s.player.slug === playerSlug) ?? null
}

export async function getStreams(filters: StreamFilters): Promise<StreamPage> {
    let filtered = await readLiveStreams()
    if (filters.search) {
        const q = filters.search.toLowerCase()
        filtered = filtered.filter(
            s =>
                (s.player.rosterName?.toLowerCase().includes(q) ?? false) ||
                s.username.toLowerCase().includes(q)
        )
    }

    const total = filtered.length
    const data = filtered.slice(filters.offset, filters.offset + filters.limit)

    return { data, total }
}

async function readLiveStreams(): Promise<LiveStream[]> {
    const raw = await redis.get(REDIS_KEY).catch((error: unknown) => {
        log.error({ err: error }, 'Reading live streams failed, showing none')
        return null
    })
    if (!raw) return []

    let json: unknown
    try {
        json = JSON.parse(raw)
    } catch (error) {
        log.error(
            { err: error },
            'Stored live streams are not JSON, showing none'
        )
        return []
    }
    const parsed = liveStreamsSchema.safeParse(json)
    if (parsed.success) return parsed.data
    log.error(
        { issue: z.prettifyError(parsed.error) },
        'Stored live streams do not match their schema, showing none'
    )
    return []
}
