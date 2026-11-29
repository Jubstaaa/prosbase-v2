import { Button } from '@heroui/react'

import { cn } from '@/lib/cn.ts'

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
                className="h-auto min-w-0 bg-transparent p-0 text-xs font-semibold text-brand-500 transition-colors data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-400"
                onPress={
                    onRetry ??
                    (() => {
                        window.location.reload()
                    })
                }
                size="sm"
                variant="ghost">
                Try Again
            </Button>
        </div>
    )
}
