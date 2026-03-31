import tmi from 'tmi.js'

export interface PollOption {
    index: number
    label: string
    players: string[]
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
        if (this.client) {
            await this.client.disconnect().catch(() => {})
        }

        const token = oauthToken.startsWith('oauth:') ? oauthToken : `oauth:${oauthToken}`
        const ch = channel.startsWith('#') ? channel : `#${channel}`

        this.client = new tmi.Client({
            options: { debug: false },
            identity: {
                username: 'prosbase',
                password: token,
            },
            channels: [ch],
        })

        this.client.on('message', (_ch, tags, message, self) => {
            if (self) return
            this.handleMessage(tags, message)
        })

        this.client.on('connected', (addr, port) => {
            this.handler({ type: 'connected', channel: ch })
            this.handler({ type: 'log', message: `Connected to ${addr}:${port}` })
        })

        this.client.on('disconnected', (reason) => {
            this.handler({ type: 'disconnected', reason: reason || 'unknown' })
        })

        await this.client.connect()
    }

    async disconnect() {
        this.stopPollTimer()
        if (this.client) {
            await this.client.disconnect().catch(() => {})
            this.client = null
        }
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

        const optionList = this.poll.options
            .map((o) => `${o.index}. ${o.label}`)
            .join(' | ')
        this.say(`[PROSBASE] Vote started! ${optionList} — Type !vote [number] to vote! (${duration}s)`)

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

        this.handler({ type: 'log', message: `Poll started with ${options.length} options for ${duration}s` })
    }

    endPoll() {
        this.stopPollTimer()

        let maxVotes = 0
        let winnerIndex = -1

        for (const opt of this.poll.options) {
            if (opt.votes > maxVotes) {
                maxVotes = opt.votes
                winnerIndex = opt.index
            }
        }

        this.poll.status = 'ended'
        this.poll.timeLeft = 0
        this.poll.winner = winnerIndex > 0 ? winnerIndex : undefined

        const winner = this.poll.options.find((o) => o.index === winnerIndex)
        if (winner) {
            this.say(`[PROSBASE] Vote ended! Winner: #${winnerIndex} ${winner.label} (${maxVotes} votes)`)
        }

        this.handler({ type: 'poll-ended', poll: { ...this.poll } })
        this.handler({ type: 'log', message: `Poll ended — winner: #${winnerIndex} with ${maxVotes} votes` })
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
        const voteMatch = trimmed.match(/^!vote\s*(\d+)$/)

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
