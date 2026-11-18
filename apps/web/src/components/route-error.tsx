export function RouteError() {
    return (
        <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
            <div className="text-6xl font-bold opacity-10">Error</div>
            <p className="text-sm opacity-50">Something went wrong.</p>
            <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-pb-graymid rounded-lg text-sm font-bold hover:bg-pb-grayhover transition-colors"
            >
                Try Again
            </button>
        </div>
    )
}
