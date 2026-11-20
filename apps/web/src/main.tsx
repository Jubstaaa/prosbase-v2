import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { App } from './app.tsx'
import { initAnalytics } from './lib/analytics.ts'
import { createQueryClient } from './lib/query-client.ts'
import { reloadOnStaleChunks } from './lib/stale-chunks.ts'
import './index.css'

const queryClient = createQueryClient()

document.documentElement.classList.add('dark')
reloadOnStaleChunks()
initAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID)

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <main className="text-foreground bg-background min-h-screen font-sans">
                <App />
            </main>
        </QueryClientProvider>
    </StrictMode>,
)
