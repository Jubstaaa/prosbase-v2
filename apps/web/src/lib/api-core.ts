import type { AppType } from '@prosbase/api'
import type { ClientResponse, parseResponse } from 'hono/client'

import { hc } from 'hono/client'

export const API_URL = import.meta.env.SSR
    ? `${process.env.API_ORIGIN ?? 'http://api:3001'}/api`
    : import.meta.env.VITE_API_URL || 'http://localhost:3001/api'

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        options?: ErrorOptions
    ) {
        super(message, options)
        this.name = 'ApiError'
    }
}

export function getErrorMessage(error: unknown, fallback: string) {
    return error instanceof ApiError ? error.message : fallback
}

export function isNotFound(error: unknown): boolean {
    return error instanceof ApiError && error.status === 404
}

export function queryParams<T extends object>(params?: T) {
    return compactQuery(params) as { [K in keyof T]?: string }
}

export function segment(value: number | string): string {
    const text = String(value)
    if (text === '' || text === '.' || text === '..')
        throw new ApiError('Not found', 404)
    return encodeURIComponent(text)
}

export function toQueryString(params?: object) {
    return new URLSearchParams(compactQuery(params)).toString()
}

function compactQuery(params: object = {}) {
    const query: Record<string, string> = {}

    for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null || value === '') continue

        if (Array.isArray(value)) {
            if (value.length === 0) continue
            query[key] = value.join(',')
            continue
        }

        query[key] = String(value)
    }

    return query
}

async function parseBody<T>(
    res: Pick<Response, 'json' | 'ok' | 'status'>
): Promise<T> {
    let body: unknown
    try {
        body = await res.json()
    } catch (error) {
        if (!res.ok)
            throw new ApiError(
                `Request failed with status ${res.status}`,
                res.status,
                { cause: error }
            )
        throw new ApiError(
            'The server sent a response that could not be read',
            res.status,
            { cause: error }
        )
    }

    if (!res.ok)
        throw new ApiError(
            (body as null | { error?: string })?.error ||
                `Request failed with status ${res.status}`,
            res.status
        )

    return body as T
}

export const client = hc<AppType>(API_URL)

export const adminClient = hc<AppType>(API_URL, {
    init: { credentials: 'include' },
}).admin

type SuccessBody<R extends ClientResponse<unknown>> = Awaited<
    ReturnType<typeof parseResponse<R>>
>
export async function call<R extends ClientResponse<unknown>>(
    response: Promise<R>
): Promise<SuccessBody<R>> {
    return parseBody<SuccessBody<R>>(await response)
}

export const fresh = { init: { cache: 'no-store' } } as const

export interface ListParams {
    limit?: number | undefined
    page?: number | undefined
    search?: string | undefined
}
