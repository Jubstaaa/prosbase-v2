import { z } from 'zod'

const DEFAULT_API_KEY = '0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z'
const PERSISTED_URL = 'https://esports-api.lolesports.com/persisted/gw'
const LIVESTATS_URL = 'https://feed.lolesports.com/livestats/v1'
const TIMEOUT_MS = 8000

export type FeedResult<T> =
    | { data: T; status: 'ok' }
    | { reason: string; status: 'error' }
    | { status: 'disabled' }
    | { status: 'empty' }

type Params = Record<string, string | undefined>

export function livestats<T>(
    path: string,
    payload: z.ZodType<T>,
    params: Params = {}
): Promise<FeedResult<T>> {
    return request(buildUrl(LIVESTATS_URL, path, params), {}, payload)
}

export function persisted<T>(
    path: string,
    payload: z.ZodType<T>,
    params: Params = {}
): Promise<FeedResult<T>> {
    const apiKey = process.env.LOLESPORTS_API_KEY || DEFAULT_API_KEY
    return request(
        buildUrl(PERSISTED_URL, path, { hl: 'en-US', ...params }),
        { 'x-api-key': apiKey },
        payload
    )
}

function buildUrl(base: string, path: string, params: Params) {
    const url = new URL(`${base}/${path}`)
    for (const [key, value] of Object.entries(params)) {
        if (value) url.searchParams.set(key, value)
    }
    return url.toString()
}

async function request<T>(
    url: string,
    headers: Record<string, string>,
    payload: z.ZodType<T>
): Promise<FeedResult<T>> {
    try {
        const res = await fetch(url, {
            headers: { Accept: 'application/json', ...headers },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (res.status === 204) return { status: 'empty' }

        const text = await res.text()
        if (res.status === 404)
            return text.includes('Stats are disabled')
                ? { status: 'disabled' }
                : { status: 'empty' }
        if (!res.ok)
            return {
                reason: `HTTP ${res.status}: ${text.slice(0, 300)}`,
                status: 'error',
            }
        if (!text.trim()) return { status: 'empty' }

        const data = payload.safeParse(JSON.parse(text))
        if (!data.success)
            return {
                reason: `Unexpected payload: ${z.prettifyError(data.error).slice(0, 300)}`,
                status: 'error',
            }
        return { data: data.data, status: 'ok' }
    } catch (err) {
        return {
            reason: err instanceof Error ? err.message : String(err),
            status: 'error',
        }
    }
}
