import { leagues } from '@prosbase/db'
import { slugify } from '@prosbase/shared'
import { z } from 'zod'
import { cargoText } from '../cargo.ts'
import { createLogger } from '../../runtime/logger.ts'
import { getRegionCode } from './codes.ts'
import { fromExcluded, insertChunked } from '../../runtime/insert-chunked.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'

const log = createLogger('esports-sync-leagues')

// Cargo answers "Yes"/"No" for this flag (older exports gave 1/0), so plain truthiness
// would read "No" as official.
const cargoFlag = z
    .union([z.string(), z.number(), z.boolean()])
    .nullish()
    .transform(
        (value) =>
            value === true ||
            value === 1 ||
            ['yes', '1'].includes(
                String(value ?? '')
                    .trim()
                    .toLowerCase(),
            ),
    )

// Cargo names the column after the field with its underscore turned into a space.
const leagueRow = z.object({
    League: cargoText.pipe(z.string()),
    'League Short': cargoText,
    Region: cargoText,
    Level: cargoText,
    IsOfficial: cargoFlag,
})

export async function runLeagueSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { db, cargoExportAll } = { ...defaultSyncDeps, ...deps }
    log.debug('Start')
    const leagueRows = await cargoExportAll(
        {
            tables: 'Leagues',
            fields: '_pageID,League,League_Short,Region,Level,IsOfficial',
        },
        leagueRow,
    )

    // Keyed by name, the conflict target: one statement cannot upsert a row twice, and the
    // last Cargo row for a name is the one that wins.
    const rows = new Map<string, typeof leagues.$inferInsert>()
    for (const l of leagueRows) {
        const name = l.League
        const short = l['League Short'] || null
        rows.set(name, {
            name,
            shortName: short,
            slug: slugify(short || name),
            regionCode: getRegionCode(l.Region || null),
            level: l.Level || null,
            isOfficial: l.IsOfficial,
        })
    }

    const saved = await insertChunked({
        log,
        what: 'Leagues',
        identify: (row) => ({ league: row.name }),
        rows: [...rows.values()],
        insert: (batch) =>
            db
                .insert(leagues)
                .values(batch)
                .onConflictDoUpdate({
                    target: leagues.name,
                    set: {
                        ...fromExcluded({
                            shortName: leagues.shortName,
                            slug: leagues.slug,
                            regionCode: leagues.regionCode,
                            level: leagues.level,
                            isOfficial: leagues.isOfficial,
                        }),
                        updatedAt: new Date(),
                    },
                }),
    })

    const synced = saved.length
    log.info({ synced }, `${synced} leagues synced`)
}
