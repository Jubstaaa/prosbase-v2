import { QueryClient } from '@tanstack/react-query'
import { setTimeout } from 'node:timers/promises'

import { ddragonQueries, FALLBACK_DDRAGON_VERSION } from './ddragon.ts'

const VERSION_TTL_MS = 60 * 60 * 1000
const VERSION_TIMEOUT_MS = 1000

const versions = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false } },
})

export async function latestDdragonVersion(): Promise<string> {
    const latest = versions
        .query({ ...ddragonQueries.version(), staleTime: VERSION_TTL_MS })
        .catch(() => FALLBACK_DDRAGON_VERSION)
    const timer = new AbortController()
    try {
        return await Promise.race([
            latest,
            setTimeout(VERSION_TIMEOUT_MS, FALLBACK_DDRAGON_VERSION, {
                signal: timer.signal,
            }),
        ])
    } finally {
        timer.abort()
    }
}
