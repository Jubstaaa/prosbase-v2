import { teams } from '@prosbase/db'
import type { Logger } from '@prosbase/shared/logger'
import { z } from 'zod'
import { cargoValue } from '../cargo.ts'
import { createLogger } from '../../runtime/logger.ts'
import type { EsportsSyncDeps } from './sync-deps.ts'
import { normalizeWikiKey } from './wiki-text.ts'

const log = createLogger('esports-sync')

const teamPageRow = z.object({ _pageID: cargoValue, OverviewPage: cargoValue })

// Players.Team and TournamentRosters.Team hold the team's wiki page name, which differs
// from its display name when the wiki disambiguates ("LYON (2024 American Team)" vs "LYON").
// Page names win; display names stay as the fallback so a failed Cargo fetch degrades to
// matching on display names instead of unlinking every player.
export function buildTeamIdLookup(dbTeams: { id: number; name: string }[], cargoTeams: z.infer<typeof teamPageRow>[]) {
    const map = new Map<string, number>()
    for (const row of dbTeams) map.set(normalizeWikiKey(row.name), row.id)
    for (const row of cargoTeams) {
        const id = Number(row._pageID)
        const pageName = normalizeWikiKey(row.OverviewPage)
        if (id && pageName) map.set(pageName, id)
    }
    return map
}

export async function loadTeamIdLookup({ db, cargoExportAll }: Pick<EsportsSyncDeps, 'db' | 'cargoExportAll'>) {
    const dbTeams = await db.select({ id: teams.id, name: teams.name }).from(teams)

    try {
        return buildTeamIdLookup(dbTeams, await cargoExportAll({ tables: 'Teams', fields: '_pageID,OverviewPage' }, teamPageRow))
    } catch (error) {
        log.warn({ err: error }, 'Team page names unavailable, falling back to display names')
        return buildTeamIdLookup(dbTeams, [])
    }
}

export function logUnresolvedTeams(syncLog: Logger, unresolved: Map<string, number>) {
    if (unresolved.size === 0) return
    const top = [...unresolved.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
    syncLog.warn(
        { unresolved: unresolved.size },
        `${unresolved.size} team names did not resolve: ${top.map(([name, n]) => `${name} (${n})`).join(', ')}`,
    )
}
