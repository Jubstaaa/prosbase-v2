import { Hono } from 'hono'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getStreams } from './streams.service.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'
import type { LiveStream, PaginatedResponse } from '@prosbase/shared'

const STREAM_PARAMS = ['page', 'limit', 'search'] as const
const streamQuery = paginationQuery().extend({ search: optionalText })

export const streamsRoutes = new Hono().get(
    '/',
    cache({ ttl: 30, key: queryKey('streams', STREAM_PARAMS) }),
    queryParams(streamQuery),
    async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const { data, total } = await getStreams({ search, limit, offset: pageOffset({ page, limit }) })
        const body: PaginatedResponse<LiveStream> = paginatedResponse(data, total, page, limit)
        return c.json(body)
    },
)
