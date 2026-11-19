export const DEFAULT_SITE_URL = 'https://prosbase.com'

// `||` not `??`: docker-compose passes SITE_URL through as an empty string when it is
// absent from .env, and an empty string must still fall back. The trailing slash is
// dropped because callers append paths that already start with one.
export function normalizeSiteUrl(value: string | undefined): string {
    return (value || DEFAULT_SITE_URL).replace(/\/+$/, '')
}
