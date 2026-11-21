import { db, loadNationalities, summoners, players } from '@prosbase/db'
import { inArray, and, isNotNull, desc, sql } from 'drizzle-orm'
import { getActiveRankedGame, RiotResponseError } from '@prosbase/riot-api'
import { createLogger } from '../../logger.ts'

const log = createLogger('live')

// The scan covers 506 accounts. At 20 per batch with a 200ms pause between them, the
// pauses alone cost 5s and the whole request took 13s — past the point where Cloudflare
// gives up on the origin and returns 520, which is what the desktop app reported.
// spectator-v5 allows 3000:10 per platform and this scan was using 0.03% of it, so the
// throttle was protecting nothing.
const BATCH_SIZE = 250
const MAX_GAMES = 10
// Cloudflare abandons the origin at around 9s and answers 520, and its timeout is not
// configurable on this plan. So the scan carries its own deadline well inside that: if
// Riot or the database slows down, whatever games were found by then are returned instead
// of the whole request failing. A short list beats a 520.
const SCAN_DEADLINE_MS = 8000
// Riot publishes the spectator stream on roughly a 3 minute delay, so a game younger than
// that has no data to fetch yet — the client connects, finds nothing, and dies with
// "Unable to download spectator data". Observed live: games of 15s and 149s were being
// offered as spectatable.
const MIN_GAME_LENGTH_SECONDS = 200
const MAX_GAME_LENGTH_SECONDS = 900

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
    const found: ActiveGameSummary[] = []

    // The scan keeps pushing into `found`, so when the deadline wins the race the partial
    // list is already there to return. The scan itself cannot be cancelled — it finishes
    // in the background and its extra work is wasted, which is acceptable for a case that
    // only happens when something upstream is degraded.
    let deadline: ReturnType<typeof setTimeout> | undefined
    const games = await Promise.race([
        scanActiveGames(found),
        new Promise<ActiveGameSummary[]>((resolve) => {
            deadline = setTimeout(() => resolve(found), SCAN_DEADLINE_MS)
        }),
    ]).finally(() => clearTimeout(deadline))

    return [...games].sort((a, b) => b.proPlayers.length - a.proPlayers.length)
}

// An account linked to a pro player, as the scan reads it and as a found game shows it.
const proSummonerColumns = {
    puuid: summoners.id,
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
}

// Every asked id gets an entry, an empty list when the player has no nationalities, so the
// caller can tell "asked, none" from "never asked".
async function loadCountryCodes(playerIds: number[]): Promise<Map<number, string[]>> {
    const found = await loadNationalities(db, playerIds)
    return new Map(playerIds.map((id) => [id, (found.get(id) ?? []).map(({ code }) => code)]))
}

async function scanActiveGames(activeGames: ActiveGameSummary[]): Promise<ActiveGameSummary[]> {
    const deadline = Date.now() + SCAN_DEADLINE_MS
    const teamSummoners = await db
        .select({
            ...proSummonerColumns,
            playerTeamId: players.teamId,
        })
        .from(summoners)
        .innerJoin(players, sql`${summoners.playerId} = ${players.id}`)
        .where(and(isNotNull(summoners.playerId), isNotNull(players.teamId), sql`${summoners.rank} IN ('CHALLENGER I', 'GRANDMASTER I')`))
        .orderBy(desc(summoners.leaguePoints))

    if (teamSummoners.length === 0) return []

    const natMap = await loadCountryCodes(teamSummoners.map((s) => s.playerId!))

    const scannedPuuids = new Set<string>()
    const failedLookups: unknown[] = []
    const unreadableGames: RiotResponseError[] = []
    const seenGameIds = new Set<number>()

    for (let i = 0; i < teamSummoners.length; i += BATCH_SIZE) {
        if (Date.now() >= deadline) break

        const batch = teamSummoners.slice(i, i + BATCH_SIZE).filter((s) => !scannedPuuids.has(s.puuid))
        if (batch.length === 0) continue

        // Each lookup catches its own failure, so one account never fails the batch.
        const results = await Promise.all(
            batch.map(async (summoner) => {
                scannedPuuids.add(summoner.puuid)

                try {
                    const game = await getActiveRankedGame(summoner.puuid, summoner.region)
                    if (!game) return null
                    if (game.gameLength < MIN_GAME_LENGTH_SECONDS) return null
                    if (game.gameLength >= MAX_GAME_LENGTH_SECONDS) return null
                    if (seenGameIds.has(game.gameId)) return null

                    seenGameIds.add(game.gameId)

                    const gamePuuids = game.participants.flatMap((p) => (p.puuid ? [p.puuid] : []))
                    for (const gamePuuid of gamePuuids) scannedPuuids.add(gamePuuid)

                    const allGameSummoners = await db
                        .select(proSummonerColumns)
                        .from(summoners)
                        .innerJoin(players, sql`${summoners.playerId} = ${players.id}`)
                        .where(inArray(summoners.id, gamePuuids))

                    const missingNatIds = allGameSummoners.filter((s) => s.playerId && !natMap.has(s.playerId)).map((s) => s.playerId!)
                    // Merged with set, not appended: two games of one batch can both find the
                    // same unseen player, and their lookups then return the same codes.
                    for (const [playerId, codes] of await loadCountryCodes(missingNatIds)) natMap.set(playerId, codes)

                    const proPlayers = allGameSummoners.map((s) => ({
                        rosterName: s.playerRosterName!,
                        slug: s.playerSlug,
                        role: s.playerRole,
                        photo: s.playerPhoto,
                        nationalities: natMap.get(s.playerId!) ?? [],
                        championId: game.participants.find((p) => p.puuid === s.puuid)?.championId ?? 0,
                        teamId: game.participants.find((p) => p.puuid === s.puuid)?.teamId ?? 0,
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
                } catch (error) {
                    if (error instanceof RiotResponseError) unreadableGames.push(error)
                    else failedLookups.push(error)
                    return null
                }
            }),
        )

        for (const result of results) {
            if (result) activeGames.push(result)
        }

        if (activeGames.length >= MAX_GAMES) break
    }

    // One line per scan, not per account: during a Riot outage every lookup fails.
    if (failedLookups.length > 0) {
        log.warn(
            { err: failedLookups[0], failed: failedLookups.length, scanned: scannedPuuids.size },
            `${failedLookups.length} of ${scannedPuuids.size} active-game lookups failed`,
        )
    }

    if (unreadableGames.length > 0) {
        log.error(
            { err: unreadableGames[0], unreadable: unreadableGames.length, endpoint: unreadableGames[0]!.endpoint },
            `${unreadableGames.length} ranked games came back in a shape the spectator schema cannot read`,
        )
    }

    return activeGames
}
