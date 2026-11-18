import postgres from 'postgres'

// Run once before the schema that adds match_info_match_puuid_idx is pushed: the old
// key could not see untracked participants (summoner_id NULL), so every job retry wrote
// them again, and push cannot build a unique index over those copies. Keeps the lowest
// id of each (summoners_match_list_id, puuid) and reports the rest. Bots are skipped: they
// all share the puuid 'BOT', several per game, and are not copies. Nothing is deleted
// without --apply. The printed commands remove the Mongo timelines of the deleted rows.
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
    const ids = duplicates.map((row) => row.id)

    console.log(`[dedupe-match-info] ${ids.length} duplicate rows${APPLY ? '' : ' (dry run, pass --apply to delete)'}`)

    for (let index = 0; index < ids.length; index += CHUNK) {
        const chunk = ids.slice(index, index + CHUNK)
        console.log(`db.match_timeline_events.deleteMany({ match_info_id: { $in: [${chunk.join(',')}] } })`)
        if (APPLY) await sql`delete from summoners_match_info where id in ${sql(chunk)}`
    }

    if (APPLY) console.log(`[dedupe-match-info] deleted ${ids.length} rows`)
} catch (error) {
    console.error('[dedupe-match-info] failed:', error instanceof Error ? error.message : String(error))
    process.exit(1)
} finally {
    await sql.end()
}
