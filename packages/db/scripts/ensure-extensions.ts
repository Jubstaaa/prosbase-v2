import postgres from 'postgres'

// Runs before `drizzle-kit push`. The trigram GIN indexes declared in the schema
// depend on the gin_trgm_ops operator class, so pg_trgm has to exist before push
// tries to create them. Extensions are not part of the Drizzle schema, so push
// can never install this itself.
const EXTENSIONS = ['pg_trgm']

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
} catch (error) {
    console.error('[ensure-extensions] failed:', error instanceof Error ? error.message : String(error))
    process.exit(1)
} finally {
    await sql.end()
}
