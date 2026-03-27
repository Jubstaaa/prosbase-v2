import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ReactGA from 'react-ga4'
import { App } from './app.tsx'
import './index.css'

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30 * 1000,
            retry: 1,
        },
    },
})

function setupGoogleAnalytics() {
    const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID
    if (!measurementId) return
    ReactGA.initialize(measurementId)
}

document.documentElement.classList.add('dark')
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
