import { db, summoners, players, summonerRegions } from '@prosbase/db'
import { eq, and, isNotNull } from 'drizzle-orm'
import { getActiveGame } from '@prosbase/riot-api'
import { redis } from '../redis.ts'

const API_KEY = process.env.RIOT_API_KEY!
const LIVE_CACHE_KEY = 'prosbase:live_games'
const LIVE_CACHE_TTL = 60

export async function getLiveGames() {
    const cached = await redis.get(LIVE_CACHE_KEY)
    if (cached) return JSON.parse(cached)

    const playerSummoners = await db
        .select({
            summonerId: summoners.id,
            puuid: summoners.puuid,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            profileIcon: summoners.profileIcon,
            playerId: players.id,
            playerSlug: players.slug,
            playerName: players.rosterName,
            playerPhoto: players.photo,
            playerRole: players.role,
            region: summonerRegions.region,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
        .where(and(isNotNull(summoners.playerId), isNotNull(summoners.puuid)))

    const liveGames: any[] = []
    const seenGameIds = new Set<number>()

    for (const summoner of playerSummoners) {
        if (!summoner.puuid) continue

        try {
            const game = await getActiveGame(summoner.puuid, summoner.region, API_KEY)
            if (!game || seenGameIds.has(game.gameId)) continue

            seenGameIds.add(game.gameId)

            const participantPuuids = game.participants.map((p) => p.puuid)

            const knownPlayers = await db
                .select({
                    puuid: summoners.puuid,
                    gameName: summoners.gameName,
                    tagLine: summoners.tagLine,
                    playerId: players.id,
                    playerSlug: players.slug,
                    playerName: players.rosterName,
                    playerPhoto: players.photo,
                    playerRole: players.role,
                })
                .from(summoners)
                .innerJoin(players, eq(summoners.playerId, players.id))
                .where(and(
                    isNotNull(summoners.playerId),
                    isNotNull(summoners.puuid),
                ))

            const playerMap = new Map(knownPlayers.map((p) => [p.puuid, p]))

            const participants = game.participants.map((p) => {
                const known = playerMap.get(p.puuid)
                return {
                    teamId: p.teamId,
                    championId: p.championId,
                    summoner1Id: p.spell1Id,
                    summoner2Id: p.spell2Id,
                    runes: {
                        perks: p.perks.perkIds,
                        primaryStyle: p.perks.perkStyle,
                        subStyle: p.perks.perkSubStyle,
                    },
                    player: known
                        ? {
                            id: known.playerId,
                            slug: known.playerSlug,
                            name: known.playerName,
                            photo: known.playerPhoto,
                            role: known.playerRole,
                        }
                        : null,
                    riotId: p.riotId,
                }
            })

            liveGames.push({
                gameId: game.gameId,
                gameMode: game.gameMode,
                gameStartTime: game.gameStartTime,
                gameLength: game.gameLength,
                platformId: game.platformId,
                participants,
            })
        } catch {
            continue
        }
    }

    if (liveGames.length > 0) {
        await redis.set(LIVE_CACHE_KEY, JSON.stringify(liveGames), 'EX', LIVE_CACHE_TTL)
    }

    return liveGames
}
