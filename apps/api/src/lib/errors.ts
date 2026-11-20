import type { ContentfulStatusCode } from 'hono/utils/http-status'

interface DomainErrorOptions extends ErrorOptions {
    // Extra fields sent next to `error`, e.g. the summoner a conflict is about.
    details?: Record<string, unknown>
}

// The one way a service or route reports an expected failure: throw one of these and the
// central errorHandler answers `{ error: message, ...details }` with its status. Only
// middleware whose options take a response (bodyLimit, the rate limiters) builds its own.
// The message is shown to the person using the site, so it is written for them; a 5xx is
// also logged with its cause. A lookup that may legitimately find nothing is named find…
// and returns null (page meta, optional extras); get… throws NotFoundError instead.
export abstract class DomainError extends Error {
    abstract readonly status: ContentfulStatusCode
    readonly details: Record<string, unknown>

    constructor(message: string, { details = {}, ...options }: DomainErrorOptions = {}) {
        super(message, options)
        this.name = new.target.name
        this.details = details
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
export function failsAs(message: string) {
    return (error: unknown): never => {
        if (error instanceof DomainError) throw error
        throw new InternalError(message, { cause: error })
    }
}
