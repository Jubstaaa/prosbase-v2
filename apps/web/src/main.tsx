import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app.tsx'
import { initAnalytics } from './lib/analytics.ts'
import { createQueryClient } from './lib/query-client.ts'
import { reloadOnStaleChunks } from './lib/stale-chunks.ts'
import './index.css'

const queryClient = createQueryClient()

document.documentElement.classList.add('dark')
reloadOnStaleChunks()
initAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID)

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <div className="text-foreground bg-background min-h-screen font-sans">
                <App />
            </div>
        </QueryClientProvider>
    </StrictMode>
)
