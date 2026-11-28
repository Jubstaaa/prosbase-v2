import type { Database } from '@prosbase/db'

import { leagues, teamLeagues } from '@prosbase/db'
import { z } from 'zod'

import { insertChunked } from '../../runtime/insert-chunked.ts'
import { createLogger } from '../../runtime/logger.ts'
import { cargoText } from '../cargo.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'
import { loadTeamIdLookup, logUnresolvedTeams } from './team-lookup.ts'
import { normalizeWikiKey } from './wiki-text.ts'

const log = createLogger('esports-sync-team-leagues')

const rosterRow = z.object({ League: cargoText, Team: cargoText })

export async function runTeamLeagueSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { cargoExportAll, db } = { ...defaultSyncDeps, ...deps }
    log.debug('Start')
    const leagueNameToId = await loadLeagueNameToIdMap(db)
    const teamIdLookup = await loadTeamIdLookup({ cargoExportAll, db })
    const rosterRows = await cargoExportAll(
        {
            fields: 'TournamentRosters.Team=Team,Tournaments.League=League',
            joinOn: 'TournamentRosters.OverviewPage=Tournaments.OverviewPage',
            tables: 'TournamentRosters,Tournaments',
        },
        rosterRow
    )

    const pairs = new Map<string, { leagueId: number; teamId: number }>()
    const unresolvedTeams = new Map<string, number>()
    for (const r of rosterRows) {
        if (!r.Team || !r.League) continue
        const teamKey = normalizeWikiKey(r.Team)
        const teamId = teamIdLookup.get(teamKey)
        if (!teamId)
            unresolvedTeams.set(
                teamKey,
                (unresolvedTeams.get(teamKey) ?? 0) + 1
            )
        const leagueId = leagueNameToId.get(r.League)
        if (!teamId || !leagueId) continue

        pairs.set(`${teamId}-${leagueId}`, { leagueId, teamId })
    }

    const linked = await insertChunked({
        identify: ({ leagueId, teamId }) => ({ leagueId, teamId }),
        insert: batch =>
            db.insert(teamLeagues).values(batch).onConflictDoNothing(),
        log,
        rows: [...pairs.values()],
        what: 'Team leagues',
    })
    const linkedCount = linked.length

    logUnresolvedTeams(log, unresolvedTeams)
    log.info(
        { synced: linkedCount },
        `${linkedCount} team-league relationships synced`
    )
}

async function loadLeagueNameToIdMap(db: Database) {
    const rows = await db
        .select({ id: leagues.id, name: leagues.name })
        .from(leagues)
    const map = new Map<string, number>()
    for (const row of rows) map.set(row.name, row.id)
    return map
}
