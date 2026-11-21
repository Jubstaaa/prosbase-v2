import { useCallback, useState } from 'react'

interface LoadFailedProps {
    message: string
    onRetry: () => Promise<void>
}

// Shown instead of the app when the settings could not be loaded: with nothing loaded there
// is nothing to save, and saving empty settings would clear what the backend still has.
export function LoadFailed({ message, onRetry }: LoadFailedProps) {
    const [retrying, setRetrying] = useState(false)

    const retry = useCallback(async () => {
        setRetrying(true)
        try {
            await onRetry()
        } finally {
            setRetrying(false)
        }
    }, [onRetry])

    return (
        <div className="min-h-screen flex items-center justify-center bg-main p-6">
            <div className="w-full max-w-sm space-y-4">
                <div role="alert" className="text-xs font-bold text-pb-red/80 bg-pb-red/10 border border-pb-red/20 rounded-lg px-3 py-2">
                    The settings could not be loaded: {message}
                </div>
                <button
                    onClick={() => void retry()}
                    disabled={retrying}
                    className="w-full py-3 bg-brand-500 hover:bg-brand-600 disabled:bg-brand-500/30 disabled:cursor-not-allowed rounded-xl text-sm font-black uppercase tracking-wider transition-all"
                >
                    Retry
                </button>
            </div>
        </div>
    )
}
