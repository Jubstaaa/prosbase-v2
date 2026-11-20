import { Button } from '@heroui/react'

export function RouteError() {
    return (
        <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
            <div className="text-6xl font-bold opacity-10">Error</div>
            <p className="text-sm opacity-50">Something went wrong.</p>
            <Button
                variant="secondary"
                onPress={() => window.location.reload()}
                className="h-auto rounded-lg bg-pb-graymid px-4 py-2 text-sm font-bold text-white transition-colors data-[hovered=true]:bg-pb-grayhover"
            >
                Try Again
            </Button>
        </div>
    )
}
