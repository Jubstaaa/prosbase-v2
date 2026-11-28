import { db, loadNationalities, players, summoners } from '@prosbase/db'
import { getActiveRankedGame, RiotResponseError } from '@prosbase/riot-api'
import { and, desc, inArray, isNotNull, sql } from 'drizzle-orm'

import { createLogger } from '../../logger.ts'

const log = createLogger('live')

const BATCH_SIZE = 250
const MAX_GAMES = 10

const SCAN_DEADLINE_MS = 8000

const MIN_GAME_LENGTH_SECONDS = 200
const MAX_GAME_LENGTH_SECONDS = 900

interface ActiveGameSummary {
    encryptionKey: string
    gameId: number
    gameLength: number
    gameStartTime: number
    platformId: string
    proPlayers: {
        championId: number
        gameName: string
        leaguePoints: null | number
        nationalities: string[]
        photo: null | string
        rank: null | string
        role: null | string
        rosterName: null | string
        slug: string
        tagLine: string
        teamId: number
    }[]
    region: string
}

export async function getActiveProGames(): Promise<ActiveGameSummary[]> {
    const found: ActiveGameSummary[] = []

    let deadline: ReturnType<typeof setTimeout> | undefined
    const games = await Promise.race([
        scanActiveGames(found),
        new Promise<ActiveGameSummary[]>(resolve => {
            deadline = setTimeout(() => {
                resolve(found)
            }, SCAN_DEADLINE_MS)
        }),
    ]).finally(() => {
        clearTimeout(deadline)
    })

    return [...games].sort((a, b) => b.proPlayers.length - a.proPlayers.length)
}

const proSummonerColumns = {
    gameName: summoners.gameName,
    leaguePoints: summoners.leaguePoints,
    playerId: summoners.playerId,
    playerPhoto: players.photo,
    playerRole: players.role,
    playerRosterName: players.rosterName,
    playerSlug: players.slug,
    puuid: summoners.id,
    rank: summoners.rank,
    region: summoners.region,
    tagLine: summoners.tagLine,
}

async function loadCountryCodes(
    playerIds: number[]
): Promise<Map<number, string[]>> {
    const found = await loadNationalities(db, playerIds)
    return new Map(
        playerIds.map(id => [id, (found.get(id) ?? []).map(({ code }) => code)])
    )
}

async function scanActiveGames(
    activeGames: ActiveGameSummary[]
): Promise<ActiveGameSummary[]> {
    const deadline = Date.now() + SCAN_DEADLINE_MS
    const teamSummoners = await db
        .select({
            ...proSummonerColumns,
            playerTeamId: players.teamId,
        })
        .from(summoners)
        .innerJoin(players, sql`${summoners.playerId} = ${players.id}`)
        .where(
            and(
                isNotNull(summoners.playerId),
                isNotNull(players.teamId),
                sql`${summoners.rank} IN ('CHALLENGER I', 'GRANDMASTER I')`
            )
        )
        .orderBy(desc(summoners.leaguePoints))

    if (teamSummoners.length === 0) return []

    const natMap = await loadCountryCodes(
        teamSummoners.flatMap(s => (s.playerId === null ? [] : [s.playerId]))
    )

    const scannedPuuids = new Set<string>()
    const failedLookups: unknown[] = []
    const unreadableGames: RiotResponseError[] = []
    const seenGameIds = new Set<number>()

    for (let i = 0; i < teamSummoners.length; i += BATCH_SIZE) {
        if (Date.now() >= deadline) break

        const batch = teamSummoners
            .slice(i, i + BATCH_SIZE)
            .filter(s => !scannedPuuids.has(s.puuid))
        if (batch.length === 0) continue

        const results = await Promise.all(
            batch.map(async summoner => {
                scannedPuuids.add(summoner.puuid)

                try {
                    const game = await getActiveRankedGame(
                        summoner.puuid,
                        summoner.region
                    )
                    if (!game) return null
                    if (game.gameLength < MIN_GAME_LENGTH_SECONDS) return null
                    if (game.gameLength >= MAX_GAME_LENGTH_SECONDS) return null
                    if (seenGameIds.has(game.gameId)) return null

                    seenGameIds.add(game.gameId)

                    const gamePuuids = game.participants.flatMap(p =>
                        p.puuid ? [p.puuid] : []
                    )
                    for (const gamePuuid of gamePuuids)
                        scannedPuuids.add(gamePuuid)

                    const allGameSummoners = await db
                        .select(proSummonerColumns)
                        .from(summoners)
                        .innerJoin(
                            players,
                            sql`${summoners.playerId} = ${players.id}`
                        )
                        .where(inArray(summoners.id, gamePuuids))

                    const missingNatIds = allGameSummoners.flatMap(s =>
                        s.playerId && !natMap.has(s.playerId)
                            ? [s.playerId]
                            : []
                    )

                    for (const [playerId, codes] of await loadCountryCodes(
                        missingNatIds
                    ))
                        natMap.set(playerId, codes)

                    const proPlayers = allGameSummoners.map(s => ({
                        championId:
                            game.participants.find(p => p.puuid === s.puuid)
                                ?.championId ?? 0,
                        gameName: s.gameName,
                        leaguePoints: s.leaguePoints,
                        nationalities:
                            (s.playerId === null
                                ? undefined
                                : natMap.get(s.playerId)) ?? [],
                        photo: s.playerPhoto,
                        rank: s.rank,
                        role: s.playerRole,
                        rosterName: s.playerRosterName,
                        slug: s.playerSlug,
                        tagLine: s.tagLine,
                        teamId:
                            game.participants.find(p => p.puuid === s.puuid)
                                ?.teamId ?? 0,
                    }))

                    if (proPlayers.length === 0) return null

                    return {
                        encryptionKey: game.observers.encryptionKey,
                        gameId: game.gameId,
                        gameLength: game.gameLength,
                        gameStartTime: game.gameStartTime,
                        platformId: game.platformId,
                        proPlayers,
                        region: summoner.region,
                    } satisfies ActiveGameSummary
                } catch (error) {
                    if (error instanceof RiotResponseError)
                        unreadableGames.push(error)
                    else failedLookups.push(error)
                    return null
                }
            })
        )

        for (const result of results) {
            if (result) activeGames.push(result)
        }

        if (activeGames.length >= MAX_GAMES) break
    }

    if (failedLookups.length > 0) {
        log.warn(
            {
                err: failedLookups[0],
                failed: failedLookups.length,
                scanned: scannedPuuids.size,
            },
            `${failedLookups.length} of ${scannedPuuids.size} active-game lookups failed`
        )
    }

    if (unreadableGames.length > 0) {
        log.error(
            {
                endpoint: unreadableGames[0]?.endpoint,
                err: unreadableGames[0],
                unreadable: unreadableGames.length,
            },
            `${unreadableGames.length} ranked games came back in a shape the spectator schema cannot read`
        )
    }

    return activeGames
}
