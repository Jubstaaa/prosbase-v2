import type { OverlayPoll, OverlayPollOption } from '@prosbase/shared/esports'

import { StaticAuthProvider } from '@twurple/auth'
import { ChatClient } from '@twurple/chat'

export type BotEvent =
    | { channel: string; type: 'connected' }
    | { message: string; type: 'log' }
    | { optionIndex: number; type: 'vote'; username: string }
    | { poll: PollState; type: 'poll-ended' }
    | { poll: PollState; type: 'poll-update' }
    | { reason: string; type: 'disconnected' }

export type BotEventHandler = (event: BotEvent) => void

export interface ChatSender {
    displayName: string
    userId: string
    userName: string
}

export type CreateTwitchChat = (
    accessToken: string,
    channel: string
) => TwitchChat

export interface PollOption extends OverlayPollOption {
    gameName: string
    playerSlugs: string[]
    region: string
    tagLine: string
}

export interface PollState extends OverlayPoll {
    duration: number
    options: PollOption[]
}

export interface TwitchChat {
    connect(): void
    onAuthenticationFailure(
        handler: (text: string, retryCount: number) => void
    ): Subscription
    onAuthenticationSuccess(handler: () => void): Subscription
    onConnect(handler: () => void): Subscription
    onDisconnect(
        handler: (manually: boolean, reason?: Error) => void
    ): Subscription
    onMessage(
        handler: (
            channel: string,
            user: string,
            text: string,
            msg: { userInfo: ChatSender }
        ) => void
    ): Subscription
    onTokenFetchFailure(handler: (error: Error) => void): Subscription
    quit(): void
    say(channel: string, text: string): Promise<void>
}

interface Subscription {
    unbind(): void
}

const createTwurpleChat: CreateTwitchChat = (accessToken, channel) =>
    new ChatClient({
        authProvider: new StaticAuthProvider('', accessToken),
        channels: [channel],
    })

export class TwitchStreamBot {
    private abortConnect: ((reason: Error) => void) | null = null
    private channel = ''
    private client: null | TwitchChat = null
    private createChat: CreateTwitchChat
    private handler: BotEventHandler
    private loggedIn = false
    private poll: PollState = {
        duration: 45,
        options: [],
        status: 'idle',
        totalVotes: 0,
    }
    private pollTimer: null | ReturnType<typeof setInterval> = null
    private subscriptions: Subscription[] = []
    private votes = new Map<string, number>()

    constructor(
        handler: BotEventHandler,
        createChat: CreateTwitchChat = createTwurpleChat
    ) {
        this.handler = handler
        this.createChat = createChat
    }

    async connect(oauthToken: string, channel: string) {
        this.disconnect()

        const accessToken = oauthToken.replace(/^oauth:/, '')
        const channelName = channel.replace(/^#/, '')
        const client = this.createChat(accessToken, channelName)
        this.client = client
        this.channel = channelName

        await new Promise<void>((resolve, reject) => {
            let settled = false
            this.abortConnect = reason => {
                settled = true
                reject(reason)
            }

            const fail = (reason: Error) => {
                if (settled) {
                    this.handler({
                        message: `Twitch reconnect attempt failed: ${reason.message}`,
                        type: 'log',
                    })
                    return
                }
                settled = true
                this.abortConnect = null
                reject(reason)
                this.disconnect()
            }

            this.subscriptions = [
                client.onAuthenticationSuccess(() => {
                    this.loggedIn = true
                    this.handler({
                        channel: `#${channelName}`,
                        type: 'connected',
                    })
                    this.handler({
                        message: 'Connected to Twitch chat',
                        type: 'log',
                    })
                    if (settled) return
                    settled = true
                    this.abortConnect = null
                    resolve()
                }),
                client.onAuthenticationFailure(text => {
                    fail(new Error(text))
                }),
                client.onTokenFetchFailure(error => {
                    fail(error)
                }),
                client.onDisconnect((_manually, reason) => {
                    if (this.loggedIn) {
                        this.loggedIn = false
                        this.handler({
                            reason: reason?.message || 'unknown',
                            type: 'disconnected',
                        })
                        return
                    }
                    fail(reason ?? new Error('Unable to connect.'))
                }),
                client.onMessage((_channel, user, text, msg) => {
                    this.handleMessage(msg.userInfo, user, text)
                }),
            ]

            client.connect()
        })
    }

    disconnect() {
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
                this.handler({
                    message: `Twitch disconnect failed: ${String(err)}`,
                    type: 'log',
                })
            }
        }

        const reaper = client.onConnect(() => {
            reaper.unbind()
            quit()
        })
        quit()

        if (this.loggedIn) {
            this.loggedIn = false
            this.handler({ reason: 'Disconnected', type: 'disconnected' })
        }

        const abort = this.abortConnect
        this.abortConnect = null
        abort?.(
            new Error(
                'Disconnected before the Twitch connection was established'
            )
        )
    }

    endPoll() {
        this.stopPollTimer()

        const maxVotes = Math.max(...this.poll.options.map(o => o.votes))
        const topOptions = this.poll.options.filter(o => o.votes === maxVotes)
        const winner = topOptions[Math.floor(Math.random() * topOptions.length)]
        if (!winner) {
            this.resetPoll()
            this.handler({ message: 'Poll ended without options', type: 'log' })
            return
        }

        this.poll.status = 'ended'
        this.poll.timeLeft = 0
        this.poll.winner = winner.index

        void this.say(`Winner !: Match ${winner.index}`)

        this.handler({ poll: { ...this.poll }, type: 'poll-ended' })
        this.handler({
            message: `Poll ended — winner: Match ${winner.index} (${maxVotes} votes)`,
            type: 'log',
        })
    }

    getPoll(): PollState {
        return { ...this.poll }
    }

    resetPoll() {
        this.stopPollTimer()
        this.votes.clear()
        this.poll = { duration: 45, options: [], status: 'idle', totalVotes: 0 }
        this.handler({ poll: { ...this.poll }, type: 'poll-update' })
    }

    async say(message: string) {
        if (!this.client) return

        await this.client.say(this.channel, message).catch((err: unknown) => {
            this.handler({
                message: `Twitch chat message failed: ${err instanceof Error ? err.message : String(err)}`,
                type: 'log',
            })
        })
    }

    startPoll(options: PollOption[], duration = 45) {
        this.stopPollTimer()
        this.votes.clear()

        this.poll = {
            duration,
            options: options.map((o, i) => ({ ...o, index: i + 1, votes: 0 })),
            startedAt: Date.now(),
            status: 'active',
            timeLeft: duration,
            totalVotes: 0,
        }

        this.handler({ poll: { ...this.poll }, type: 'poll-update' })
        this.handler({
            message: `Poll started with ${options.length} options for ${duration}s`,
            type: 'log',
        })

        this.pollTimer = setInterval(() => {
            if (this.poll.status !== 'active' || !this.poll.startedAt) return

            const elapsed = Math.floor(
                (Date.now() - this.poll.startedAt) / 1000
            )
            this.poll.timeLeft = Math.max(0, this.poll.duration - elapsed)

            if (this.poll.timeLeft <= 0) {
                this.endPoll()
            } else {
                this.handler({ poll: { ...this.poll }, type: 'poll-update' })
            }
        }, 1000)
    }

    private handleMessage(sender: ChatSender, user: string, message: string) {
        const trimmed = message.trim().toLowerCase()
        const digits = /^!vote(\d+)$/.exec(trimmed)?.[1]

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

        this.handler({ optionIndex, type: 'vote', username })
        this.handler({ poll: { ...this.poll }, type: 'poll-update' })
    }

    private stopPollTimer() {
        if (this.pollTimer) {
            clearInterval(this.pollTimer)
            this.pollTimer = null
        }
    }
}
