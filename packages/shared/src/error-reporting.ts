import { glitchtipOptions } from '@jubstaa/glitchtip'
import * as Sentry from '@sentry/bun'

const REPORTED_LOG_LEVELS = ['error', 'fatal'] as const
const FLUSH_TIMEOUT_MS = 2000

export function flushErrorReports(): Promise<boolean> {
    return Sentry.flush(FLUSH_TIMEOUT_MS)
}

export function initErrorReporting(
    service: string,
    dsn: string | undefined
): void {
    if (!dsn) return
    Sentry.init({
        ...glitchtipOptions,
        dsn,
        environment: process.env.NODE_ENV ?? 'development',
        initialScope: { tags: { service } },
        integrations: defaults => [
            ...glitchtipOptions.integrations(defaults),
            Sentry.pinoIntegration({
                error: { levels: [...REPORTED_LOG_LEVELS] },
                log: { levels: [] },
            }),
        ],
    })
}
