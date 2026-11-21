import { TimeoutError } from 'es-toolkit'
import { z } from 'zod'

// twisted wraps every failed request in an error carrying the HTTP status. A request that
// never got a response (network failure, our own timeout) has no usable status.
export function riotErrorStatus(error: unknown): number | null {
    if (typeof error !== 'object' || error === null) return null
    const status = (error as { status?: unknown }).status
    return typeof status === 'number' ? status : null
}

export function isRiotNotFound(error: unknown): boolean {
    return riotErrorStatus(error) === 404
}

const NO_ANSWER = new Set(['TimeoutError', 'AbortError'])

// Riot did not answer usefully: our timeout fired, the request was aborted, or Riot answered
// with a server error. An outage on Riot's side, unlike a 4xx, which says something about the
// request, or any other error, which is ours.
export function isRiotUnavailable(error: unknown): boolean {
    // es-toolkit's TimeoutError (riotCall's timer) keeps the name "Error"; the platform's
    // timeout and abort errors are DOMExceptions named for what happened.
    if (error instanceof TimeoutError) return true
    if (error instanceof Error && NO_ANSWER.has(error.name)) return true
    const status = riotErrorStatus(error)
    return status !== null && status >= 500
}

// Riot answered, but not with the shape we read. Thrown where the response enters, so the
// error names the endpoint and the field instead of failing later on an undefined.
export class RiotResponseError extends Error {
    override readonly name = 'RiotResponseError'

    constructor(
        readonly endpoint: string,
        message: string,
        options?: ErrorOptions,
    ) {
        super(message, options)
    }
}

export function parseRiotResponse<T>(schema: z.ZodType<T>, response: unknown, endpoint: string): T {
    const result = schema.safeParse(response)
    if (result.success) return result.data
    throw new RiotResponseError(endpoint, `Riot ${endpoint} response does not match its schema: ${z.prettifyError(result.error)}`, {
        cause: result.error,
    })
}
