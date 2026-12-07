import { cn } from 'cn'

import { Button } from '@/components/ui/button.tsx'

interface ErrorMessageProps {
    className?: string
    message?: string

    onRetry?: () => void
}

export function ErrorMessage({
    className,
    message = 'Failed to load data. Please try again later.',
    onRetry,
}: ErrorMessageProps) {
    return (
        <div
            className={cn(
                'flex flex-col items-center justify-center py-20 gap-3',
                className
            )}
            role="alert">
            <span aria-hidden="true" className="text-3xl opacity-20">
                !
            </span>
            <p className="text-sm opacity-60">{message}</p>
            <Button
                className="h-auto min-w-0 bg-transparent p-0 text-xs font-semibold text-brand-500 transition-colors hover:bg-transparent hover:text-brand-400"
                onClick={
                    onRetry ??
                    (() => {
                        window.location.reload()
                    })
                }
                size="sm"
                type="button"
                variant="ghost">
                Try Again
            </Button>
        </div>
    )
}
