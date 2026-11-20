import { StaticAuthProvider } from '@twurple/auth'
import { ChatClient } from '@twurple/chat'
import type { OverlayPoll, OverlayPollOption } from '@prosbase/shared'

// The poll the bot runs is the one posted to /api/overlay/state; the bot always knows the
// game behind an option and the poll length, which the overlay type leaves optional.
export interface PollOption extends OverlayPollOption {
    playerSlugs: string[]
    region: string
    gameName: string
    tagLine: string
}

export interface PollState extends OverlayPoll {
    options: PollOption[]
    duration: number
}

export type BotEventHandler = (event: BotEvent) => void

export type BotEvent =
    | { type: 'connected'; channel: string }
    | { type: 'disconnected'; reason: string }
    | { type: 'vote'; username: string; optionIndex: number }
    | { type: 'poll-update'; poll: PollState }
    | { type: 'poll-ended'; poll: PollState }
    | { type: 'log'; message: string }

interface Subscription {
    unbind(): void
}

export interface ChatSender {
    userId: string
    userName: string
    displayName: string
}

// The slice of @twurple/chat's ChatClient the bot relies on, so tests can drive it without a socket.
export interface TwitchChat {
    onConnect(handler: () => void): Subscription
    onAuthenticationSuccess(handler: () => void): Subscription
    onAuthenticationFailure(handler: (text: string, retryCount: number) => void): Subscription
    onTokenFetchFailure(handler: (error: Error) => void): Subscription
    onDisconnect(handler: (manually: boolean, reason?: Error) => void): Subscription
    onMessage(handler: (channel: string, user: string, text: string, msg: { userInfo: ChatSender }) => void): Subscription
    connect(): void
    quit(): void
    say(channel: string, text: string): Promise<void>
}

export type CreateTwitchChat = (accessToken: string, channel: string) => TwitchChat

const createTwurpleChat: CreateTwitchChat = (accessToken, channel) =>
    new ChatClient({
        // Chat logs in with the token alone; a client ID is only needed for Helix calls, which the bot never makes.
        authProvider: new StaticAuthProvider('', accessToken),
        channels: [channel],
    })

export class TwitchStreamBot {
    private client: TwitchChat | null = null
    private channel = ''
    private subscriptions: Subscription[] = []
    private loggedIn = false
    private abortConnect: ((reason: Error) => void) | null = null
    private poll: PollState = { status: 'idle', options: [], totalVotes: 0, duration: 45 }
    private votes = new Map<string, number>()
    private pollTimer: ReturnType<typeof setInterval> | null = null
    private handler: BotEventHandler
    private createChat: CreateTwitchChat

    constructor(handler: BotEventHandler, createChat: CreateTwitchChat = createTwurpleChat) {
        this.handler = handler
        this.createChat = createChat
    }

    async connect(oauthToken: string, channel: string) {
        await this.disconnect()

        const accessToken = oauthToken.replace(/^oauth:/, '')
        const channelName = channel.replace(/^#/, '')
        const client = this.createChat(accessToken, channelName)
        this.client = client
        this.channel = channelName

        await new Promise<void>((resolve, reject) => {
            let settled = false
            this.abortConnect = (reason) => {
                settled = true
                reject(reason)
            }

            // Only the first connect can fail: once it has settled, twurple's own retries are what
            // keep the bot alive through a Twitch hiccup mid-stream, so errors there must not stop it.
            const fail = (reason: Error) => {
                if (settled) {
                    this.handler({ type: 'log', message: `Twitch reconnect attempt failed: ${reason.message}` })
                    return
                }
                settled = true
                this.abortConnect = null
                reject(reason)
                void this.disconnect()
            }

            this.subscriptions = [
                client.onAuthenticationSuccess(() => {
                    this.loggedIn = true
                    this.handler({ type: 'connected', channel: `#${channelName}` })
                    this.handler({ type: 'log', message: 'Connected to Twitch chat' })
                    if (settled) return
                    settled = true
                    this.abortConnect = null
                    resolve()
                }),
                client.onAuthenticationFailure((text) => fail(new Error(text))),
                client.onTokenFetchFailure((error) => fail(error)),
                client.onDisconnect((_manually, reason) => {
                    if (this.loggedIn) {
                        this.loggedIn = false
                        this.handler({ type: 'disconnected', reason: reason?.message || 'unknown' })
                        return
                    }
                    fail(reason ?? new Error('Unable to connect.'))
                }),
                client.onMessage((_channel, user, text, msg) => this.handleMessage(msg.userInfo, user, text)),
            ]

            client.connect()
        })
    }

    async disconnect() {
        this.stopPollTimer()

        const client = this.client
        this.client = null
        if (!client) return

        for (const subscription of this.subscriptions) subscription.unbind()
        this.subscriptions = []

        const quit = () => {
            try {
                client.quit()
            } catch (err) {
                this.handler({ type: 'log', message: `Twitch disconnect failed: ${err}` })
            }
        }

        // quit() marks the close as intentional, which stops new reconnects. A retry twurple has
        // already scheduled (after a refused login it reconnects once its handlers return) is not
        // cancelled by it, so a socket that still opens on this client is closed straight away.
        const reaper = client.onConnect(() => {
            reaper.unbind()
            quit()
        })
        quit()

        if (this.loggedIn) {
            this.loggedIn = false
            this.handler({ type: 'disconnected', reason: 'Disconnected' })
        }

        const abort = this.abortConnect
        this.abortConnect = null
        abort?.(new Error('Disconnected before the Twitch connection was established'))
    }

    async say(message: string) {
        if (!this.client) return
        // A chat message is a courtesy: a failed send must not stop the poll or spectating that
        // follow it, so it is reported in the log instead of rejecting.
        await this.client.say(this.channel, message).catch((err: unknown) => {
            this.handler({ type: 'log', message: `Twitch chat message failed: ${err instanceof Error ? err.message : String(err)}` })
        })
    }

    startPoll(options: PollOption[], duration = 45) {
        this.stopPollTimer()
        this.votes.clear()

        this.poll = {
            status: 'active',
            options: options.map((o, i) => ({ ...o, index: i + 1, votes: 0 })),
            totalVotes: 0,
            duration,
            startedAt: Date.now(),
            timeLeft: duration,
        }

        this.handler({ type: 'poll-update', poll: { ...this.poll } })
        this.handler({ type: 'log', message: `Poll started with ${options.length} options for ${duration}s` })

        this.pollTimer = setInterval(() => {
            if (this.poll.status !== 'active' || !this.poll.startedAt) return

            const elapsed = Math.floor((Date.now() - this.poll.startedAt) / 1000)
            this.poll.timeLeft = Math.max(0, this.poll.duration - elapsed)

            if (this.poll.timeLeft <= 0) {
                this.endPoll()
            } else {
                this.handler({ type: 'poll-update', poll: { ...this.poll } })
            }
        }, 1000)
    }

    endPoll() {
        this.stopPollTimer()

        const maxVotes = Math.max(...this.poll.options.map((o) => o.votes))
        const topOptions = this.poll.options.filter((o) => o.votes === maxVotes)
        const winner = topOptions[Math.floor(Math.random() * topOptions.length)]
        if (!winner) {
            this.resetPoll()
            this.handler({ type: 'log', message: 'Poll ended without options' })
            return
        }

        this.poll.status = 'ended'
        this.poll.timeLeft = 0
        this.poll.winner = winner.index

        // say() swallows its own send failures; the result must not wait on chat.
        void this.say(`Winner !: Match ${winner.index}`)

        this.handler({ type: 'poll-ended', poll: { ...this.poll } })
        this.handler({ type: 'log', message: `Poll ended — winner: Match ${winner.index} (${maxVotes} votes)` })
    }

    resetPoll() {
        this.stopPollTimer()
        this.votes.clear()
        this.poll = { status: 'idle', options: [], totalVotes: 0, duration: 45 }
        this.handler({ type: 'poll-update', poll: { ...this.poll } })
    }

    getPoll(): PollState {
        return { ...this.poll }
    }

    private handleMessage(sender: ChatSender, user: string, message: string) {
        const trimmed = message.trim().toLowerCase()
        const digits = trimmed.match(/^!vote(\d+)$/)?.[1]

        if (!digits || this.poll.status !== 'active') return

        const optionIndex = parseInt(digits, 10)
        const userId = sender.userId || user
        const username = sender.displayName || user || 'Anonymous'

        const option = this.poll.options[optionIndex - 1]
        if (!option) return
        if (this.votes.has(userId)) return

        this.votes.set(userId, optionIndex)
        option.votes += 1
        this.poll.totalVotes += 1

        this.handler({ type: 'vote', username, optionIndex })
        this.handler({ type: 'poll-update', poll: { ...this.poll } })
    }

    private stopPollTimer() {
        if (this.pollTimer) {
            clearInterval(this.pollTimer)
            this.pollTimer = null
        }
    }
}
