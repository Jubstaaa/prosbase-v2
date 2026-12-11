import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'

import { ttlLoader } from './ttl-loader.ts'

beforeAll(() => {
    vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
    vi.useFakeTimers()
    vi.advanceTimersByTime(1)
})
afterAll(() => {
    vi.useRealTimers()
})

function counting<T>(produce: (call: number) => Promise<T>) {
    let calls = 0
    const load = () => produce(++calls)
    return { calls: () => calls, load }
}

describe('ttlLoader', () => {
    test('serves the loaded value until the TTL passes, then reloads', async () => {
        const source = counting(call => Promise.resolve({ call }))
        const get = ttlLoader(1000, source.load)

        expect(await get()).toEqual({ call: 1 })
        vi.advanceTimersByTime(999)
        expect(await get()).toEqual({ call: 1 })
        vi.advanceTimersByTime(2)
        expect(await get()).toEqual({ call: 2 })
        expect(source.calls()).toBe(2)
    })

    test('concurrent misses share one load', async () => {
        const source = counting(call => Promise.resolve({ call }))
        const get = ttlLoader(1000, source.load)

        const results = await Promise.all([get(), get(), get()])

        expect(results).toEqual([{ call: 1 }, { call: 1 }, { call: 1 }])
        expect(source.calls()).toBe(1)
    })

    test('a failed load reaches every waiting caller and is retried on the next call', async () => {
        const source = counting(call =>
            call === 1
                ? Promise.reject(new Error('down'))
                : Promise.resolve({ call })
        )
        const get = ttlLoader(1000, source.load)

        const failed = await Promise.allSettled([get(), get()])
        expect(failed.map(result => result.status)).toEqual([
            'rejected',
            'rejected',
        ])
        expect(source.calls()).toBe(1)

        expect(await get()).toEqual({ call: 2 })
    })

    test('a failed reload does not serve the expired value', async () => {
        const source = counting(call =>
            call === 2
                ? Promise.reject(new Error('down'))
                : Promise.resolve({ call })
        )
        const get = ttlLoader(1000, source.load)

        await get()
        vi.advanceTimersByTime(1001)

        await expect(get()).rejects.toThrow('down')
        expect(await get()).toEqual({ call: 3 })
    })
})

async function settle() {
    for (let turn = 0; turn < 10; turn++) await Promise.resolve()
}

describe('ttlLoader with serveStale', () => {
    test('an expired value is served at once while one reload runs behind it', async () => {
        let release!: () => void
        const source = counting(call =>
            call === 1
                ? Promise.resolve({ call })
                : new Promise<{ call: number }>(
                      resolve => (release = () => resolve({ call }))
                  )
        )
        const get = ttlLoader(1000, source.load, { serveStale: true })

        expect(await get()).toEqual({ call: 1 })
        vi.advanceTimersByTime(1001)
        expect(await get()).toEqual({ call: 1 })
        expect(await get()).toEqual({ call: 1 })
        expect(source.calls()).toBe(2)

        release()
        await settle()
        expect(await get()).toEqual({ call: 2 })
    })

    test('a failed reload keeps the last good value and is retried after a short wait, not on every call', async () => {
        const source = counting(call =>
            call === 2
                ? Promise.reject(new Error('db down'))
                : Promise.resolve({ call })
        )
        const get = ttlLoader(60 * 60 * 1000, source.load, {
            retryAfterFailureMs: 1000,
            serveStale: true,
        })

        await get()
        vi.advanceTimersByTime(60 * 60 * 1000 + 1)
        expect(await get()).toEqual({ call: 1 })
        await settle()
        expect(await get()).toEqual({ call: 1 })
        expect(await get()).toEqual({ call: 1 })
        expect(source.calls()).toBe(2)

        vi.advanceTimersByTime(1001)
        expect(await get()).toEqual({ call: 1 })
        await settle()
        expect(await get()).toEqual({ call: 3 })
    })

    test('with nothing loaded yet, a failure still reaches the caller', async () => {
        const get = ttlLoader(
            1000,
            () => Promise.reject(new Error('db down')),
            { serveStale: true }
        )

        await expect(get()).rejects.toThrow('db down')
    })

    test('once a reload succeeds after a failure, the value lives for the full TTL again', async () => {
        const source = counting(call =>
            call === 2
                ? Promise.reject(new Error('down'))
                : Promise.resolve({ call })
        )
        const get = ttlLoader(10_000, source.load, {
            retryAfterFailureMs: 1000,
            serveStale: true,
        })

        await get()
        vi.advanceTimersByTime(10_001)
        await get()
        await settle()
        vi.advanceTimersByTime(1001)
        await get()
        await settle()
        expect(await get()).toEqual({ call: 3 })

        vi.advanceTimersByTime(5000)
        await get()
        await settle()
        expect(source.calls()).toBe(3)

        vi.advanceTimersByTime(5001)
        await get()
        await settle()
        expect(source.calls()).toBe(4)
    })

    test('the wait after a failure never outlasts the normal TTL', async () => {
        const source = counting(call =>
            call === 2
                ? Promise.reject(new Error('down'))
                : Promise.resolve({ call })
        )
        const get = ttlLoader(1000, source.load, {
            retryAfterFailureMs: 60_000,
            serveStale: true,
        })

        await get()
        vi.advanceTimersByTime(1001)
        await get()
        await settle()
        vi.advanceTimersByTime(1001)
        await get()
        await settle()
        expect(source.calls()).toBe(3)
    })

    test('a failed first load is retried and then cached', async () => {
        const source = counting(call =>
            call === 1
                ? Promise.reject(new Error('down'))
                : Promise.resolve({ call })
        )
        const get = ttlLoader(1000, source.load, { serveStale: true })

        await expect(get()).rejects.toThrow('down')
        expect(await get()).toEqual({ call: 2 })
        expect(await get()).toEqual({ call: 2 })
        expect(source.calls()).toBe(2)
    })
})
