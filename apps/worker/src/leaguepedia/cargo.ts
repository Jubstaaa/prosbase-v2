import { delay, limitAsync, retry } from 'es-toolkit'
import { z } from 'zod'

import { createLogger } from '../runtime/logger.ts'

const log = createLogger('cargo')

const WIKI_BASE = 'https://lol.fandom.com'
const USER_AGENT =
    'ProsbaseV2/1.0 (esports-stats-platform; github.com/prosbase)'
const REQUEST_SPACING_MS = 3000
const REQUEST_TIMEOUT_MS = 60_000
const MAX_ATTEMPTS = 5
const PAGE_LIMIT = 5000

export const cargoValue = z.union([z.string(), z.number()]).nullish()
export type CargoValue = z.infer<typeof cargoValue>

export const cargoText = cargoValue.transform(value =>
    value == null ? null : String(value)
)

export interface CargoQuery {
    fields: string
    joinOn?: string
    orderBy?: string
    tables: string
    where?: string
}

export const wikiFetch: (path: string) => Promise<Response> = limitAsync(
    async (path: string) => {
        await delay(REQUEST_SPACING_MS)
        return fetch(`${WIKI_BASE}${path}`, {
            headers: { 'User-Agent': USER_AGENT },
            redirect: 'follow',
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
    },
    1
)

class FailedAttempt extends Error {
    constructor(
        message: string,
        readonly retryInMs: number
    ) {
        super(message)
    }
}

const rateLimitBackoffMs = (attempt: number) =>
    Math.min(30_000 * 2 ** attempt, 300_000)
const networkBackoffMs = (attempt: number) =>
    Math.min(5000 * 2 ** attempt, 60_000)
const HTTP_ERROR_RETRY_MS = 10_000
const INVALID_BODY_RETRY_MS = 5000

export async function cargoExport(
    query: CargoQuery,
    limit: number,
    offset: number
): Promise<unknown[]> {
    const params = new URLSearchParams({
        fields: query.fields,
        format: 'json',
        limit: String(limit),
        offset: String(offset),
        tables: query.tables,
    })
    if (query.where) params.set('where', query.where)
    if (query.joinOn) params.set('join_on', query.joinOn)
    if (query.orderBy) params.set('order_by', query.orderBy)

    const path = `/wiki/Special:CargoExport?${params}`
    let attempt = 0

    try {
        return await retry(() => requestRows(path, query.tables, attempt++), {
            delay: (_attempt, error) =>
                error instanceof FailedAttempt ? error.retryInMs : 0,
            retries: MAX_ATTEMPTS - 1,
        })
    } catch (error) {
        throw new Error(
            `[Cargo] ${query.tables} failed after ${MAX_ATTEMPTS} attempts`,
            { cause: error }
        )
    }
}

export async function cargoExportAll<T>(
    query: CargoQuery,
    row: z.ZodType<T>
): Promise<T[]> {
    const results: unknown[] = []

    log.debug({ tables: query.tables }, `Fetching ${query.tables}`)

    for (let offset = 0; ; offset += PAGE_LIMIT) {
        const batch = await cargoExport(query, PAGE_LIMIT, offset)
        results.push(...batch)
        log.debug(
            { rows: batch.length, tables: query.tables, total: results.length },
            `Got ${batch.length} from ${query.tables}`
        )

        if (batch.length < PAGE_LIMIT)
            return parseCargoRows(query.tables, row, results)
    }
}

export function parseCargoRows<T>(
    tables: string,
    row: z.ZodType<T>,
    rawRows: unknown[]
): T[] {
    const rows: T[] = []
    let invalid = 0
    let firstIssue: undefined | z.ZodError
    for (const raw of rawRows) {
        const result = row.safeParse(raw)
        if (result.success) rows.push(result.data)
        else {
            invalid++
            firstIssue ??= result.error
        }
    }
    if (firstIssue) {
        log.warn(
            {
                invalid,
                issue: z.prettifyError(firstIssue),
                tables,
                total: rawRows.length,
            },
            `Skipped ${invalid} malformed ${tables} rows`
        )
    }
    return rows
}

function logResponse(label: string, path: string, res: Response, body: string) {
    const preview = body.slice(0, 500).replaceAll(/\s+/g, ' ').trim()
    log.warn(
        {
            contentType: res.headers.get('content-type') || 'unknown',
            preview,
            status: res.status,
            url: `${WIKI_BASE}${path}`,
        },
        label
    )
}

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text)
    } catch {
        return undefined
    }
}

async function requestRows(
    path: string,
    tables: string,
    attempt: number
): Promise<unknown[]> {
    const attemptLabel = `(attempt ${attempt + 1}/${MAX_ATTEMPTS})`
    let res: Response
    let text: string
    try {
        res = await wikiFetch(path)
        if (res.status === 429) {
            const retryInMs = rateLimitBackoffMs(attempt)
            log.warn(
                { delayMs: retryInMs, tables },
                `429 rate limited, backing off ${Math.round(retryInMs / 1000)}s`
            )
            throw new FailedAttempt('rate limited', retryInMs)
        }
        text = await res.text()
    } catch (error) {
        if (error instanceof FailedAttempt) throw error
        log.warn(
            { err: error, url: `${WIKI_BASE}${path}` },
            `Fetch error for ${tables} ${attemptLabel}`
        )
        throw new FailedAttempt('fetch failed', networkBackoffMs(attempt))
    }

    if (!res.ok) {
        logResponse(
            `HTTP ${res.status} for ${tables} ${attemptLabel}`,
            path,
            res,
            text
        )
        throw new FailedAttempt(`HTTP ${res.status}`, HTTP_ERROR_RETRY_MS)
    }

    if (text.trim() === '') return []

    const rows = z.array(z.unknown()).safeParse(parseJson(text))
    if (!rows.success) {
        logResponse(
            `Invalid JSON for ${tables} ${attemptLabel}, length: ${text.length}`,
            path,
            res,
            text
        )
        throw new FailedAttempt('invalid body', INVALID_BODY_RETRY_MS)
    }
    return rows.data
}
