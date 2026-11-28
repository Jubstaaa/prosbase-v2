import {
    afterEach,
    beforeEach,
    describe,
    expect,
    jest,
    spyOn,
    test,
} from 'bun:test'

import type {
    BotEvent,
    ChatSender,
    PollOption,
    TwitchChat,
} from './twitch-bot.ts'

import { TwitchStreamBot } from './twitch-bot.ts'

type Handler<Args extends unknown[]> = (...args: Args) => void

class Emitter<Args extends unknown[]> {
    get size() {
        return this.handlers.size
    }

    private handlers = new Set<Handler<Args>>()

    bind = (handler: Handler<Args>) => {
        this.handlers.add(handler)
        return { unbind: () => void this.handlers.delete(handler) }
    }

    emit(...args: Args) {
        for (const handler of this.handlers.values().toArray()) handler(...args)
    }
}

class FakeChat implements TwitchChat {
    static instances: FakeChat[] = []

    readonly authFailure = new Emitter<[text: string, retryCount: number]>()
    readonly authSuccess = new Emitter<[]>()
    connectCalls = 0
    readonly disconnected = new Emitter<[manually: boolean, reason?: Error]>()
    readonly message = new Emitter<
        [
            channel: string,
            user: string,
            text: string,
            msg: { userInfo: ChatSender },
        ]
    >()
    onAuthenticationFailure = this.authFailure.bind

    onAuthenticationSuccess = this.authSuccess.bind
    readonly socketOpened = new Emitter<[]>()
    onConnect = this.socketOpened.bind
    onDisconnect = this.disconnected.bind

    onMessage = this.message.bind

    readonly tokenFailure = new Emitter<[error: Error]>()
    onTokenFetchFailure = this.tokenFailure.bind
    quitCalls = 0
    sent: { channel: string; text: string }[] = []
    get listenerCount() {
        return (
            this.authSuccess.size +
            this.authFailure.size +
            this.tokenFailure.size +
            this.disconnected.size +
            this.message.size
        )
    }
    constructor(
        readonly accessToken: string,
        readonly channel: string
    ) {
        FakeChat.instances.push(this)
    }

    chat(userId: string, text: string, displayName = `User${userId}`) {
        const userName = displayName.toLowerCase()
        this.message.emit(this.channel, userName, text, {
            userInfo: { displayName, userId, userName },
        })
    }

    connect() {
        this.connectCalls += 1
    }

    quit() {
        this.quitCalls += 1
    }

    say(channel: string, text: string) {
        this.sent.push({ channel, text })
        return this.sayResult()
    }

    sayResult: () => Promise<void> = () => Promise.resolve()
}

async function connected() {
    const { bot, events } = createBot()
    const { connecting } = await startConnect(bot, 'oauth:secret', '#channel')
    lastChat().authSuccess.emit()
    await connecting
    return { bot, chat: lastChat(), events }
}

function createBot() {
    const events: BotEvent[] = []
    const bot = new TwitchStreamBot(
        event => events.push(event),
        (accessToken, channel) => new FakeChat(accessToken, channel)
    )
    return { bot, events }
}

function eventsOf<T extends BotEvent['type']>(events: BotEvent[], type: T) {
    return events.filter(
        (event): event is Extract<BotEvent, { type: T }> => event.type === type
    )
}

function lastChat() {
    const chat = FakeChat.instances.at(-1)
    if (!chat) throw new Error('the bot has not created a Twitch chat yet')
    return chat
}

function option(label: string): PollOption {
    return {
        gameName: label,
        index: 0,
        label,
        players: [],
        playerSlugs: [],
        region: 'euw1',
        tagLine: 'EUW',
        votes: 0,
    }
}

async function startConnect(
    bot: TwitchStreamBot,
    token: string,
    channel: string
) {
    const connecting = bot.connect(token, channel)
    for (let i = 0; i < 10; i++) await Promise.resolve()
    return { connecting }
}

beforeEach(() => {
    FakeChat.instances = []
    jest.useFakeTimers()
})

afterEach(() => {
    jest.useRealTimers()
})

describe('TwitchStreamBot connection lifecycle', () => {
    test('connects with the bare token and channel name and reports the joined channel', async () => {
        const { bot, events } = createBot()

        const { connecting } = await startConnect(
            bot,
            'oauth:secret',
            '#Channel'
        )
        const chat = lastChat()
        expect(chat.accessToken).toBe('secret')
        expect(chat.channel).toBe('Channel')
        expect(chat.connectCalls).toBe(1)

        chat.authSuccess.emit()
        await connecting

        expect(eventsOf(events, 'connected')).toEqual([
            { channel: '#Channel', type: 'connected' },
        ])
    })

    test('accepts a token and channel without prefixes', async () => {
        const { bot } = createBot()

        const { connecting } = await startConnect(bot, 'secret', 'channel')
        lastChat().authSuccess.emit()
        await connecting

        expect(lastChat().accessToken).toBe('secret')
        expect(lastChat().channel).toBe('channel')
    })

    test('a rejected login fails connect and stops the client retrying', async () => {
        const { bot, events } = createBot()

        const { connecting } = await startConnect(bot, 'token', 'channel')
        const chat = lastChat()
        chat.authFailure.emit('Login authentication failed', 1)

        await expect(connecting).rejects.toThrow('Login authentication failed')
        expect(chat.quitCalls).toBe(1)
        expect(chat.listenerCount).toBe(0)

        chat.authSuccess.emit()
        expect(eventsOf(events, 'connected')).toHaveLength(0)
    })

    test('a token that cannot be validated fails connect', async () => {
        const { bot } = createBot()

        const { connecting } = await startConnect(bot, 'token', 'channel')
        const chat = lastChat()
        chat.tokenFailure.emit(new Error('Invalid token supplied'))

        await expect(connecting).rejects.toThrow('Invalid token supplied')
        expect(chat.quitCalls).toBe(1)
    })

    test('losing the socket before login fails connect', async () => {
        const { bot } = createBot()

        const { connecting } = await startConnect(bot, 'token', 'channel')
        const chat = lastChat()
        chat.disconnected.emit(false, new Error('socket closed'))

        await expect(connecting).rejects.toThrow('socket closed')
        expect(chat.quitCalls).toBe(1)
    })

    test('disconnect while connecting rejects the pending connect', async () => {
        const { bot } = createBot()

        const { connecting } = await startConnect(bot, 'token', 'channel')
        bot.disconnect()

        await expect(connecting).rejects.toThrow()
        expect(lastChat().quitCalls).toBe(1)
    })

    test('disconnect closes an open connection, reports it and ignores later chat', async () => {
        const { bot, chat, events } = await connected()

        bot.disconnect()

        expect(chat.quitCalls).toBe(1)
        expect(chat.listenerCount).toBe(0)
        expect(eventsOf(events, 'disconnected')).toHaveLength(1)

        bot.startPoll([option('a')])
        chat.chat('1', '!vote1')
        expect(eventsOf(events, 'vote')).toHaveLength(0)
    })

    test('reconnecting replaces the previous client', async () => {
        const { bot, chat: first } = await connected()

        const { connecting } = await startConnect(bot, 'token', 'other')
        expect(first.quitCalls).toBe(1)
        lastChat().authSuccess.emit()
        await connecting

        expect(FakeChat.instances).toHaveLength(2)
    })

    test('an unexpected drop is reported and a later re-login reports connected again', async () => {
        const { chat, events } = await connected()

        chat.disconnected.emit(false, new Error('ping timeout'))
        expect(eventsOf(events, 'disconnected')).toEqual([
            { reason: 'ping timeout', type: 'disconnected' },
        ])
        expect(chat.quitCalls).toBe(0)

        chat.authSuccess.emit()
        expect(eventsOf(events, 'connected')).toHaveLength(2)
    })

    test('failed reconnect attempts after a mid-stream drop leave the client retrying', async () => {
        const { bot, chat, events } = await connected()

        chat.disconnected.emit(false, new Error('ping timeout'))
        chat.disconnected.emit(false, new Error('retry socket failed'))
        chat.tokenFailure.emit(new Error('validate endpoint unreachable'))
        chat.authFailure.emit('Login authentication failed', 1)

        expect(chat.quitCalls).toBe(0)
        expect(chat.listenerCount).toBeGreaterThan(0)

        chat.authSuccess.emit()
        expect(eventsOf(events, 'connected')).toHaveLength(2)

        bot.startPoll([option('a')])
        chat.chat('1', '!vote1')
        expect(bot.getPoll().totalVotes).toBe(1)
    })

    test('a client abandoned after a refused login is quit again when twurple reconnects it', async () => {
        const { bot } = createBot()

        const { connecting } = await startConnect(bot, 'token', 'channel')
        const chat = lastChat()
        chat.authFailure.emit('Login authentication failed', 1)
        await expect(connecting).rejects.toThrow('Login authentication failed')
        expect(chat.quitCalls).toBe(1)

        chat.socketOpened.emit()
        expect(chat.quitCalls).toBe(2)
        expect(chat.socketOpened.size).toBe(0)
    })

    test('a client closed by disconnect is quit again if a pending twurple retry reopens it', async () => {
        const { bot, chat } = await connected()

        chat.disconnected.emit(false, new Error('ping timeout'))
        bot.disconnect()
        expect(chat.quitCalls).toBe(1)

        chat.socketOpened.emit()
        expect(chat.quitCalls).toBe(2)
        expect(chat.socketOpened.size).toBe(0)
    })
})

describe('TwitchStreamBot votes', () => {
    test('counts one vote per user and reports it', async () => {
        const { bot, chat, events } = await connected()
        bot.startPoll([option('a'), option('b')])

        chat.chat('1', '  !VOTE2 ', 'Alice')
        chat.chat('1', '!vote1', 'Alice')
        chat.chat('2', '!vote2', 'Bob')

        const poll = bot.getPoll()
        expect(poll.totalVotes).toBe(2)
        expect(poll.options.map(o => o.votes)).toEqual([0, 2])
        expect(eventsOf(events, 'vote')).toEqual([
            { optionIndex: 2, type: 'vote', username: 'Alice' },
            { optionIndex: 2, type: 'vote', username: 'Bob' },
        ])
    })

    test('ignores messages that are not a valid vote', async () => {
        const { bot, chat, events } = await connected()
        bot.startPoll([option('a'), option('b')])

        for (const text of [
            '!vote0',
            '!vote3',
            '!vote 1',
            '!vote1x',
            'vote1',
            'hello',
        ]) {
            chat.chat('1', text)
        }

        expect(bot.getPoll().totalVotes).toBe(0)
        expect(eventsOf(events, 'vote')).toHaveLength(0)
    })

    test('ignores votes when no poll is running', async () => {
        const { bot, chat } = await connected()

        chat.chat('1', '!vote1')
        bot.startPoll([option('a')])
        bot.endPoll()
        chat.chat('2', '!vote1')

        expect(bot.getPoll().totalVotes).toBe(0)
    })

    test('falls back to the login name when the display name is empty', async () => {
        const { bot, chat, events } = await connected()
        bot.startPoll([option('a')])

        chat.message.emit('channel', 'carol', '!vote1', {
            userInfo: { displayName: '', userId: '7', userName: 'carol' },
        })

        expect(eventsOf(events, 'vote')).toEqual([
            { optionIndex: 1, type: 'vote', username: 'carol' },
        ])
    })
})

describe('TwitchStreamBot poll lifecycle', () => {
    test('a poll counts down, ends with the most voted option and announces it', async () => {
        const { bot, chat, events } = await connected()
        bot.startPoll([option('a'), option('b'), option('c')], 3)

        const started = bot.getPoll()
        expect(started.status).toBe('active')
        expect(started.options.map(o => o.index)).toEqual([1, 2, 3])
        expect(started.timeLeft).toBe(3)

        chat.chat('1', '!vote3')
        chat.chat('2', '!vote3')
        chat.chat('3', '!vote1')

        jest.advanceTimersByTime(1000)
        expect(bot.getPoll().timeLeft).toBe(2)
        expect(bot.getPoll().status).toBe('active')

        jest.advanceTimersByTime(2000)

        const ended = bot.getPoll()
        expect(ended.status).toBe('ended')
        expect(ended.timeLeft).toBe(0)
        expect(ended.winner).toBe(3)
        expect(eventsOf(events, 'poll-ended')).toHaveLength(1)
        expect(chat.sent).toEqual([
            { channel: 'channel', text: 'Winner !: Match 3' },
        ])

        jest.advanceTimersByTime(5000)
        expect(eventsOf(events, 'poll-ended')).toHaveLength(1)
    })

    test('a tie is broken at random among the top options', async () => {
        const { bot, chat } = await connected()
        const random = spyOn(Math, 'random').mockReturnValue(0.99)

        bot.startPoll([option('a'), option('b'), option('c')])
        chat.chat('1', '!vote1')
        chat.chat('2', '!vote3')
        bot.endPoll()

        expect(bot.getPoll().winner).toBe(3)
        random.mockRestore()
    })

    test('starting a new poll clears the previous votes', async () => {
        const { bot, chat } = await connected()

        bot.startPoll([option('a')])
        chat.chat('1', '!vote1')
        bot.startPoll([option('a'), option('b')])
        chat.chat('1', '!vote2')

        expect(bot.getPoll().options.map(o => o.votes)).toEqual([0, 1])
    })

    test('reset returns to an idle poll and stops the countdown', async () => {
        const { bot, events } = await connected()

        bot.startPoll([option('a')], 2)
        bot.resetPoll()
        jest.advanceTimersByTime(5000)

        expect(bot.getPoll()).toEqual({
            duration: 45,
            options: [],
            status: 'idle',
            totalVotes: 0,
        })
        expect(eventsOf(events, 'poll-ended')).toHaveLength(0)
    })

    test('a poll without options ends idle with no winner instead of throwing', async () => {
        const { bot, chat, events } = await connected()

        bot.startPoll([])
        expect(() => bot.endPoll()).not.toThrow()

        expect(bot.getPoll().status).toBe('idle')
        expect(eventsOf(events, 'poll-ended')).toHaveLength(0)
        expect(chat.sent).toHaveLength(0)
        expect(eventsOf(events, 'log').map(event => event.message)).toContain(
            'Poll ended without options'
        )
    })
})

describe('TwitchStreamBot say', () => {
    test('sends to the joined channel', async () => {
        const { bot, chat } = await connected()

        await bot.say('hello')

        expect(chat.sent).toEqual([{ channel: 'channel', text: 'hello' }])
    })

    test('reports a send failure in the log instead of rejecting', async () => {
        const { bot, chat, events } = await connected()
        chat.sayResult = () => Promise.reject(new Error('msg_ratelimit'))

        await expect(bot.say('hello')).resolves.toBeUndefined()
        expect(eventsOf(events, 'log').map(event => event.message)).toContain(
            'Twitch chat message failed: msg_ratelimit'
        )
    })

    test('does nothing without a connection', async () => {
        const { bot } = createBot()

        await expect(bot.say('hello')).resolves.toBeUndefined()
        expect(FakeChat.instances).toHaveLength(0)
    })

    test('a failed winner announcement does not break ending the poll', async () => {
        const { bot, chat, events } = await connected()
        chat.sayResult = () => Promise.reject(new Error('msg_ratelimit'))

        bot.startPoll([option('a')])
        bot.endPoll()
        await Promise.resolve()

        expect(eventsOf(events, 'poll-ended')).toHaveLength(1)
    })
})
