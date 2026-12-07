import { noop } from '@tanstack/react-query'
import { describe, expect, test } from 'bun:test'

import { documentData } from './document-data.server.ts'

const never = () => new Promise<never>(() => {})

describe('documentData', () => {
    test('hands the fetched queries to the page', async () => {
        const state = await documentData(client => [
            client
                .query({
                    queryFn: () => Promise.resolve({ name: 'Faker' }),
                    queryKey: ['player'],
                })
                .catch(noop),
        ])

        expect(state.queries.map(query => query.state.data)).toEqual([
            { name: 'Faker' },
        ])
    })

    test('leaves a failed query to the browser instead of failing the page', async () => {
        const state = await documentData(client => [
            client
                .query({
                    queryFn: () => Promise.reject(new Error('down')),
                    queryKey: ['player'],
                })
                .catch(noop),
            client
                .query({
                    queryFn: () => Promise.resolve(1),
                    queryKey: ['overview'],
                })
                .catch(noop),
        ])

        expect(state.queries.map(query => query.queryKey)).toEqual([
            ['overview'],
        ])
    })

    test('renders without a query that is still running at the deadline', async () => {
        const started = performance.now()

        const state = await documentData(
            client => [
                client
                    .query({ queryFn: never, queryKey: ['slow'] })
                    .catch(noop),
                client
                    .query({
                        queryFn: () => Promise.resolve(1),
                        queryKey: ['fast'],
                    })
                    .catch(noop),
            ],
            20
        )

        expect(performance.now() - started).toBeLessThan(1000)
        expect(state.queries.map(query => query.queryKey)).toEqual([['fast']])
    })
})
