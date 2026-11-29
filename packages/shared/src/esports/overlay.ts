export interface OverlayActiveGame {
    gameId: number
    gameLength: number
    gameStartTime?: number | undefined
    platformId: string
    proPlayers: OverlayProPlayer[]
    region?: string | undefined
}

export interface OverlayPoll {
    duration?: number | undefined
    options: OverlayPollOption[]
    startedAt?: number | undefined
    status: 'active' | 'ended' | 'idle'
    timeLeft?: number | undefined
    totalVotes: number
    winner?: number | undefined
}

export interface OverlayPollOption {
    gameName?: string | undefined
    index: number
    label: string

    players: (null | string)[]
    playerSlugs?: string[] | undefined
    region?: string | undefined
    tagLine?: string | undefined
    votes: number
}

export interface OverlayProPlayer {
    championId: number
    gameName: string
    leaguePoints: null | number
    nationalities: string[]
    photo: null | string
    rank: null | string
    role?: null | string | undefined
    rosterName: null | string
    slug: string
    tagLine: string
    teamId?: number | undefined
}

export interface OverlaySpectateTarget {
    gameName: string
    region: string
    tagLine: string
}

export type OverlayState =
    | (OverlaySpectateTarget & { mode: 'spectating' })
    | {
          activeGames?: OverlayActiveGame[] | undefined
          mode: 'poll'
          poll: OverlayPoll
      }
    | { mode: 'idle' }
