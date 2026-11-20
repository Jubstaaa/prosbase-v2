import type { ContentfulStatusCode } from 'hono/utils/http-status'

// How errorHandler logs an error: `error` for a fault someone should look at, `warn` for a
// known state worth noticing, false for an expected state that needs no line at all.
export type ErrorLogLevel = 'error' | 'warn' | false

interface DomainErrorOptions extends ErrorOptions {
    // Extra fields sent next to `error`, e.g. the summoner a conflict is about.
    details?: Record<string, unknown>
    // Overrides the level the error's status implies (see defaultLogLevel).
    log?: ErrorLogLevel
    // Fields for the log line only, never sent: what was being done for whom.
    context?: Record<string, unknown>
    // The log line's message when it should differ from the one the client sees.
    logMessage?: string
}

// Client errors are the client's business; 503 is a known state (not configured, not ready
// yet); any other 5xx is a fault.
function defaultLogLevel(status: number): ErrorLogLevel {
    if (status < 500) return false
    return status === 503 ? 'warn' : 'error'
}

// The one way a service or route reports an expected failure: throw one of these and the
// central errorHandler answers `{ error: message, ...details }` with its status. Only
// middleware whose options take a response (bodyLimit, the rate limiters) builds its own.
// The message is shown to the person using the site, so it is written for them; errorHandler
// logs the error with its cause at its logLevel. A lookup that may legitimately find nothing is named find…
// and returns null (page meta, optional extras); get… throws NotFoundError instead.
export abstract class DomainError extends Error {
    abstract readonly status: ContentfulStatusCode
    readonly details: Record<string, unknown>
    readonly context: Record<string, unknown>
    readonly logMessage: string
    readonly #log: ErrorLogLevel | undefined

    constructor(message: string, { details = {}, log, context = {}, logMessage = message, ...options }: DomainErrorOptions = {}) {
        super(message, options)
        this.name = new.target.name
        this.details = details
        this.context = context
        this.logMessage = logMessage
        this.#log = log
    }

    // A getter: subclasses set `status` only after this constructor has run.
    get logLevel(): ErrorLogLevel {
        return this.#log ?? defaultLogLevel(this.status)
    }
}

export class ValidationError extends DomainError {
    readonly status = 400
}

export class UnauthorizedError extends DomainError {
    readonly status = 401
}

export class NotFoundError extends DomainError {
    readonly status = 404
}

export class ConflictError extends DomainError {
    readonly status = 409
}

export class TooManyRequestsError extends DomainError {
    readonly status = 429
}

// A failure the client gets told about in words rather than the bare "Internal server error".
export class InternalError extends DomainError {
    readonly status = 500
}

// Riot, the esports feed or another service we depend on failed.
export class UpstreamError extends DomainError {
    readonly status = 502
}

export class UnavailableError extends DomainError {
    readonly status = 503
}

// For `.catch()`: a domain error passes through as is, anything else becomes `InternalError`
// with this message, so a route can name what failed without a try/catch of its own.
export function failsAs(message: string, options: Pick<DomainErrorOptions, 'context' | 'logMessage'> = {}) {
    return (error: unknown): never => {
        if (error instanceof DomainError) throw error
        throw new InternalError(message, { ...options, cause: error })
    }
}
