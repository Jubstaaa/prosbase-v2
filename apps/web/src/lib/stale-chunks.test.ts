import { describe, expect, mock, test } from 'bun:test'

import {
    reloadOnStaleChunks,
    STALE_CHUNK_RELOAD_COOLDOWN_MS,
} from './stale-chunks.ts'

function failChunkLoad(target: EventTarget) {
    target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
}

function fakeWindow(storage: Pick<Storage, 'getItem' | 'setItem'>) {
    const target = new EventTarget()
    const reload = mock(() => {})
    return {
        reload,
        win: Object.assign(target, {
            location: { reload },
            sessionStorage: storage,
        }),
    }
}

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
    const values = new Map<string, string>()
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => void values.set(key, value),
    }
}

describe('reloadOnStaleChunks', () => {
    test('reloads the page when a route chunk from an older deploy fails to load', () => {
        const { reload, win } = fakeWindow(memoryStorage())
        reloadOnStaleChunks(win, () => 1_000_000)

        failChunkLoad(win)

        expect(reload).toHaveBeenCalledTimes(1)
    })

    test('does not reload again right after a reload, so a chunk that stays missing cannot loop', () => {
        const storage = memoryStorage()
        let now = 1_000_000

        const first = fakeWindow(storage)
        reloadOnStaleChunks(first.win, () => now)
        failChunkLoad(first.win)

        now += STALE_CHUNK_RELOAD_COOLDOWN_MS - 1
        const second = fakeWindow(storage)
        reloadOnStaleChunks(second.win, () => now)
        failChunkLoad(second.win)

        expect(first.reload).toHaveBeenCalledTimes(1)
        expect(second.reload).not.toHaveBeenCalled()
    })

    test('reloads again for a later deploy once the cooldown has passed', () => {
        const storage = memoryStorage()
        let now = 1_000_000

        const first = fakeWindow(storage)
        reloadOnStaleChunks(first.win, () => now)
        failChunkLoad(first.win)

        now += STALE_CHUNK_RELOAD_COOLDOWN_MS
        const second = fakeWindow(storage)
        reloadOnStaleChunks(second.win, () => now)
        failChunkLoad(second.win)

        expect(second.reload).toHaveBeenCalledTimes(1)
    })

    test('leaves the error to the route error page when session storage is unavailable', () => {
        const blocked = {
            getItem: () => {
                throw new DOMException('blocked', 'SecurityError')
            },
            setItem: () => {
                throw new DOMException('blocked', 'SecurityError')
            },
        }
        const { reload, win } = fakeWindow(blocked)
        reloadOnStaleChunks(win, () => 1_000_000)

        failChunkLoad(win)

        expect(reload).not.toHaveBeenCalled()
    })
})
