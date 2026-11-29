import { QueryObserver } from '@tanstack/react-query'
import { describe, expect, test } from 'bun:test'

import { ApiError } from './api-core.ts'
import { ADMIN_SESSION_QUERY_KEY, createQueryClient } from './query-client.ts'

async function settle() {
    await new Promise(resolve => setTimeout(resolve, 0))
}

function watchAdminSession(client: ReturnType<typeof createQueryClient>) {
    let checks = 0

    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    const observer = new QueryObserver(client, {
        queryFn: () => Promise.resolve({ authenticated: ++checks === 1 }),
        queryKey: ADMIN_SESSION_QUERY_KEY,
        retry: false,
    })
    const unsubscribe = observer.subscribe(() => {})
    return { checks: () => checks, observer, unsubscribe }
}

describe('createQueryClient', () => {
    test('retries a failed query once, but not an answer the server will repeat (4xx)', () => {
        const retry = createQueryClient().getDefaultOptions().queries?.retry
        if (typeof retry !== 'function')
            throw new TypeError('retry should be a function')

        expect(retry(0, new ApiError('Service unavailable', 503))).toBe(true)
        expect(retry(0, new TypeError('Failed to fetch'))).toBe(true)
        expect(retry(1, new ApiError('Service unavailable', 503))).toBe(false)
        expect(retry(0, new ApiError('Not found', 404))).toBe(false)
        expect(retry(0, new ApiError('Unauthorized', 401))).toBe(false)
    })

    test('re-checks the admin session when a query is rejected as unauthorized', async () => {
        const client = createQueryClient()
        const session = watchAdminSession(client)
        await settle()
        expect(session.observer.getCurrentResult().data).toEqual({
            authenticated: true,
        })

        await client
            .query({
                queryFn: () =>
                    Promise.reject(new ApiError('Unauthorized', 401)),
                queryKey: ['dashboard-manual-players'],
                retry: false,
            })
            .catch(() => {})
        await settle()

        expect(session.checks()).toBe(2)
        expect(session.observer.getCurrentResult().data).toEqual({
            authenticated: false,
        })
        session.unsubscribe()
    })

    test('re-checks the admin session when a mutation is rejected as unauthorized', async () => {
        const client = createQueryClient()
        const session = watchAdminSession(client)
        await settle()

        await client
            .getMutationCache()
            .build(client, {
                mutationFn: () =>
                    Promise.reject(new ApiError('Unauthorized', 401)),
            })
            .execute(undefined)
            .catch(() => {})
        await settle()

        expect(session.checks()).toBe(2)
        session.unsubscribe()
    })

    test('leaves the session alone on other failures', async () => {
        const client = createQueryClient()
        const session = watchAdminSession(client)
        await settle()

        await client
            .query({
                queryFn: () =>
                    Promise.reject(new ApiError('Database unavailable', 500)),
                queryKey: ['dashboard-manual-players'],
                retry: false,
            })
            .catch(() => {})
        await settle()

        expect(session.checks()).toBe(1)
        session.unsubscribe()
    })
})
