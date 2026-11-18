import postgres from 'postgres'

// Runs before `drizzle-kit push`. The trigram GIN indexes declared in the schema
// depend on the gin_trgm_ops operator class, so pg_trgm has to exist before push
// tries to create them. Extensions are not part of the Drizzle schema, so push
// can never install this itself.
const EXTENSIONS = ['pg_trgm']
const SEARCH_SIMILARITY_THRESHOLD = 0.2

const DATABASE_URL = process.env.DATABASE_URL

if (!DATABASE_URL) {
    console.error('[ensure-extensions] DATABASE_URL is not set')
    process.exit(1)
}

const sql = postgres(DATABASE_URL, { max: 1 })

try {
    for (const extension of EXTENSIONS) {
        await sql`select 1 from pg_available_extensions where name = ${extension}`.then((rows) => {
            if (rows.length === 0) {
                throw new Error(`extension "${extension}" is not available on this server`)
            }
        })
        await sql.unsafe(`create extension if not exists "${extension}"`)
        console.log(`[ensure-extensions] ${extension} ready`)
    }

    // Search matches with the `%` operator because that is what the trigram GIN indexes can
    // serve; `%` reads its cut-off from this setting, and the default of 0.3 is too strict for
    // short names. A database-level setting only reaches sessions opened after it is set.
    const [{ name }] = await sql<{ name: string }[]>`select current_database() as name`
    await sql.unsafe(`alter database "${name.replaceAll('"', '""')}" set pg_trgm.similarity_threshold = ${SEARCH_SIMILARITY_THRESHOLD}`)
    console.log(`[ensure-extensions] pg_trgm.similarity_threshold = ${SEARCH_SIMILARITY_THRESHOLD}`)
} catch (error) {
    console.error('[ensure-extensions] failed:', error instanceof Error ? error.message : String(error))
    process.exit(1)
} finally {
    await sql.end()
}
