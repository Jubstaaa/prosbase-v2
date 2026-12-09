import { trimEnd } from 'es-toolkit'

export const DEFAULT_SITE_URL = 'https://prosbase.com'

export function normalizeSiteUrl(value: string | undefined): string {
    return trimEnd(value || DEFAULT_SITE_URL, '/')
}
