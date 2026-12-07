import { afterEach, describe, expect, test } from 'bun:test'

import type * as VersionModule from './ddragon-version.server.ts'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
})

function answer(handler: () => Promise<Response>) {
    const calls: string[] = []
    globalThis.fetch = ((url: string) => {
        calls.push(url)
        return handler()
    }) as unknown as typeof fetch
    return calls
}

async function freshModule() {
    const url = `./ddragon-version.server.ts?case=${crypto.randomUUID()}`
    const module: typeof VersionModule = await import(url)
    return module
}

describe('latestDdragonVersion', () => {
    test('answers the latest version and asks Data Dragon once for a while', async () => {
        const calls = answer(() =>
            Promise.resolve(Response.json(['16.1.1', '15.24.1']))
        )
        const { latestDdragonVersion } = await freshModule()

        expect(await latestDdragonVersion()).toBe('16.1.1')
        expect(await latestDdragonVersion()).toBe('16.1.1')
        expect(calls).toHaveLength(1)
    })

    test('falls back to the pinned version when Data Dragon fails', async () => {
        answer(() => Promise.reject(new TypeError('network down')))
        const { latestDdragonVersion } = await freshModule()

        expect(await latestDdragonVersion()).toBe('15.1.1')
    })

    test('falls back to the pinned version when Data Dragon is slow', async () => {
        answer(() => new Promise<Response>(() => undefined))
        const { latestDdragonVersion } = await freshModule()

        expect(await latestDdragonVersion()).toBe('15.1.1')
    })
})
