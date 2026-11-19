import { afterEach, describe, expect, mock, test } from 'bun:test'

import { adminApi, ApiError, getErrorMessage, request, toQueryString } from './api.ts'

const realFetch = globalThis.fetch

function mockFetch(response: Response) {
    const fetchMock = mock(async (_input: RequestInfo | URL, _init?: RequestInit) => response)
    globalThis.fetch = fetchMock as unknown as typeof fetch
    return fetchMock
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('toQueryString', () => {
    test('returns an empty string without params', () => {
        expect(toQueryString()).toBe('')
        expect(toQueryString({})).toBe('')
    })

    test('skips empty values and keeps falsy ones that carry meaning', () => {
        expect(toQueryString({ a: undefined, b: null, c: '', d: 0, e: false })).toBe('d=0&e=false')
    })

    test('joins arrays and drops empty ones', () => {
        expect(toQueryString({ roles: ['top', 'mid'], regions: [] })).toBe('roles=top%2Cmid')
    })

    test('encodes values', () => {
        expect(toQueryString({ search: 'Hide on bush#KR1' })).toBe('search=Hide+on+bush%23KR1')
    })
})

describe('request', () => {
    test('returns the parsed body on success', async () => {
        const fetchMock = mockFetch(Response.json({ id: 1 }))

        expect(await request<{ id: number }>('/players/faker')).toEqual({ id: 1 })
        expect(String(fetchMock.mock.calls[0]?.[0])).toEndWith('/players/faker')
    })

    test('throws the API error message and status on a non-2xx response', async () => {
        mockFetch(Response.json({ error: 'Player not found' }, { status: 404 }))

        const error = await request('/players/nobody').catch((caught) => caught)

        expect(error).toBeInstanceOf(ApiError)
        expect(error.message).toBe('Player not found')
        expect(error.status).toBe(404)
    })

    test('tolerates a non-JSON error body', async () => {
        mockFetch(new Response('<html>Bad Gateway</html>', { status: 502 }))

        const error = await request('/players').catch((caught) => caught)

        expect(error).toBeInstanceOf(ApiError)
        expect(error.message).toBe('Request failed with status 502')
        expect(error.status).toBe(502)
    })
})

describe('adminApi', () => {
    test('login sends the authenticator code when one is given', async () => {
        const fetchMock = mockFetch(Response.json({ success: true }))

        await adminApi.login('secret', '123456')

        expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ password: 'secret', code: '123456' })
    })

    test('login leaves the code out when the form asked for none', async () => {
        const fetchMock = mockFetch(Response.json({ success: true }))

        await adminApi.login('secret')

        expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ password: 'secret' })
    })

    test('me maps 401 to an unauthenticated session', async () => {
        mockFetch(Response.json({ error: 'Unauthorized' }, { status: 401 }))

        expect(await adminApi.me()).toEqual({ authenticated: false })
    })

    test('me still throws on other failures', async () => {
        mockFetch(Response.json({ error: 'Boom' }, { status: 500 }))

        await expect(adminApi.me()).rejects.toBeInstanceOf(ApiError)
    })

    test('sends JSON bodies with credentials', async () => {
        const fetchMock = mockFetch(Response.json({ success: true }))

        await adminApi.assignPlayer('abc', 7)

        const init = fetchMock.mock.calls[0]?.[1]
        expect(init?.method).toBe('PATCH')
        expect(init?.credentials).toBe('include')
        expect(init?.body).toBe(JSON.stringify({ playerId: 7 }))
    })
})

describe('getErrorMessage', () => {
    test('prefers the API message and falls back otherwise', () => {
        expect(getErrorMessage(new ApiError('Slug taken', 409), 'Failed')).toBe('Slug taken')
        expect(getErrorMessage(new TypeError('Failed to fetch'), 'Connection error')).toBe('Connection error')
    })
})
