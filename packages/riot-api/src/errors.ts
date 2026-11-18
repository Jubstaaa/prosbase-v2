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
