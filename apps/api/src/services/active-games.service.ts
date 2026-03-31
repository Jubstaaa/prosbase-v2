import { db, summoners, playerNationalities } from '@prosbase/db'
import { inArray } from 'drizzle-orm'
import { getActiveGame } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'

const BATCH_SIZE = 10
const BATCH_DELAY = 500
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

export async function getActiveProGames(region?: string): Promise<ActiveGameSummary[]> {
    const regionCode = region ? region.toUpperCase() : 'EUW'

    const proSummoners = await db.query.summoners.findMany({
        where: (s, { and, isNotNull, eq }) => and(
            isNotNull(s.playerId),
            eq(s.region, regionCode),
        ),
        with: { player: true },
        orderBy: (s, { desc }) => [desc(s.leaguePoints)],
        limit: 100,
    })

    if (proSummoners.length === 0) return []

    const playerIds = [...new Set(proSummoners.filter((s) => s.playerId).map((s) => s.playerId!))]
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

    const scannedPuuids = new Set<string>()
    const seenGameIds = new Set<number>()
    const activeGames: ActiveGameSummary[] = []

    for (let i = 0; i < proSummoners.length; i += BATCH_SIZE) {
        const batch = proSummoners.slice(i, i + BATCH_SIZE).filter((s) => !scannedPuuids.has(s.id))

        if (batch.length === 0) continue

        const results = await Promise.allSettled(
            batch.map(async (summoner) => {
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
                    const gameSummoners = proSummoners.filter((s) => gamePuuids.includes(s.id))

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
            if (result.status === 'fulfilled' && result.value) {
                activeGames.push(result.value)
            }
        }

        if (activeGames.length >= MAX_GAMES) break
        if (i + BATCH_SIZE < proSummoners.length) {
            await new Promise((r) => setTimeout(r, BATCH_DELAY))
        }
    }

    activeGames.sort((a, b) => b.proPlayers.length - a.proPlayers.length)

    return activeGames
}
