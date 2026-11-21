import { describe, expect, test } from 'bun:test'
import { QueryObserver } from '@tanstack/react-query'

import { ApiError } from './api.ts'
import { ADMIN_SESSION_QUERY_KEY, createQueryClient } from './query-client.ts'

function watchAdminSession(client: ReturnType<typeof createQueryClient>) {
    let checks = 0
    // The key is the real session key on purpose: the client invalidates exactly that key.
    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    const observer = new QueryObserver(client, {
        queryKey: ADMIN_SESSION_QUERY_KEY,
        queryFn: () => Promise.resolve({ authenticated: ++checks === 1 }),
        retry: false,
    })
    const unsubscribe = observer.subscribe(() => {})
    return { observer, unsubscribe, checks: () => checks }
}

async function settle() {
    await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('createQueryClient', () => {
    test('re-checks the admin session when a query is rejected as unauthorized', async () => {
        const client = createQueryClient()
        const session = watchAdminSession(client)
        await settle()
        expect(session.observer.getCurrentResult().data).toEqual({ authenticated: true })

        await client
            .fetchQuery({
                queryKey: ['dashboard-manual-players'],
                queryFn: () => Promise.reject(new ApiError('Unauthorized', 401)),
                retry: false,
            })
            .catch(() => {})
        await settle()

        expect(session.checks()).toBe(2)
        expect(session.observer.getCurrentResult().data).toEqual({ authenticated: false })
        session.unsubscribe()
    })

    test('re-checks the admin session when a mutation is rejected as unauthorized', async () => {
        const client = createQueryClient()
        const session = watchAdminSession(client)
        await settle()

        await client
            .getMutationCache()
            .build(client, {
                mutationFn: () => Promise.reject(new ApiError('Unauthorized', 401)),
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
            .fetchQuery({
                queryKey: ['dashboard-manual-players'],
                queryFn: () => Promise.reject(new ApiError('Database unavailable', 500)),
                retry: false,
            })
            .catch(() => {})
        await settle()

        expect(session.checks()).toBe(1)
        session.unsubscribe()
    })
})
