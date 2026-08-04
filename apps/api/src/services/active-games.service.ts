import { db, summoners, players, playerNationalities } from '@prosbase/db'
import { inArray, and, isNotNull, desc, sql } from 'drizzle-orm'
import { getActiveGame } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'

// The scan covers 506 accounts. At 20 per batch with a 200ms pause between them, the
// pauses alone cost 5s and the whole request took 13s — past the point where Cloudflare
// gives up on the origin and returns 520, which is what the desktop app reported.
// spectator-v5 allows 3000:10 per platform and this scan was using 0.03% of it, so the
// throttle was protecting nothing.
const BATCH_SIZE = 100
const MAX_GAMES = 10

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

export async function getActiveProGames(): Promise<ActiveGameSummary[]> {
    const teamSummoners = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            playerId: summoners.playerId,
            playerRosterName: players.rosterName,
            playerSlug: players.slug,
            playerRole: players.role,
            playerPhoto: players.photo,
            playerTeamId: players.teamId,
        })
        .from(summoners)
        .innerJoin(players, sql`${summoners.playerId} = ${players.id}`)
        .where(and(
            isNotNull(summoners.playerId),
            isNotNull(players.teamId),
            sql`${summoners.rank} IN ('CHALLENGER I', 'GRANDMASTER I')`,
        ))
        .orderBy(desc(summoners.leaguePoints))

    if (teamSummoners.length === 0) return []

    const playerIds = [...new Set(teamSummoners.map((s) => s.playerId!))]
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

    for (let i = 0; i < teamSummoners.length; i += BATCH_SIZE) {
        const batch = teamSummoners.slice(i, i + BATCH_SIZE).filter((s) => !scannedPuuids.has(s.id))
        if (batch.length === 0) continue

        const results = await Promise.allSettled(
            batch.map(async (summoner) => {
                scannedPuuids.add(summoner.id)

                try {
                    const game = await getActiveGame(summoner.id, summoner.region)
                    if (!game) return null
                    if (game.gameQueueConfigId !== RANKED_SOLO_QUEUE_ID) return null
                    if (game.gameLength <= 0 || game.gameLength >= 900) return null
                    if (seenGameIds.has(game.gameId)) return null

                    seenGameIds.add(game.gameId)

                    for (const p of game.participants) {
                        scannedPuuids.add(p.puuid)
                    }

                    const gamePuuids = game.participants.map((p: any) => p.puuid)

                    const allGameSummoners = await db
                        .select({
                            id: summoners.id,
                            gameName: summoners.gameName,
                            tagLine: summoners.tagLine,
                            region: summoners.region,
                            rank: summoners.rank,
                            leaguePoints: summoners.leaguePoints,
                            playerId: summoners.playerId,
                            playerRosterName: players.rosterName,
                            playerSlug: players.slug,
                            playerRole: players.role,
                            playerPhoto: players.photo,
                        })
                        .from(summoners)
                        .innerJoin(players, sql`${summoners.playerId} = ${players.id}`)
                        .where(inArray(summoners.id, gamePuuids))

                    const missingNatIds = allGameSummoners
                        .filter((s) => s.playerId && !natMap.has(s.playerId))
                        .map((s) => s.playerId!)
                    if (missingNatIds.length > 0) {
                        const extraNats = await db
                            .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
                            .from(playerNationalities)
                            .where(inArray(playerNationalities.playerId, missingNatIds))
                        for (const n of extraNats) {
                            const arr = natMap.get(n.playerId) ?? []
                            arr.push(n.code)
                            natMap.set(n.playerId, arr)
                        }
                    }

                    const proPlayers = allGameSummoners.map((s) => ({
                        rosterName: s.playerRosterName!,
                        slug: s.playerSlug,
                        role: s.playerRole,
                        photo: s.playerPhoto,
                        nationalities: natMap.get(s.playerId!) ?? [],
                        championId: game.participants.find((p: any) => p.puuid === s.id)?.championId ?? 0,
                        teamId: game.participants.find((p: any) => p.puuid === s.id)?.teamId ?? 0,
                        gameName: s.gameName,
                        tagLine: s.tagLine,
                        rank: s.rank,
                        leaguePoints: s.leaguePoints,
                    }))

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
    }

    activeGames.sort((a, b) => b.proPlayers.length - a.proPlayers.length)
    return activeGames
}
