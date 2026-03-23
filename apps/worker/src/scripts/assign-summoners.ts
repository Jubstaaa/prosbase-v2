import { db, summoners, players } from '@prosbase/db'
import { eq, isNull, sql } from 'drizzle-orm'

async function assignSummonersToPlayers() {
    const allPlayers = await db.select({ id: players.id, rosterName: players.rosterName }).from(players)
    const unassignedSummoners = await db.select({ id: summoners.id, gameName: summoners.gameName, region: summoners.region }).from(summoners).where(isNull(summoners.playerId))

    if (allPlayers.length === 0) {
        console.log('[Assign] No players found. Run esports sync first.')
        return
    }

    if (unassignedSummoners.length === 0) {
        console.log('[Assign] No unassigned summoners found. Run leaderboard update first.')
        return
    }

    console.log(`[Assign] ${allPlayers.length} players, ${unassignedSummoners.length} unassigned summoners`)

    const toAssign = Math.min(unassignedSummoners.length, allPlayers.length * 2)
    let assigned = 0

    for (let i = 0; i < toAssign; i++) {
        const summoner = unassignedSummoners[i]
        const player = allPlayers[Math.floor(Math.random() * allPlayers.length)]

        try {
            await db.update(summoners)
                .set({ playerId: player.id })
                .where(eq(summoners.id, summoner.id))
            assigned++
        } catch (err: any) {
            console.error(`[Assign] Error assigning ${summoner.gameName}: ${err.message}`)
        }
    }

    console.log(`[Assign] Assigned ${assigned} summoners to random players`)

    const stats = await db.select({
        total: sql<number>`count(*)`,
        withPlayer: sql<number>`count(${summoners.playerId})`,
    }).from(summoners)

    console.log(`[Assign] Summoners total: ${stats[0].total}, with player: ${stats[0].withPlayer}`)
}

assignSummonersToPlayers()
    .then(() => process.exit(0))
    .catch((err) => { console.error(err); process.exit(1) })
