import { db, summoners, players } from '@prosbase/db'
import { eq, and, isNull } from 'drizzle-orm'
import { getActiveGame, getAccountByRiotId } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'

export async function checkLiveGame(region: string, gameName: string, tagLine: string) {
    try {
        const account = await getAccountByRiotId(gameName, tagLine, region)
        const activeGame = await getActiveGame(account.puuid, region)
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
        const message = err instanceof Error ? err.message : String(err)
        if (message.toLowerCase().includes('404')) {
            throw new Error('Summoner not found')
        }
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
        where: and(eq(players.slug, slug), eq(players.isRetired, false), isNull(players.deathdate)),
    })

    if (!player) return null

    return checkPlayerLiveGame(player.id)
}
