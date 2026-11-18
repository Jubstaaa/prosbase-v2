import tmi from 'tmi.js'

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

export class TwitchStreamBot {
    private client: tmi.Client | null = null
    private poll: PollState = { status: 'idle', options: [], totalVotes: 0, duration: 45 }
    private votes = new Map<string, number>()
    private pollTimer: ReturnType<typeof setInterval> | null = null
    private handler: BotEventHandler

    constructor(handler: BotEventHandler) {
        this.handler = handler
    }

    async connect(oauthToken: string, channel: string) {
        await this.disconnect()

        const token = oauthToken.startsWith('oauth:') ? oauthToken : `oauth:${oauthToken}`
        const ch = channel.startsWith('#') ? channel : `#${channel}`

        const client = new tmi.Client({
            options: { debug: false },
            identity: {
                username: 'prosbase',
                password: token,
            },
            channels: [ch],
        })
        this.client = client

        client.on('message', (_ch, tags, message, self) => {
            if (self) return
            this.handleMessage(tags, message)
        })

        client.on('connected', (addr, port) => {
            this.handler({ type: 'connected', channel: ch })
            this.handler({ type: 'log', message: `Connected to ${addr}:${port}` })
        })

        client.on('disconnected', (reason) => {
            this.handler({ type: 'disconnected', reason: reason || 'unknown' })
        })

        try {
            await client.connect()
        } catch (err) {
            await this.disconnect()
            throw err
        }
    }

    async disconnect() {
        this.stopPollTimer()

        const client = this.client
        this.client = null
        if (!client) return

        const reportFailure = (err: unknown) => {
            this.handler({ type: 'log', message: `Twitch disconnect failed: ${err}` })
        }

        // tmi.js exposes no way to turn reconnecting off after construction, and keeps no
        // handle to a reconnect it has already scheduled. Clearing its flag stops new
        // attempts; the listener below closes the one that may still fire.
        ;(client as unknown as { reconnect: boolean }).reconnect = false

        if (client.readyState() !== 'CLOSED') {
            await client.disconnect().catch(reportFailure)
        }

        client.removeAllListeners('message')
        client.removeAllListeners('connected')
        client.removeAllListeners('disconnected')
        client.on('connecting', () => {
            client.disconnect().catch(reportFailure)
        })
    }

    async say(message: string) {
        if (!this.client) return
        const channels = this.client.getChannels()
        if (channels.length > 0) {
            await this.client.say(channels[0], message).catch(() => {})
        }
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

    private handleMessage(tags: tmi.ChatUserstate, message: string) {
        const trimmed = message.trim().toLowerCase()
        const voteMatch = trimmed.match(/^!vote(\d+)$/)

        if (!voteMatch || this.poll.status !== 'active') return

        const optionIndex = parseInt(voteMatch[1], 10)
        const userId = tags['user-id'] || tags.username || ''
        const username = tags['display-name'] || tags.username || 'Anonymous'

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
