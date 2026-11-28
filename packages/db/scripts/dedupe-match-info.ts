import { chunk } from 'es-toolkit'
import postgres from 'postgres'

const APPLY = process.argv.includes('--apply')
const CHUNK = 1000

const DATABASE_URL = process.env.DATABASE_URL

if (!DATABASE_URL) {
    console.error('[dedupe-match-info] DATABASE_URL is not set')
    process.exit(1)
}

const sql = postgres(DATABASE_URL, { max: 1 })

try {
    const duplicates = await sql<{ id: number }[]>`
        select id from (
            select id, row_number() over (partition by summoners_match_list_id, puuid order by id) as position
            from summoners_match_info
            where summoners_match_list_id is not null and puuid is not null and puuid <> 'BOT'
        ) ranked
        where position > 1
        order by id
    `
    const ids = duplicates.map(row => row.id)

    console.log(
        `[dedupe-match-info] ${ids.length} duplicate rows${APPLY ? '' : ' (dry run, pass --apply to delete)'}`
    )

    for (const group of chunk(ids, CHUNK)) {
        console.log(
            `db.match_timeline_events.deleteMany({ match_info_id: { $in: [${group.join(',')}] } })`
        )
        if (APPLY)
            await sql`delete from summoners_match_info where id in ${sql(group)}`
    }

    if (APPLY) console.log(`[dedupe-match-info] deleted ${ids.length} rows`)
} catch (error) {
    console.error(
        '[dedupe-match-info] failed:',
        error instanceof Error ? error.message : String(error)
    )
    process.exit(1)
} finally {
    await sql.end()
}
