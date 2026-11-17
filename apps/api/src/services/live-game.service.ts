import { db, summoners, players } from '@prosbase/db'
import { eq, and, isNull, inArray } from 'drizzle-orm'
import { getActiveGame, getAccountByRiotId } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/types'
import { playerSlugIs } from '../lib/player-slug.ts'

export async function checkLiveGame(region: string, gameName: string, tagLine: string) {
    try {
        const account = await getAccountByRiotId(gameName, tagLine, region)
        const activeGame = await getActiveGame(account.puuid, region)
        if (!activeGame) return null
        if (activeGame.gameQueueConfigId !== RANKED_SOLO_QUEUE_ID) return null

        const puuids = activeGame.participants.map((p: any) => p.puuid)
        const dbSummoners = await db.query.summoners.findMany({
            where: inArray(summoners.id, puuids),
            with: { player: true },
        })
        const summonerMap = new Map(dbSummoners.map(s => [s.id, s]))

        const participants = activeGame.participants.map((p: any) => {
            const dbSummoner = summonerMap.get(p.puuid)
            return {
                ...p,
                summoner: dbSummoner ?? null,
                player: dbSummoner?.player ?? null,
            }
        })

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

    const results = await Promise.all(
        summonersList.map(s => checkLiveGame(s.region, s.gameName, s.tagLine).catch(() => null))
    )

    return results.find(game => game != null) ?? null
}

export async function checkPlayerLiveGameBySlug(slug: string) {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), isNull(players.deathdate)),
    })

    if (!player) return null

    return checkPlayerLiveGame(player.id)
}
