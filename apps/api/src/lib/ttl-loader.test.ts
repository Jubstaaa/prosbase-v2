import { afterAll, beforeAll, describe, expect, jest, test } from 'bun:test'
import { ttlLoader } from './ttl-loader.ts'

// lru-cache reads performance.now(), which only Bun's fake timers move. The fake clock
// starts at 0, which lru-cache takes as "no TTL", so it is moved off zero first.
beforeAll(() => {
    jest.useFakeTimers()
    jest.advanceTimersByTime(1)
})
afterAll(() => {
    jest.useRealTimers()
})

function counting<T>(produce: (call: number) => Promise<T>) {
    let calls = 0
    const load = () => produce(++calls)
    return { load, calls: () => calls }
}

describe('ttlLoader', () => {
    test('serves the loaded value until the TTL passes, then reloads', async () => {
        const source = counting(async (call) => ({ call }))
        const get = ttlLoader(1000, source.load)

        expect(await get()).toEqual({ call: 1 })
        jest.advanceTimersByTime(999)
        expect(await get()).toEqual({ call: 1 })
        jest.advanceTimersByTime(2)
        expect(await get()).toEqual({ call: 2 })
        expect(source.calls()).toBe(2)
    })

    test('concurrent misses share one load', async () => {
        const source = counting(async (call) => ({ call }))
        const get = ttlLoader(1000, source.load)

        const results = await Promise.all([get(), get(), get()])

        expect(results).toEqual([{ call: 1 }, { call: 1 }, { call: 1 }])
        expect(source.calls()).toBe(1)
    })

    test('a failed load reaches every waiting caller and is retried on the next call', async () => {
        const source = counting(async (call) => {
            if (call === 1) throw new Error('down')
            return { call }
        })
        const get = ttlLoader(1000, source.load)

        const failed = await Promise.allSettled([get(), get()])
        expect(failed.map((result) => result.status)).toEqual(['rejected', 'rejected'])
        expect(source.calls()).toBe(1)

        expect(await get()).toEqual({ call: 2 })
    })

    test('a failed reload does not serve the expired value', async () => {
        const source = counting(async (call) => {
            if (call === 2) throw new Error('down')
            return { call }
        })
        const get = ttlLoader(1000, source.load)

        await get()
        jest.advanceTimersByTime(1001)

        await expect(get()).rejects.toThrow('down')
        expect(await get()).toEqual({ call: 3 })
    })
})
