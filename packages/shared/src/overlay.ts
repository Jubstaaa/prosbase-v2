// What the desktop app posts to /api/overlay/state and the OBS overlay page reads back.
// overlay-schema.ts validates it with a zod schema that type-check holds to these types.

export interface OverlayPollOption {
    index: number
    label: string
    // A pro without a roster name reaches the desktop as null through /api/live/active.
    players: Array<string | null>
    playerSlugs?: string[]
    region?: string
    gameName?: string
    tagLine?: string
    votes: number
}

export interface OverlayPoll {
    status: 'idle' | 'active' | 'ended'
    options: OverlayPollOption[]
    winner?: number
    timeLeft?: number
    totalVotes: number
    startedAt?: number
    duration?: number
}

export interface OverlayProPlayer {
    rosterName: string | null
    slug: string
    role?: string | null
    photo: string | null
    nationalities: string[]
    championId: number
    teamId?: number
    gameName: string
    tagLine: string
    rank: string | null
    leaguePoints: number | null
}

export interface OverlayActiveGame {
    gameId: number
    platformId: string
    gameLength: number
    gameStartTime?: number
    region?: string
    proPlayers: OverlayProPlayer[]
}

export interface OverlaySpectateTarget {
    region: string
    gameName: string
    tagLine: string
}

export type OverlayState =
    | { mode: 'idle' }
    | { mode: 'poll'; poll: OverlayPoll; activeGames?: OverlayActiveGame[] }
    | ({ mode: 'spectating' } & OverlaySpectateTarget)
