export type ReportError = (error: unknown) => void

export async function startErrorReporting(
    dsn: string | undefined
): Promise<null | ReportError> {
    if (!dsn) return null
    const [Sentry, { glitchtipOptions }] = await Promise.all([
        import('@sentry/react'),
        import('@jubstaa/glitchtip'),
    ])
    Sentry.init({
        ...glitchtipOptions,
        dsn,
        environment: import.meta.env.MODE,
        initialScope: { tags: { service: 'web-client' } },
    })
    return error => Sentry.captureException(error)
}
