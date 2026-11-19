import { db, leagues } from '@prosbase/db'
import { slugify } from '@prosbase/types'
import { cargoExportAll } from '../../cargo.ts'
import { getRegionCode } from './codes.ts'

export async function runLeagueSync() {
    console.log('[Sync:Leagues] START')
    const leagueRows = await cargoExportAll({
        tables: 'Leagues',
        fields: '_pageID,League,League_Short,Region,Level,IsOfficial',
    })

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
        } catch (err: any) {
            console.error(`[Sync:Leagues] League error "${l.League}":`, err.message?.substring(0, 100))
        }
    }

    console.log(`[Sync:Leagues] ${synced} leagues synced`)
}
