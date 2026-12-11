import { startTransition, StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { HydratedRouter } from 'react-router/dom'

import { initAnalytics } from './lib/analytics.ts'
import { startErrorReporting } from './lib/error-reporting.ts'
import { reloadOnStaleChunks } from './lib/stale-chunks.ts'

reloadOnStaleChunks()
initAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID)
const reportError = startErrorReporting(import.meta.env.VITE_GLITCHTIP_DSN)

startTransition(() => {
    hydrateRoot(
        document,
        <StrictMode>
            <HydratedRouter
                onError={error => {
                    void reportError.then(report => report?.(error))
                }}
            />
        </StrictMode>
    )
})
