import { db, leagues, teamLeagues } from '@prosbase/db'
import { cargoExportAll } from '../../cargo.ts'
import { insertChunked } from './insert-chunked.ts'
import { loadTeamIdLookup, logUnresolvedTeams } from './team-lookup.ts'
import { normalizeWikiKey } from './wiki-text.ts'

async function loadLeagueNameToIdMap() {
    const rows = await db.select({ id: leagues.id, name: leagues.name }).from(leagues)
    const map = new Map<string, number>()
    for (const row of rows) map.set(row.name, row.id)
    return map
}

export async function runTeamLeagueSync() {
    console.log('[Sync:TeamLeagues] START')
    const leagueNameToId = await loadLeagueNameToIdMap()
    const teamIdLookup = await loadTeamIdLookup()
    const rosterRows = await cargoExportAll({
        tables: 'TournamentRosters,Tournaments',
        fields: 'TournamentRosters.Team=Team,Tournaments.League=League',
        joinOn: 'TournamentRosters.OverviewPage=Tournaments.OverviewPage',
    })

    const pairs = new Map<string, { teamId: number; leagueId: number }>()
    const unresolvedTeams = new Map<string, number>()
    for (const r of rosterRows) {
        if (!r.Team || !r.League) continue
        const teamKey = normalizeWikiKey(r.Team)
        const teamId = teamIdLookup.get(teamKey)
        if (!teamId) unresolvedTeams.set(teamKey, (unresolvedTeams.get(teamKey) ?? 0) + 1)
        const leagueId = leagueNameToId.get(r.League)
        if (!teamId || !leagueId) continue

        pairs.set(`${teamId}-${leagueId}`, { teamId, leagueId })
    }

    const linkedCount = await insertChunked('Sync:TeamLeagues', [...pairs.values()], (batch) =>
        db.insert(teamLeagues).values(batch).onConflictDoNothing(),
    )

    logUnresolvedTeams('Sync:TeamLeagues', unresolvedTeams)
    console.log(`[Sync:TeamLeagues] ${linkedCount} team-league relationships synced`)
}
