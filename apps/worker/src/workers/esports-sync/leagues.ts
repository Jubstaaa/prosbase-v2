import { db, leagues } from '@prosbase/db'
import { slugify } from '@prosbase/types'
import { z } from 'zod'
import { cargoExportAll, cargoText, cargoValue } from '../../cargo.ts'
import { createLogger } from '../../logger.ts'
import { getRegionCode } from './codes.ts'

const log = createLogger('esports-sync-leagues')

// Cargo names the column after the field with its underscore turned into a space.
const leagueRow = z.object({
    League: cargoText.pipe(z.string()),
    'League Short': cargoText,
    Region: cargoText,
    Level: cargoText,
    IsOfficial: cargoValue,
})

export async function runLeagueSync() {
    log.debug('Start')
    const leagueRows = await cargoExportAll(
        {
            tables: 'Leagues',
            fields: '_pageID,League,League_Short,Region,Level,IsOfficial',
        },
        leagueRow,
    )

    let synced = 0
    for (const l of leagueRows) {
        try {
            const name = l.League
            const short = l['League Short'] || null
            const region = l.Region || null
            const level = l.Level || null
            const isOfficial = !!l.IsOfficial
            await db
                .insert(leagues)
                .values({
                    name,
                    shortName: short,
                    slug: slugify(short || name),
                    regionCode: getRegionCode(region),
                    level,
                    isOfficial,
                })
                .onConflictDoUpdate({
                    target: leagues.name,
                    set: {
                        shortName: short,
                        slug: slugify(short || name),
                        regionCode: getRegionCode(region),
                        level,
                        isOfficial,
                        updatedAt: new Date(),
                    },
                })
            synced++
        } catch (err) {
            log.error({ err, league: l.League }, `League "${l.League}" failed`)
        }
    }

    log.info({ synced }, `${synced} leagues synced`)
}
