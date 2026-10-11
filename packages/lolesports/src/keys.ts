// Redis contract between the esports worker (writer) and the API (reader).
export const ESPORTS_KEYS = {
    schedule: 'esports:schedule',
    liveGames: 'esports:live-games',
    catalog: 'esports:catalog',
    liveSnapshot: (gameId: string) => `esports:game:${gameId}:live`,
    finalSnapshot: (gameId: string) => `esports:game:${gameId}:final`,
    timeline: (gameId: string) => `esports:game:${gameId}:timeline`,
    match: (matchId: string) => `esports:match:${matchId}`,
}

export interface LiveGameRef {
    gameId: string
    matchId: string
    teamCodes: Record<string, string>
}
