import { useEffect } from 'react'
import { useRouteError } from 'react-router'

import { Button } from '@/components/ui/button.tsx'

export function RouteError() {
    const error = useRouteError()

    useEffect(() => {
        console.error('Route error', error)
    }, [error])

    return (
        <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
            <div className="text-6xl font-bold opacity-10">Error</div>
            <p className="text-sm opacity-50">Something went wrong.</p>
            <Button
                className="h-auto rounded-lg bg-pb-graymid px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-pb-grayhover"
                onClick={() => {
                    window.location.reload()
                }}
                type="button"
                variant="secondary">
                Try Again
            </Button>
        </div>
    )
}
