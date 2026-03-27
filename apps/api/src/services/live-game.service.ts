import { db, summoners, players } from '@prosbase/db'
import { eq, and } from 'drizzle-orm'
import { getActiveGame } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'

export async function checkLiveGame(region: string, gameName: string, tagLine: string) {
    const summoner = await db.query.summoners.findFirst({
        where: and(
            eq(summoners.gameName, gameName),
            eq(summoners.tagLine, tagLine),
            eq(summoners.region, region.toUpperCase())
        )
    })

    if (!summoner) return null

    try {
        const activeGame = await getActiveGame(summoner.id, summoner.region)
        if (!activeGame) return null
        if (activeGame.gameQueueConfigId !== RANKED_SOLO_QUEUE_ID) return null

        const participants = await Promise.all(activeGame.participants.map(async (p: any) => {
            const dbSummoner = await db.query.summoners.findFirst({
                where: eq(summoners.id, p.puuid),
                with: { player: true }
            })

            return {
                ...p,
                summoner: dbSummoner,
                player: dbSummoner?.player
            }
        }))

        return {
            ...activeGame,
            participants
        }
    } catch (err) {
        return null
    }
}

export async function checkPlayerLiveGame(playerId: number) {
    const summonersList = await db.query.summoners.findMany({
        where: eq(summoners.playerId, playerId)
    })

    for (const s of summonersList) {
        const game = await checkLiveGame(s.region, s.gameName, s.tagLine)
        if (game) return game
    }

    return null
}

export async function checkPlayerLiveGameBySlug(slug: string) {
    const player = await db.query.players.findFirst({
        where: eq(players.slug, slug),
    })

    if (!player) return null

    return checkPlayerLiveGame(player.id)
}
