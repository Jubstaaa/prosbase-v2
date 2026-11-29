import type { PaginatedResponse } from '@prosbase/shared/api'
import type { LiveStream } from '@prosbase/shared/player'

import { Hono } from 'hono'

import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getStreams } from './streams.service.ts'

const STREAM_PARAMS = ['page', 'limit', 'search'] as const
const streamQuery = paginationQuery().extend({ search: optionalText })

export const streamsRoutes = new Hono().get(
    '/',
    cache({ key: queryKey('streams', STREAM_PARAMS), ttl: 30 }),
    queryParams(streamQuery),
    async c => {
        const { limit, page, search } = c.req.valid('query')
        const { data, total } = await getStreams({
            limit,
            offset: pageOffset({ limit, page }),
            search,
        })
        const body: PaginatedResponse<LiveStream> = paginatedResponse({
            data,
            limit,
            page,
            total,
        })
        return c.json(body)
    }
)
