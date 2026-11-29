import { leagues } from '@prosbase/db'
import { slugify } from '@prosbase/shared/slug'
import { z } from 'zod'

import { fromExcluded, insertChunked } from '../../runtime/insert-chunked.ts'
import { createLogger } from '../../runtime/logger.ts'
import { cargoText } from '../cargo.ts'
import { getRegionCode } from './codes.ts'
import { defaultSyncDeps, type EsportsSyncDeps } from './sync-deps.ts'

const log = createLogger('esports-sync-leagues')

const cargoFlag = z
    .union([z.string(), z.number(), z.boolean()])
    .nullish()
    .transform(
        value =>
            value === true ||
            value === 1 ||
            ['1', 'yes'].includes(
                String(value ?? '')
                    .trim()
                    .toLowerCase()
            )
    )

const leagueRow = z.object({
    'IsOfficial': cargoFlag,
    'League': cargoText.pipe(z.string()),
    'League Short': cargoText,
    'Level': cargoText,
    'Region': cargoText,
})

export async function runLeagueSync(deps: Partial<EsportsSyncDeps> = {}) {
    const { cargoExportAll, db } = { ...defaultSyncDeps, ...deps }
    log.debug('Start')
    const leagueRows = await cargoExportAll(
        {
            fields: '_pageID,League,League_Short,Region,Level,IsOfficial',
            tables: 'Leagues',
        },
        leagueRow
    )

    const rows = new Map<string, typeof leagues.$inferInsert>()
    for (const l of leagueRows) {
        const name = l.League
        const short = l['League Short'] || null
        rows.set(name, {
            isOfficial: l.IsOfficial,
            level: l.Level || null,
            name,
            regionCode: getRegionCode(l.Region || null),
            shortName: short,
            slug: slugify(short || name),
        })
    }

    const saved = await insertChunked({
        identify: row => ({ league: row.name }),
        insert: batch =>
            db
                .insert(leagues)
                .values(batch)
                .onConflictDoUpdate({
                    set: {
                        ...fromExcluded({
                            isOfficial: leagues.isOfficial,
                            level: leagues.level,
                            regionCode: leagues.regionCode,
                            shortName: leagues.shortName,
                            slug: leagues.slug,
                        }),
                        updatedAt: new Date(),
                    },
                    target: leagues.name,
                }),
        log,
        rows: [...rows.values()],
        what: 'Leagues',
    })

    const synced = saved.length
    log.info({ synced }, `${synced} leagues synced`)
}
