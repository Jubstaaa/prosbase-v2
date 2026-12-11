import { startTransition, StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { HydratedRouter } from 'react-router/dom'

import { initAnalytics } from './lib/analytics.ts'
import { reloadOnStaleChunks } from './lib/stale-chunks.ts'

reloadOnStaleChunks()
initAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID)

startTransition(() => {
    hydrateRoot(
        document,
        <StrictMode>
            <HydratedRouter />
        </StrictMode>
    )
})
