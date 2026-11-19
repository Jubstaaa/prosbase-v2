import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import ReactGA from 'react-ga4'
import { App } from './app.tsx'
import { createQueryClient } from './lib/query-client.ts'
import { reloadOnStaleChunks } from './lib/stale-chunks.ts'
import './index.css'

const queryClient = createQueryClient()

function setupGoogleAnalytics() {
    const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID
    if (!measurementId) return
    ReactGA.initialize(measurementId)
}

document.documentElement.classList.add('dark')
reloadOnStaleChunks()
setupGoogleAnalytics()

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <main className="text-foreground bg-background min-h-screen font-sans">
                <App />
            </main>
        </QueryClientProvider>
    </StrictMode>,
)
