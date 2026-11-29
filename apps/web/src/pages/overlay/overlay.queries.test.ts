import type { OverlayState } from '@prosbase/shared/esports'

import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, describe, expect, test } from 'bun:test'

import {
    GAME_POLL_MS,
    getSpectateTarget,
    overlayGameQuery,
    overlayKeyQuery,
    overlayStateQuery,
    RETRY_MS,
    retryUntilLoaded,
    STATE_POLL_MS,
} from './overlay.queries.ts'

const realFetch = globalThis.fetch

const FAKER = { gameName: 'Hide on bush', region: 'kr', tagLine: 'KR1' }
const CAPS = { gameName: 'Caps', region: 'euw1', tagLine: 'EUW' }

function respondWith(handler: (url: URL) => Response) {
    const calls: URL[] = []

    globalThis.fetch = ((input: string) => {
        const url = new URL(input)
        calls.push(url)
        return Promise.resolve(handler(url))
    }) as unknown as typeof fetch
    return calls
}

function spectating(target: typeof FAKER): OverlayState {
    return { mode: 'spectating', ...target }
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('getSpectateTarget', () => {
    test('is null outside spectating mode', () => {
        expect(getSpectateTarget({ mode: 'idle' })).toBeNull()
        expect(
            getSpectateTarget({
                mode: 'poll',
                poll: { options: [], status: 'active', totalVotes: 0 },
            })
        ).toBeNull()
    })

    test('returns the player being spectated', () => {
        expect(getSpectateTarget(spectating(FAKER))).toEqual(FAKER)
    })
})

describe('overlayGameQuery', () => {
    test('keeps the last game on screen after Riot reports it over, through the spectator delay', async () => {
        let body: unknown = { gameId: 1 }
        respondWith(() => Response.json(body))
        const observer = new QueryObserver(
            new QueryClient(),
            overlayGameQuery(FAKER)
        )
        const unsubscribe = observer.subscribe(() => {})

        expect((await observer.refetch()).data as unknown).toEqual({
            gameId: 1,
        })

        body = null
        expect((await observer.refetch()).data as unknown).toEqual({
            gameId: 1,
        })

        body = { gameId: 2 }
        expect((await observer.refetch()).data as unknown).toEqual({
            gameId: 2,
        })

        unsubscribe()
    })

    test('shows nothing when the player has not been in a game since the target was set', async () => {
        respondWith(() => Response.json(null))
        const observer = new QueryObserver(
            new QueryClient(),
            overlayGameQuery(FAKER)
        )

        expect((await observer.refetch()).data).toBeNull()
    })

    test('treats an unknown summoner as not in a game', async () => {
        respondWith(() =>
            Response.json({ error: 'Summoner not found' }, { status: 404 })
        )
        const observer = new QueryObserver(
            new QueryClient(),
            overlayGameQuery(FAKER)
        )

        const result = await observer.refetch()

        expect(result.isError).toBe(false)
        expect(result.data).toBeNull()
    })

    test('keeps the current game through a transient failure', async () => {
        let response = () => Response.json({ gameId: 1 })
        respondWith(() => response())
        const observer = new QueryObserver(
            new QueryClient(),
            overlayGameQuery(FAKER)
        )
        const unsubscribe = observer.subscribe(() => {})
        await observer.refetch()

        response = () => Response.json({ error: 'boom' }, { status: 500 })
        const result = await observer.refetch()

        expect(result.isError).toBe(true)
        expect(result.data as unknown).toEqual({ gameId: 1 })

        unsubscribe()
    })

    test("never shows the previous player's game after switching players", async () => {
        respondWith(url =>
            Response.json(
                url.searchParams.get('gameName') === 'Caps'
                    ? null
                    : { gameId: 1 }
            )
        )
        const client = new QueryClient()
        const observer = new QueryObserver(client, overlayGameQuery(FAKER))
        const unsubscribe = observer.subscribe(() => {})
        await observer.refetch()

        observer.setOptions(overlayGameQuery(CAPS))

        expect(observer.getCurrentResult().data).toBeUndefined()
        expect((await observer.refetch()).data).toBeNull()

        unsubscribe()
    })

    test('does not replay a cached game when spectating resumes', async () => {
        respondWith(() => Response.json({ gameId: 1 }))
        const client = new QueryClient()
        const observer = new QueryObserver(
            client,
            overlayGameQuery(getSpectateTarget(spectating(FAKER)))
        )
        const unsubscribe = observer.subscribe(() => {})
        await observer.refetch()

        observer.setOptions(
            overlayGameQuery(getSpectateTarget({ mode: 'idle' }))
        )
        expect(observer.getCurrentResult().data).toBeUndefined()
        await new Promise(resolve => setTimeout(resolve, 0))

        respondWith(
            () => new Promise<Response>(() => {}) as unknown as Response
        )
        observer.setOptions(
            overlayGameQuery(getSpectateTarget(spectating(FAKER)))
        )

        expect(observer.getCurrentResult().data).toBeUndefined()

        unsubscribe()
    })

    test('does not ask the API while nobody is being spectated', () => {
        const calls = respondWith(() => Response.json(null))
        const observer = new QueryObserver(
            new QueryClient(),
            overlayGameQuery(null)
        )
        const unsubscribe = observer.subscribe(() => {})

        expect(calls).toHaveLength(0)
        expect(observer.getCurrentResult().fetchStatus).toBe('idle')

        unsubscribe()
    })

    test('polls in the background, because OBS decides when the page counts as visible', () => {
        const options = overlayGameQuery(FAKER)

        expect(options.refetchInterval).toBe(GAME_POLL_MS)
        expect(options.refetchIntervalInBackground).toBe(true)
    })
})

describe('overlayKeyQuery', () => {
    test('recovers after a failed check instead of staying unauthorized', async () => {
        let response = () => Response.json({ error: 'boom' }, { status: 502 })
        const calls = respondWith(() => response())
        const options = overlayKeyQuery('secret')
        const observer = new QueryObserver(new QueryClient(), options)

        const failed = await observer.refetch()
        expect(failed.data).toBeUndefined()
        expect(retryUntilLoaded(observer.getCurrentQuery())).toBe(RETRY_MS)
        expect(options.refetchInterval).toBe(retryUntilLoaded)
        expect(options.refetchIntervalInBackground).toBe(true)

        response = () => Response.json({ valid: true })
        const recovered = await observer.refetch()

        expect(recovered.data).toEqual({ valid: true })
        expect(retryUntilLoaded(observer.getCurrentQuery())).toBe(false)
        expect(calls[0]?.searchParams.get('key')).toBe('secret')
    })

    test('stops checking once the API has answered, even with a rejected key', async () => {
        respondWith(() => Response.json({ valid: false }))
        const observer = new QueryObserver(
            new QueryClient(),
            overlayKeyQuery('wrong')
        )

        await observer.refetch()

        expect(retryUntilLoaded(observer.getCurrentQuery())).toBe(false)
    })

    test('does not call the API without a key', () => {
        expect(overlayKeyQuery('').enabled).toBe(false)
    })
})

describe('overlayStateQuery', () => {
    test('waits until the key is verified', () => {
        expect(overlayStateQuery('secret', false).enabled).toBe(false)
        expect(overlayStateQuery('secret', true).enabled).toBe(true)
    })

    test('backs off while the API is failing and returns to the normal pace afterwards', async () => {
        let response = () => Response.json({ error: 'boom' }, { status: 500 })
        respondWith(() => response())
        const options = overlayStateQuery('secret', true)
        const observer = new QueryObserver(new QueryClient(), options)
        const interval = options.refetchInterval as (
            query: ReturnType<typeof observer.getCurrentQuery>
        ) => number

        await observer.refetch()
        expect(interval(observer.getCurrentQuery())).toBe(RETRY_MS)

        response = () => Response.json({ mode: 'idle' })
        await observer.refetch()
        expect(interval(observer.getCurrentQuery())).toBe(STATE_POLL_MS)
        expect(options.refetchIntervalInBackground).toBe(true)
    })
})
