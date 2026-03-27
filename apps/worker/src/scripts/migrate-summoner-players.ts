import { db, summoners, players } from '@prosbase/db'
import { eq, inArray } from 'drizzle-orm'
import { readFileSync } from 'fs'

const CSV_PATH = '/tmp/summoner_players.csv'

function parseCSV(content: string) {
    const lines = content.trim().split('\n').slice(1) // skip header
    return lines.map(line => {
        const [puuid, leaguepedia_id, real_name, roster_name] = line.split(',')
        return {
            puuid: puuid?.trim(),
            leaguepedia_id: leaguepedia_id ? Number(leaguepedia_id.trim()) : null,
            real_name: real_name?.trim() || null,
            roster_name: roster_name?.trim() || null,
        }
    }).filter(r => r.puuid && r.puuid !== 'puuid')
}

async function main() {
    console.log('[Migrate] Reading CSV...')
    const rows = parseCSV(readFileSync(CSV_PATH, 'utf-8'))
    console.log(`[Migrate] ${rows.length} summoner-player pairs loaded`)

    const lpIds = [...new Set(rows.filter(r => r.leaguepedia_id).map(r => r.leaguepedia_id as number))]
    const existingPlayers = await db
        .select({ id: players.id, realName: players.realName, rosterName: players.rosterName })
        .from(players)
        .where(inArray(players.id, lpIds))

    const playerById = new Map(existingPlayers.map(p => [p.id, p.id]))
    console.log(`[Migrate] ${existingPlayers.length} players found in new DB by leaguepedia_id`)

    const allPlayers = await db.select({ id: players.id, realName: players.realName, rosterName: players.rosterName }).from(players)
    const playerByRealName = new Map(allPlayers.filter(p => p.realName).map(p => [p.realName!.toLowerCase(), p.id]))
    const playerByRosterName = new Map(allPlayers.filter(p => p.rosterName).map(p => [p.rosterName.toLowerCase(), p.id]))

    let matched = 0, fallback = 0, notFound = 0

    for (const row of rows) {
        let newPlayerId: number | null = null

        if (row.leaguepedia_id && playerById.has(row.leaguepedia_id)) {
            newPlayerId = row.leaguepedia_id
        } else if (row.real_name) {
            newPlayerId = playerByRealName.get(row.real_name.toLowerCase()) ?? null
            if (newPlayerId) fallback++
        }
        if (!newPlayerId && row.roster_name) {
            newPlayerId = playerByRosterName.get(row.roster_name.toLowerCase()) ?? null
            if (newPlayerId) fallback++
        }

        if (!newPlayerId) { notFound++; continue }

        try {
            await db.update(summoners).set({ playerId: newPlayerId }).where(eq(summoners.id, row.puuid))
            matched++
        } catch {}
    }

    console.log(`[Migrate] Done — ${matched} matched (${fallback} via name fallback), ${notFound} not found`)
    process.exit(0)
}

main().catch(err => { console.error(err); process.exit(1) })
