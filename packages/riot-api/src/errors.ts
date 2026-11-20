import { TimeoutError } from 'es-toolkit'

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
