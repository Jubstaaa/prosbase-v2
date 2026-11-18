import { afterAll, afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'

import type { BotEvent } from './twitch-bot.ts'

class FakeSocket {
    static instances: FakeSocket[] = []

    readyState = 0
    closeCalls = 0
    onopen: (() => void) | null = null
    onerror: (() => void) | null = null
    onclose: (() => void) | null = null
    onmessage: ((event: { data: string }) => void) | null = null

    constructor() {
        FakeSocket.instances.push(this)
    }

    send() {}

    close() {
        this.closeCalls += 1
        this.readyState = 2
        queueMicrotask(() => this.drop())
    }

    open() {
        this.readyState = 1
        this.onopen?.()
    }

    fail() {
        this.readyState = 3
        this.onerror?.()
    }

    drop() {
        this.readyState = 3
        this.onclose?.()
    }

    welcome() {
        this.onmessage?.({ data: ':tmi.twitch.tv 376 prosbase :>\r\n' })
    }
}

// tmi.js captures the global WebSocket when it is first loaded, so the fake has to be in
// place before the bot module is imported.
const realWebSocket = globalThis.WebSocket
globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket
const { TwitchStreamBot } = await import('./twitch-bot.ts')
globalThis.WebSocket = realWebSocket

const RECONNECT_WINDOW_MS = 60_000

function createBot() {
    const events: BotEvent[] = []
    const bot = new TwitchStreamBot((event) => events.push(event))
    return { bot, events }
}

function lastSocket() {
    return FakeSocket.instances[FakeSocket.instances.length - 1]
}

async function flush() {
    for (let i = 0; i < 10; i++) await Promise.resolve()
}

beforeEach(() => {
    FakeSocket.instances = []
    jest.useFakeTimers()
})

afterEach(() => {
    jest.useRealTimers()
})

afterAll(() => {
    globalThis.WebSocket = realWebSocket
})

describe('TwitchStreamBot connection lifecycle', () => {
    test('a failed connect rejects and does not come back as a live connection', async () => {
        const { bot, events } = createBot()

        const connecting = bot.connect('token', 'channel')
        await flush()
        lastSocket().fail()
        await expect(connecting).rejects.toBe('Unable to connect.')

        jest.advanceTimersByTime(RECONNECT_WINDOW_MS)
        const retry = lastSocket()
        retry.open()
        await flush()

        expect(retry.closeCalls).toBe(1)

        const socketCount = FakeSocket.instances.length
        jest.advanceTimersByTime(RECONNECT_WINDOW_MS)
        expect(FakeSocket.instances.length).toBe(socketCount)
        expect(events.some((event) => event.type === 'connected')).toBe(false)
    })

    test('disconnect between reconnect attempts stops the reconnect', async () => {
        const { bot, events } = createBot()

        const connecting = bot.connect('token', 'channel')
        await flush()
        lastSocket().open()
        await flush()
        lastSocket().welcome()
        await connecting
        expect(events.filter((event) => event.type === 'connected')).toHaveLength(1)

        lastSocket().drop()
        await bot.disconnect()

        jest.advanceTimersByTime(RECONNECT_WINDOW_MS)
        const retry = lastSocket()
        retry.open()
        await flush()
        retry.welcome()
        await flush()

        expect(retry.closeCalls).toBe(1)
        expect(events.filter((event) => event.type === 'connected')).toHaveLength(1)

        const socketCount = FakeSocket.instances.length
        jest.advanceTimersByTime(RECONNECT_WINDOW_MS)
        expect(FakeSocket.instances.length).toBe(socketCount)
    })

    test('disconnect closes an open connection and reports it', async () => {
        const { bot, events } = createBot()

        const connecting = bot.connect('token', 'channel')
        await flush()
        const socket = lastSocket()
        socket.open()
        await flush()
        socket.welcome()
        await connecting

        await bot.disconnect()

        expect(socket.closeCalls).toBe(1)
        expect(events.some((event) => event.type === 'disconnected')).toBe(true)

        jest.advanceTimersByTime(RECONNECT_WINDOW_MS)
        expect(FakeSocket.instances).toHaveLength(1)
    })
})
