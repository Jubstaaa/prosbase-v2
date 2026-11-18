import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { cargoExport, cargoExportAll } from './cargo.ts'

const realFetch = globalThis.fetch
const realSetTimeout = globalThis.setTimeout

function stubFetch(respond: (url: URL) => Response) {
    globalThis.fetch = (async (input: string) => respond(new URL(input))) as unknown as typeof fetch
}

const query = { tables: 'Players', fields: '_pageID' }
const page = (rows: number) => new Response(JSON.stringify(Array.from({ length: rows }, (_, id) => ({ id }))))

describe('cargoExport', () => {
    beforeEach(() => {
        globalThis.setTimeout = ((callback: () => void) => {
            queueMicrotask(callback)
            return 0
        }) as unknown as typeof setTimeout
    })

    afterEach(() => {
        globalThis.fetch = realFetch
        globalThis.setTimeout = realSetTimeout
    })

    test('returns the rows Cargo answered with', async () => {
        stubFetch(() => page(3))
        expect(await cargoExport(query, 5000, 0)).toHaveLength(3)
    })

    test('an empty body is an empty result, not a failure', async () => {
        stubFetch(() => new Response(''))
        expect(await cargoExport(query, 5000, 0)).toEqual([])
    })

    // Regression: exhaustion used to return [], which read as "Cargo has no rows" and
    // let one outage wipe every player photo and flag every single-event player.
    test('throws once every attempt has failed', async () => {
        let calls = 0
        stubFetch(() => {
            calls++
            return new Response('Backend fetch failed', { status: 503 })
        })
        await expect(cargoExport(query, 5000, 0)).rejects.toThrow('Players failed after 5 attempts')
        expect(calls).toBe(5)
    })

    test('throws when the body never parses', async () => {
        stubFetch(() => new Response('<html>'))
        await expect(cargoExport(query, 5000, 0)).rejects.toThrow('failed after 5 attempts')
    })

    test('retries a failed attempt and returns the later answer', async () => {
        let calls = 0
        stubFetch(() => (++calls < 3 ? new Response('', { status: 500 }) : page(2)))
        expect(await cargoExport(query, 5000, 0)).toHaveLength(2)
    })

    // Regression: a failed page came back as [], shorter than the page size, so the
    // loop took it for the last page and returned a truncated table.
    test('cargoExportAll fails instead of treating a failed page as the end', async () => {
        stubFetch((url) => (url.searchParams.get('offset') === '0' ? page(5000) : new Response('', { status: 503 })))
        await expect(cargoExportAll(query)).rejects.toThrow('failed after 5 attempts')
    })

    test('cargoExportAll walks pages until a short one', async () => {
        const offsets: string[] = []
        stubFetch((url) => {
            offsets.push(url.searchParams.get('offset')!)
            return page(offsets.length < 3 ? 5000 : 10)
        })
        expect(await cargoExportAll(query)).toHaveLength(10010)
        expect(offsets).toEqual(['0', '5000', '10000'])
    })
})
