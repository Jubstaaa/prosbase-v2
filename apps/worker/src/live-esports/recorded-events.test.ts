import { describe, expect, test } from 'bun:test'
import { ESPORTS_KEYS } from '@prosbase/lolesports'
import type { EsportsGameEvent } from '@prosbase/shared'
import { appendGameEvents } from './recorded-events.ts'

function memoryStore(initial: Record<string, string> = {}) {
    const entries = new Map(Object.entries(initial))
    return {
        entries,
        get: (key: string) => Promise.resolve(entries.get(key) ?? null),
        set: (key: string, value: string) => {
            entries.set(key, value)
            return Promise.resolve('OK')
        },
    }
}

const KEY = ESPORTS_KEYS.events('g1')
const kill = (id: number): EsportsGameEvent => ({ id, type: 'kill', side: 'blue', gameSeconds: id * 60 })

describe('appendGameEvents', () => {
    test('appends new events after the stored ones', async () => {
        const store = memoryStore({ [KEY]: JSON.stringify([kill(1)]) })

        expect(await appendGameEvents(store, 'g1', [kill(2)], 60)).toBe(true)

        expect(JSON.parse(store.entries.get(KEY)!)).toEqual([kill(1), kill(2)])
    })

    test('starts the history when nothing is stored yet', async () => {
        const store = memoryStore()

        expect(await appendGameEvents(store, 'g1', [kill(1)], 60)).toBe(true)

        expect(JSON.parse(store.entries.get(KEY)!)).toEqual([kill(1)])
    })

    // Overwriting an unreadable history with only the new events would lose it for good.
    test('leaves a stored history that does not match the schema untouched and writes nothing', async () => {
        const unreadable = JSON.stringify([kill(1), { id: 2, type: 'quadra-dragon-soul', side: 'red', gameSeconds: 120 }])
        const store = memoryStore({ [KEY]: unreadable })

        expect(await appendGameEvents(store, 'g1', [kill(3)], 60)).toBe(false)

        expect(store.entries.get(KEY)).toBe(unreadable)
    })

    test('leaves a stored history that is not JSON untouched', async () => {
        const store = memoryStore({ [KEY]: '[{"id":1' })

        expect(await appendGameEvents(store, 'g1', [kill(2)], 60)).toBe(false)

        expect(store.entries.get(KEY)).toBe('[{"id":1')
    })
})
