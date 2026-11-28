import type { ContentfulStatusCode } from 'hono/utils/http-status'

export type ErrorLogLevel = 'error' | 'warn' | false

interface DomainErrorOptions extends ErrorOptions {
    context?: Record<string, unknown>

    details?: Record<string, unknown>

    log?: ErrorLogLevel

    logMessage?: string
}

export abstract class DomainError extends Error {
    readonly context: Record<string, unknown>
    readonly details: Record<string, unknown>
    readonly logMessage: string
    abstract readonly status: ContentfulStatusCode

    get logLevel(): ErrorLogLevel {
        return this.#log ?? defaultLogLevel(this.status)
    }

    readonly #log: ErrorLogLevel | undefined

    constructor(
        message: string,
        {
            context = {},
            details = {},
            log,
            logMessage = message,
            ...options
        }: DomainErrorOptions = {}
    ) {
        super(message, options)
        this.name = new.target.name
        this.details = details
        this.context = context
        this.logMessage = logMessage
        this.#log = log
    }
}

export class ConflictError extends DomainError {
    readonly status = 409
}

export class InternalError extends DomainError {
    readonly status = 500
}

export class NotFoundError extends DomainError {
    readonly status = 404
}

export class TooManyRequestsError extends DomainError {
    readonly status = 429
}

export class UnauthorizedError extends DomainError {
    readonly status = 401
}

export class UnavailableError extends DomainError {
    readonly status = 503
}

export class UpstreamError extends DomainError {
    readonly status = 502
}

export class ValidationError extends DomainError {
    readonly status = 400
}

export function failsAs(
    message: string,
    options: Pick<DomainErrorOptions, 'context' | 'logMessage'> = {}
) {
    return (error: unknown): never => {
        if (error instanceof DomainError) throw error
        throw new InternalError(message, { ...options, cause: error })
    }
}

function defaultLogLevel(status: number): ErrorLogLevel {
    if (status < 500) return false
    return status === 503 ? 'warn' : 'error'
}
