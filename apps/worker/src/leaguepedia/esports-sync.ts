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

export async function runEsportsSync() {
    await runLeagueSync()
    await runTeamSync()
    await runTeamLeagueSync()
    await runPlayerSync()
}

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000

// Staggered starts keep the four syncs from opening on the wiki at the same moment.
const SYNC_LOOPS = [
    { name: 'leagues', startupDelayMs: 5_000, run: runLeagueSync },
    { name: 'teams', startupDelayMs: 20_000, run: runTeamSync },
    { name: 'team-leagues', startupDelayMs: 35_000, run: runTeamLeagueSync },
    { name: 'players', startupDelayMs: 50_000, run: runPlayerSync },
]

export function startEsportsSyncLoop() {
    const loops = SYNC_LOOPS.map(({ name, startupDelayMs, run }) =>
        startGuardedLoop({
            name: `esports-sync-${name}`,
            intervalMs: SYNC_INTERVAL_MS,
            startupDelayMs,
            run,
        }),
    )

    return {
        async stop() {
            await Promise.all(loops.map((loop) => loop.stop()))
        },
    }
}
