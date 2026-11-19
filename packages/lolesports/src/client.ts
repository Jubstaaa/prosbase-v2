import { z } from 'zod'

// The key is the public one lolesports.com ships in its own frontend, not a secret. It is
// overridable only so a rotation by Riot does not need a deploy.
const DEFAULT_API_KEY = '0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z'
const PERSISTED_URL = 'https://esports-api.lolesports.com/persisted/gw'
const LIVESTATS_URL = 'https://feed.lolesports.com/livestats/v1'
const TIMEOUT_MS = 8000

// `disabled` is its own outcome because some leagues switch live stats off per game: the
// feed answers 404 "Stats are disabled" while the match itself is perfectly valid.
export type FeedResult<T> = { status: 'ok'; data: T } | { status: 'empty' } | { status: 'disabled' } | { status: 'error'; reason: string }

type Params = Record<string, string | undefined>

function buildUrl(base: string, path: string, params: Params) {
    const url = new URL(`${base}/${path}`)
    for (const [key, value] of Object.entries(params)) {
        if (value) url.searchParams.set(key, value)
    }
    return url.toString()
}

async function request<T>(url: string, headers: Record<string, string>, payload: z.ZodType<T>): Promise<FeedResult<T>> {
    try {
        const res = await fetch(url, {
            headers: { Accept: 'application/json', ...headers },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (res.status === 204) return { status: 'empty' }

        const text = await res.text()
        if (res.status === 404) return text.includes('Stats are disabled') ? { status: 'disabled' } : { status: 'empty' }
        if (!res.ok) return { status: 'error', reason: `HTTP ${res.status}: ${text.slice(0, 300)}` }
        if (!text.trim()) return { status: 'empty' }

        const data = payload.safeParse(JSON.parse(text))
        if (!data.success) return { status: 'error', reason: `Unexpected payload: ${z.prettifyError(data.error).slice(0, 300)}` }
        return { status: 'ok', data: data.data }
    } catch (err) {
        return { status: 'error', reason: err instanceof Error ? err.message : String(err) }
    }
}

export function persisted<T>(path: string, payload: z.ZodType<T>, params: Params = {}) {
    const apiKey = process.env.LOLESPORTS_API_KEY || DEFAULT_API_KEY
    return request(buildUrl(PERSISTED_URL, path, { hl: 'en-US', ...params }), { 'x-api-key': apiKey }, payload)
}

export function livestats<T>(path: string, payload: z.ZodType<T>, params: Params = {}) {
    return request(buildUrl(LIVESTATS_URL, path, params), {}, payload)
}
