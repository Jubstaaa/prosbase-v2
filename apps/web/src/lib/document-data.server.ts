import type { DehydratedState, QueryClient } from '@tanstack/react-query'

import { dehydrate } from '@tanstack/react-query'
import { setTimeout } from 'node:timers/promises'

import { createQueryClient } from './query-client.ts'

const DOCUMENT_DATA_TIMEOUT_MS = 1500

export async function documentData(
    prefetch: (client: QueryClient) => Promise<unknown>[],
    timeoutMs = DOCUMENT_DATA_TIMEOUT_MS
): Promise<DehydratedState> {
    const client = createQueryClient()
    client.setDefaultOptions({
        queries: { ...client.getDefaultOptions().queries, retry: false },
    })
    const timer = new AbortController()
    try {
        await Promise.race([
            Promise.all(prefetch(client)),
            setTimeout(timeoutMs, undefined, { signal: timer.signal }),
        ])
    } finally {
        timer.abort()
        await client.cancelQueries()
    }
    return dehydrate(client)
}
