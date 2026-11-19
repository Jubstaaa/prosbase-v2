import { StaticAuthProvider } from '@twurple/auth'
import { ChatClient } from '@twurple/chat'

export interface PollOption {
    index: number
    label: string
    players: string[]
    playerSlugs: string[]
    region: string
    gameName: string
    tagLine: string
    votes: number
}

export interface PollState {
    status: 'idle' | 'active' | 'ended'
    options: PollOption[]
    winner?: number
    timeLeft?: number
    totalVotes: number
    startedAt?: number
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
            this.abortConnect = reject

            const fail = (reason: Error) => {
                if (this.client !== client || this.loggedIn) return
                this.abortConnect = null
                reject(reason)
                void this.disconnect()
            }

            this.subscriptions = [
                client.onAuthenticationSuccess(() => {
                    this.loggedIn = true
                    this.abortConnect = null
                    this.handler({ type: 'connected', channel: `#${channelName}` })
                    this.handler({ type: 'log', message: 'Connected to Twitch chat' })
                    resolve()
                }),
                // Only a rejected first login is fatal: after that twurple keeps retrying on its own,
                // which is what lets the bot survive a Twitch hiccup mid-stream.
                client.onAuthenticationFailure((text) => fail(new Error(text))),
                client.onTokenFetchFailure((error) => fail(error)),
                client.onDisconnect((_manually, reason) => {
                    if (!this.loggedIn) {
                        fail(reason ?? new Error('Unable to connect.'))
                        return
                    }
                    this.loggedIn = false
                    this.handler({ type: 'disconnected', reason: reason?.message || 'unknown' })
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

        // quit() marks the close as intentional, which is what stops twurple from reconnecting.
        try {
            client.quit()
        } catch (err) {
            this.handler({ type: 'log', message: `Twitch disconnect failed: ${err}` })
        }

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
        await this.client.say(this.channel, message).catch(() => {})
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
        const voteMatch = trimmed.match(/^!vote(\d+)$/)

        if (!voteMatch || this.poll.status !== 'active') return

        const optionIndex = parseInt(voteMatch[1], 10)
        const userId = sender.userId || user
        const username = sender.displayName || user || 'Anonymous'

        if (optionIndex < 1 || optionIndex > this.poll.options.length) return
        if (this.votes.has(userId)) return

        this.votes.set(userId, optionIndex)
        this.poll.options[optionIndex - 1].votes += 1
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
