export type ReportError = (error: unknown) => void

export async function startErrorReporting(
    dsn: string | undefined
): Promise<null | ReportError> {
    if (!dsn) return null
    const [Sentry, { glitchtipOptions }, { scrubReport }] = await Promise.all([
        import('@sentry/react'),
        import('@jubstaa/glitchtip'),
        import('@prosbase/shared/error-scrub'),
    ])
    Sentry.init({
        ...glitchtipOptions,
        beforeSend: scrubReport,
        dsn,
        environment: import.meta.env.MODE,
        initialScope: { tags: { service: 'web-client' } },
    })
    return error => Sentry.captureException(error)
}
