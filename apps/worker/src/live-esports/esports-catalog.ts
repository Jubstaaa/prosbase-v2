import {
    ESPORTS_KEYS,
    TRACKED_LEAGUES,
    fetchTournaments as defaultFetchTournaments,
    normalizeTournaments,
    writeJson,
} from '@prosbase/lolesports'
import type { JsonStore } from '@prosbase/lolesports'
import type { EsportsLeagueTournaments } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'

// Named like the loop that runs it, so the loop's failures and these lines share a module.
const log = createLogger('esports-catalog')

const CATALOG_TTL_S = 7 * 24 * 60 * 60

interface CatalogDeps {
    fetchTournaments: typeof defaultFetchTournaments
}

export async function pollCatalog(store: JsonStore, { fetchTournaments = defaultFetchTournaments }: Partial<CatalogDeps> = {}) {
    const results = await Promise.all(
        TRACKED_LEAGUES.map(async (league) => {
            const res = await fetchTournaments(league.id)
            return res.status === 'ok' ? normalizeTournaments(res.data, league.slug) : null
        }),
    )
    const catalog = results.filter((entry): entry is EsportsLeagueTournaments => entry !== null && entry.tournaments.length > 0)
    // A partial answer would hide the missing leagues' tournaments for a week.
    if (catalog.length < TRACKED_LEAGUES.length / 2) {
        log.warn(`Only ${catalog.length}/${TRACKED_LEAGUES.length} leagues answered, keeping last good data`)
        return
    }
    await writeJson(store, ESPORTS_KEYS.catalog, catalog, CATALOG_TTL_S)
    log.info(`${catalog.length} leagues`)
}
