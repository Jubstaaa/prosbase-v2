import { TimeoutError } from 'es-toolkit'
import { z } from 'zod'

export function isRiotNotFound(error: unknown): boolean {
    return riotErrorStatus(error) === 404
}

export function riotErrorStatus(error: unknown): null | number {
    if (typeof error !== 'object' || error === null) return null
    const status = (error as { status?: unknown }).status
    return typeof status === 'number' ? status : null
}

const NO_ANSWER = new Set(['AbortError', 'TimeoutError'])

export class RiotResponseError extends Error {
    override readonly name = 'RiotResponseError'

    constructor(
        readonly endpoint: string,
        message: string,
        options?: ErrorOptions
    ) {
        super(message, options)
    }
}

export function isRiotUnavailable(error: unknown): boolean {
    if (error instanceof TimeoutError) return true
    if (error instanceof Error && NO_ANSWER.has(error.name)) return true
    const status = riotErrorStatus(error)
    return status !== null && status >= 500
}

export function parseRiotResponse<T>(
    schema: z.ZodType<T>,
    response: unknown,
    endpoint: string
): T {
    const result = schema.safeParse(response)
    if (result.success) return result.data
    throw new RiotResponseError(
        endpoint,
        `Riot ${endpoint} response does not match its schema: ${z.prettifyError(result.error)}`,
        {
            cause: result.error,
        }
    )
}
