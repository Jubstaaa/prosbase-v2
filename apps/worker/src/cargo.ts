import { createLogger } from './logger.ts'

const log = createLogger('cargo')

const WIKI_BASE = 'https://lol.fandom.com'
const USER_AGENT = 'ProsbaseV2/1.0 (esports-stats-platform; github.com/prosbase)'
const REQUEST_SPACING_MS = 3000
const REQUEST_TIMEOUT_MS = 60_000
const MAX_ATTEMPTS = 5
const PAGE_LIMIT = 5000

// Cargo answers with one object per row, keyed by the requested field aliases.
export type CargoRow = Record<string, unknown>

export interface CargoQuery {
    tables: string
    fields: string
    where?: string
    joinOn?: string
    orderBy?: string
}

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

let lastRequest: Promise<unknown> = Promise.resolve()

// Every wiki request of this process waits its turn here. The sync loops run side by
// side, and a delay each of them kept on its own let their requests land together.
export function wikiFetch(path: string): Promise<Response> {
    const request = lastRequest.then(async () => {
        await sleep(REQUEST_SPACING_MS)
        return fetch(`${WIKI_BASE}${path}`, {
            headers: { 'User-Agent': USER_AGENT },
            redirect: 'follow',
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
    })
    // The caller handles this request's failure; the queue only waits for it to settle, so
    // one failed request does not fail every request queued behind it.
    lastRequest = request.catch(() => undefined)
    return request
}

// Warn, not error: the attempt is retried, and only running out of attempts fails the sync.
function logResponse(label: string, path: string, res: Response, body: string) {
    const preview = body.slice(0, 500).replace(/\s+/g, ' ').trim()
    log.warn({ url: `${WIKI_BASE}${path}`, status: res.status, contentType: res.headers.get('content-type') || 'unknown', preview }, label)
}

// Throws once the attempts run out. An empty array only ever means Cargo answered with
// no rows, so callers can tell "nothing there" from "could not ask".
export async function cargoExport(query: CargoQuery, limit: number, offset: number): Promise<CargoRow[]> {
    const params = new URLSearchParams({
        tables: query.tables,
        fields: query.fields,
        format: 'json',
        limit: String(limit),
        offset: String(offset),
    })
    if (query.where) params.set('where', query.where)
    if (query.joinOn) params.set('join_on', query.joinOn)
    if (query.orderBy) params.set('order_by', query.orderBy)

    const path = `/wiki/Special:CargoExport?${params}`

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const attemptLabel = `(attempt ${attempt + 1}/${MAX_ATTEMPTS})`

        try {
            const res = await wikiFetch(path)

            if (res.status === 429) {
                const delay = Math.min(30000 * Math.pow(2, attempt), 300000)
                log.warn({ tables: query.tables, delayMs: delay }, `429 rate limited, backing off ${Math.round(delay / 1000)}s`)
                await sleep(delay)
                continue
            }

            const text = await res.text()

            if (!res.ok) {
                logResponse(`HTTP ${res.status} for ${query.tables} ${attemptLabel}`, path, res, text)
                await sleep(10000)
                continue
            }

            if (text.trim() === '') return []

            try {
                return JSON.parse(text)
            } catch {
                logResponse(`Invalid JSON for ${query.tables} ${attemptLabel}, length: ${text.length}`, path, res, text)
                await sleep(5000)
            }
        } catch (error) {
            log.warn({ err: error, url: `${WIKI_BASE}${path}` }, `Fetch error for ${query.tables} ${attemptLabel}`)
            await sleep(Math.min(5000 * Math.pow(2, attempt), 60000))
        }
    }

    throw new Error(`[Cargo] ${query.tables} failed after ${MAX_ATTEMPTS} attempts`)
}

export async function cargoExportAll(query: CargoQuery): Promise<any[]> {
    const results: CargoRow[] = []

    log.debug({ tables: query.tables }, `Fetching ${query.tables}`)

    for (let offset = 0; ; offset += PAGE_LIMIT) {
        const batch = await cargoExport(query, PAGE_LIMIT, offset)
        results.push(...batch)
        log.debug({ tables: query.tables, rows: batch.length, total: results.length }, `Got ${batch.length} from ${query.tables}`)

        if (batch.length < PAGE_LIMIT) return results
    }
}
