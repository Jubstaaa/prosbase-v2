import { db, summoners, players } from '@prosbase/db'
import { eq, inArray, sql } from 'drizzle-orm'
import mysql from 'mysql2/promise'

const OLD_DB = {
    host: process.env.OLD_DB_HOST,
    user: process.env.OLD_DB_USER,
    password: process.env.OLD_DB_PASSWORD,
    database: process.env.OLD_DB_NAME ?? 'prosbase',
}

async function main() {
    if (!OLD_DB.host || !OLD_DB.user || !OLD_DB.password) {
        throw new Error('OLD_DB_HOST, OLD_DB_USER, and OLD_DB_PASSWORD must be set')
    }

    console.log('[Migrate] Connecting to old MySQL DB...')
    const conn = await mysql.createConnection(OLD_DB)

    const [rows] = await conn.execute<any[]>(`
        SELECT
            s.puuid,
            p.leaguepedia_id,
            p.real_name,
            p.roster_name
        FROM summoners s
        JOIN players p ON s.player_id = p.id
        WHERE s.player_id IS NOT NULL
          AND s.puuid IS NOT NULL
          AND s.puuid != ''
    `)
    await conn.end()
    console.log(`[Migrate] Fetched ${rows.length} summoner-player pairs from old DB`)

    const withLpId = rows.filter((r: any) => r.leaguepedia_id)
    const withoutLpId = rows.filter((r: any) => !r.leaguepedia_id)
    console.log(`[Migrate] ${withLpId.length} with leaguepedia_id, ${withoutLpId.length} without`)

    // Build leaguepedia_id -> new player id map (they're the same)
    const lpIds = [...new Set(withLpId.map((r: any) => r.leaguepedia_id as number))]
    const existingPlayers = await db
        .select({ id: players.id, realName: players.realName, rosterName: players.rosterName })
        .from(players)
        .where(inArray(players.id, lpIds))

    const playerById = new Map(existingPlayers.map(p => [p.id, p]))
    console.log(`[Migrate] Found ${existingPlayers.length} matching players in new DB by leaguepedia_id`)

    // Also build name lookup for fallback
    const allPlayers = await db.select({ id: players.id, realName: players.realName, rosterName: players.rosterName }).from(players)
    const playerByRealName = new Map(allPlayers.filter(p => p.realName).map(p => [p.realName!.toLowerCase(), p.id]))
    const playerByRosterName = new Map(allPlayers.filter(p => p.rosterName).map(p => [p.rosterName.toLowerCase(), p.id]))

    let matched = 0
    let fallbackMatched = 0
    let notFound = 0

    for (const row of rows) {
        const puuid = row.puuid as string
        let newPlayerId: number | null = null

        if (row.leaguepedia_id && playerById.has(row.leaguepedia_id)) {
            newPlayerId = row.leaguepedia_id
        } else if (row.real_name) {
            const found = playerByRealName.get(row.real_name.toLowerCase())
            if (found) { newPlayerId = found; fallbackMatched++ }
        } else if (row.roster_name) {
            const found = playerByRosterName.get(row.roster_name.toLowerCase())
            if (found) { newPlayerId = found; fallbackMatched++ }
        }

        if (!newPlayerId) { notFound++; continue }

        try {
            await db.update(summoners).set({ playerId: newPlayerId }).where(eq(summoners.id, puuid))
            matched++
        } catch {}
    }

    console.log(`[Migrate] Done — ${matched} matched (${fallbackMatched} via name fallback), ${notFound} not found`)
    process.exit(0)
}

main().catch(err => { console.error(err); process.exit(1) })
