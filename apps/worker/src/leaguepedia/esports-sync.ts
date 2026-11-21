import { createLogger } from '../runtime/logger.ts'
import { startGuardedLoop } from '../runtime/loop.ts'
import { runLeagueSync } from './esports-sync/leagues.ts'
import { runPlayerSync } from './esports-sync/players.ts'
import { runTeamLeagueSync } from './esports-sync/team-leagues.ts'
import { runTeamSync } from './esports-sync/teams.ts'

export { insertChunked } from './esports-sync/insert-chunked.ts'
export { buildPlayerHandleCounts, buildPlayerPhotoMap, resolvePlayerPhoto } from './esports-sync/player-photos.ts'
export { assignPlayerSlugs } from './esports-sync/player-slugs.ts'
export { buildTeamIdLookup } from './esports-sync/team-lookup.ts'
export { buildSocialLink, decodeHtmlEntities, wikiImageUrl } from './esports-sync/wiki-text.ts'
export { selectWomenLeaguePlayerIds } from './esports-sync/women-league.ts'

const log = createLogger('esports-sync')

export interface EsportsSyncStep {
    name: string
    run: () => Promise<unknown>
}

// Team-leagues and players resolve wiki team names to the team rows, so they must run after
// the teams sync has stored them. On an empty database the teams sync takes several minutes;
// separate loops on fixed delays ran players first and left nearly every player without a team.
const SYNC_STEPS: EsportsSyncStep[] = [
    { name: 'leagues', run: runLeagueSync },
    { name: 'teams', run: runTeamSync },
    { name: 'team-leagues', run: runTeamLeagueSync },
    { name: 'players', run: runPlayerSync },
]

// A failed step does not stop the later ones: on a daily run they still work against the rows
// the previous sync stored, as the independent loops did before.
export async function runEsportsSync(steps: EsportsSyncStep[] = SYNC_STEPS) {
    const failed: string[] = []
    for (const step of steps) {
        try {
            await step.run()
        } catch (error) {
            failed.push(step.name)
            log.error({ err: error, step: step.name }, `${step.name} sync failed`)
        }
    }
    if (failed.length > 0) throw new Error(`Esports sync steps failed: ${failed.join(', ')}`)
}

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000
const STARTUP_DELAY_MS = 5_000

export function startEsportsSyncLoop(steps: EsportsSyncStep[] = SYNC_STEPS) {
    return startGuardedLoop({
        name: 'esports-sync',
        intervalMs: SYNC_INTERVAL_MS,
        startupDelayMs: STARTUP_DELAY_MS,
        run: () => runEsportsSync(steps),
    })
}
