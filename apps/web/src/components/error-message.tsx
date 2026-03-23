interface ErrorMessageProps {
    message?: string
}

export function ErrorMessage({ message = 'Failed to load data. Please try again later.' }: ErrorMessageProps) {
    return (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
            <span className="text-3xl opacity-20">!</span>
            <p className="text-sm opacity-60">{message}</p>
            <button
                onClick={() => window.location.reload()}
                className="text-xs text-brand-500 hover:text-brand-400 font-semibold transition-colors"
            >
                Try Again
            </button>
        </div>
    )
}
