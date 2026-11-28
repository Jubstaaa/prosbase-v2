import postgres, { type Sql } from 'postgres'

const EXTENSIONS = ['pg_trgm']
const SEARCH_SIMILARITY_THRESHOLD = 0.2

export async function ensureExtensions(
    sql: Sql,
    log: (line: string) => void = console.log
) {
    for (const extension of EXTENSIONS) {
        const available =
            await sql`select 1 from pg_available_extensions where name = ${extension}`
        if (available.length === 0) {
            throw new Error(
                `extension "${extension}" is not available on this server`
            )
        }
        await sql.unsafe(`create extension if not exists "${extension}"`)
        log(`[ensure-extensions] ${extension} ready`)
    }

    const [{ name }] = await sql<
        [{ name: string }]
    >`select current_database() as name`
    await sql.unsafe(
        `alter database "${name.replaceAll('"', '""')}" set pg_trgm.similarity_threshold = ${SEARCH_SIMILARITY_THRESHOLD}`
    )
    log(
        `[ensure-extensions] pg_trgm.similarity_threshold = ${SEARCH_SIMILARITY_THRESHOLD}`
    )

    const [{ exists }] = await sql<
        [{ exists: boolean }]
    >`select to_regclass('summoners_match_info') is not null as exists`
    if (exists) {
        await sql`alter table summoners_match_info set (autovacuum_analyze_scale_factor = 0.005)`
        log(
            '[ensure-extensions] summoners_match_info analyzes every 0.5% of changes'
        )
    } else {
        log(
            '[ensure-extensions] summoners_match_info not created yet; its analyze setting waits for the next run'
        )
    }
}

const ALREADY_EXISTS = '42710'

interface Notice {
    code?: string
    detail?: string
    hint?: string
    message?: string
    severity?: string
}

interface NoticeOutput {
    error: (line: string) => void
    info: (line: string) => void
}

const INFO_SEVERITIES = new Set(['DEBUG', 'INFO', 'LOG', 'NOTICE'])

export function logNotice(
    notice: Notice,
    out: NoticeOutput = { error: console.error, info: console.log }
) {
    if (notice.severity === 'NOTICE' && notice.code === ALREADY_EXISTS) return
    const extra = [
        notice.detail && `detail: ${notice.detail}`,
        notice.hint && `hint: ${notice.hint}`,
    ]
        .filter(Boolean)
        .join('; ')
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

    const sql = postgres(DATABASE_URL, {
        max: 1,
        onnotice: notice => {
            logNotice(notice)
        },
    })

    try {
        await ensureExtensions(sql)
    } catch (error) {
        console.error(
            '[ensure-extensions] failed:',
            error instanceof Error ? error.message : String(error)
        )
        process.exitCode = 1
    } finally {
        await sql.end()
    }
}
