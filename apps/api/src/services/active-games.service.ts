import { db, summoners, players, playerNationalities, teams, teamLeagues } from '@prosbase/db'
import { isNotNull, inArray, eq } from 'drizzle-orm'
import { getActiveGame } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'

const CONCURRENT_REQUESTS = 100
const REQUEST_DELAY = 1000
const MAX_GAMES = 10
const MAX_GAME_LENGTH = 720

interface ActiveGameSummary {
    gameId: number
    platformId: string
    encryptionKey: string
    gameStartTime: number
    gameLength: number
    region: string
    proPlayers: Array<{
        rosterName: string
        slug: string
        role: string | null
        photo: string | null
        nationalities: string[]
        championId: number
        teamId: number
        gameName: string
        tagLine: string
        rank: string | null
        leaguePoints: number | null
    }>
}

async function getRegionSummoners(regionCode: string) {
    return db.query.summoners.findMany({
        where: (s, { and, isNotNull, eq }) => and(
            isNotNull(s.playerId),
            eq(s.region, regionCode),
        ),
        with: { player: true },
    })
}

async function scanSummoners(
    summonerList: any[],
    natMap: Map<number, string[]>,
): Promise<ActiveGameSummary[]> {
    const scannedPuuids = new Set<string>()
    const seenGameIds = new Set<number>()
    const activeGames: ActiveGameSummary[] = []

    const chunks: any[][] = []
    for (let i = 0; i < summonerList.length; i += CONCURRENT_REQUESTS) {
        chunks.push(summonerList.slice(i, i + CONCURRENT_REQUESTS))
    }

    for (const chunk of chunks) {
        const results = await Promise.all(
            chunk
                .filter((s) => !scannedPuuids.has(s.id))
                .map(async (summoner) => {
                    scannedPuuids.add(summoner.id)

                    try {
                        const game = await getActiveGame(summoner.id, summoner.region)
                        if (!game) return null
                        if (game.gameQueueConfigId !== RANKED_SOLO_QUEUE_ID) return null
                        if (game.gameLength <= 0 || game.gameLength >= MAX_GAME_LENGTH) return null
                        if (seenGameIds.has(game.gameId)) return null

                        seenGameIds.add(game.gameId)

                        for (const p of game.participants) {
                            scannedPuuids.add(p.puuid)
                        }

                        const gamePuuids = game.participants.map((p: any) => p.puuid)
                        const gameSummoners = await db.query.summoners.findMany({
                            where: inArray(summoners.id, gamePuuids),
                            with: { player: true },
                        })

                        const proPlayers = gameSummoners
                            .filter((s) => s.player)
                            .map((s) => {
                                const participant = game.participants.find((p: any) => p.puuid === s.id)
                                return {
                                    rosterName: s.player!.rosterName!,
                                    slug: s.player!.slug,
                                    role: s.player!.role,
                                    photo: s.player!.photo,
                                    nationalities: natMap.get(s.playerId!) ?? [],
                                    championId: participant?.championId ?? 0,
                                    teamId: participant?.teamId ?? 0,
                                    gameName: s.gameName,
                                    tagLine: s.tagLine,
                                    rank: s.rank,
                                    leaguePoints: s.leaguePoints,
                                }
                            })

                        if (proPlayers.length === 0) return null

                        return {
                            gameId: game.gameId,
                            platformId: game.platformId,
                            encryptionKey: game.observers.encryptionKey,
                            gameStartTime: game.gameStartTime,
                            gameLength: game.gameLength,
                            region: summoner.region,
                            proPlayers,
                        } satisfies ActiveGameSummary
                    } catch {
                        return null
                    }
                }),
        )

        for (const result of results) {
            if (result) activeGames.push(result)
        }

        if (activeGames.length >= MAX_GAMES) break

        await new Promise((r) => setTimeout(r, REQUEST_DELAY))
    }

    return activeGames
}

export async function getActiveProGames(region?: string): Promise<ActiveGameSummary[]> {
    const regionCodes = region
        ? [region]
        : ['euw1']

    const allSummoners: any[] = []
    for (const code of regionCodes) {
        const regionSummoners = await getRegionSummoners(code)
        allSummoners.push(...regionSummoners)
    }

    if (allSummoners.length === 0) return []

    const playerIds = [...new Set(allSummoners.filter((s) => s.playerId).map((s) => s.playerId!))]
    const natRows = await db
        .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
        .from(playerNationalities)
        .where(inArray(playerNationalities.playerId, playerIds))

    const natMap = new Map<number, string[]>()
    for (const n of natRows) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push(n.code)
        natMap.set(n.playerId, arr)
    }

    const games = await scanSummoners(allSummoners, natMap)

    games.sort((a, b) => b.proPlayers.length - a.proPlayers.length)

    return games
}
