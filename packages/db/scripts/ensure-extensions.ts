import postgres, { type Sql } from 'postgres'

// Runs before `drizzle-kit push`. The trigram GIN indexes declared in the schema
// depend on the gin_trgm_ops operator class, so pg_trgm has to exist before push
// tries to create them. Extensions are not part of the Drizzle schema, so push
// can never install this itself.
const EXTENSIONS = ['pg_trgm']
const SEARCH_SIMILARITY_THRESHOLD = 0.2

export async function ensureExtensions(sql: Sql, log: (line: string) => void = console.log) {
    for (const extension of EXTENSIONS) {
        const available = await sql`select 1 from pg_available_extensions where name = ${extension}`
        if (available.length === 0) {
            throw new Error(`extension "${extension}" is not available on this server`)
        }
        await sql.unsafe(`create extension if not exists "${extension}"`)
        log(`[ensure-extensions] ${extension} ready`)
    }

    // Search matches with the `%` operator because that is what the trigram GIN indexes can
    // serve; `%` reads its cut-off from this setting, and the default of 0.3 is too strict for
    // short names. A database-level setting only reaches sessions opened after it is set.
    const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`
    await sql.unsafe(`alter database "${name.replaceAll('"', '""')}" set pg_trgm.similarity_threshold = ${SEARCH_SIMILARITY_THRESHOLD}`)
    log(`[ensure-extensions] pg_trgm.similarity_threshold = ${SEARCH_SIMILARITY_THRESHOLD}`)

    // At the default 10% this 12M-row table was analyzed about every three weeks, so a new
    // patch was never in the statistics: the planner estimated one row for it and walked the
    // whole patch for a single player's pro builds (1 s; 12 ms once analyzed).
    // This runs before push, so on an empty database the table does not exist yet; db:setup's
    // second pass, or the next deploy, applies it once push has created the table.
    const [{ exists }] = await sql<[{ exists: boolean }]>`select to_regclass('summoners_match_info') is not null as exists`
    if (exists) {
        await sql`alter table summoners_match_info set (autovacuum_analyze_scale_factor = 0.005)`
        log('[ensure-extensions] summoners_match_info analyzes every 0.5% of changes')
    } else {
        log('[ensure-extensions] summoners_match_info not created yet; its analyze setting waits for the next run')
    }
}

// duplicate_object: "create extension if not exists" answers it on every run after the first.
const ALREADY_EXISTS = '42710'

interface Notice {
    severity?: string
    code?: string
    message?: string
    detail?: string
    hint?: string
}

interface NoticeOutput {
    info: (line: string) => void
    error: (line: string) => void
}

// Postgres severities that are informational; anything else (WARNING) goes to stderr.
const INFO_SEVERITIES = new Set(['DEBUG', 'LOG', 'INFO', 'NOTICE'])

// postgres.js prints each notice as a multi-line object by default. The expected one is dropped
// so db:setup and deploy logs stay readable; anything else still shows, on one line.
export function logNotice(notice: Notice, out: NoticeOutput = { info: console.log, error: console.error }) {
    if (notice.severity === 'NOTICE' && notice.code === ALREADY_EXISTS) return
    const extra = [notice.detail && `detail: ${notice.detail}`, notice.hint && `hint: ${notice.hint}`].filter(Boolean).join('; ')
    const line = `[ensure-extensions] ${notice.severity} ${notice.code}: ${notice.message}${extra ? ` (${extra})` : ''}`
    if (INFO_SEVERITIES.has(notice.severity ?? '')) out.info(line)
    else out.error(line)
}

if (import.meta.main) {
    const DATABASE_URL = process.env.DATABASE_URL

    if (!DATABASE_URL) {
        console.error('[ensure-extensions] DATABASE_URL is not set')
        process.exit(1)
    }

    const sql = postgres(DATABASE_URL, { max: 1, onnotice: (notice) => logNotice(notice) })

    try {
        await ensureExtensions(sql)
    } catch (error) {
        console.error('[ensure-extensions] failed:', error instanceof Error ? error.message : String(error))
        process.exitCode = 1
    } finally {
        await sql.end()
    }
}
