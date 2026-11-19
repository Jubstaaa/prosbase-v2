import { Button } from '@heroui/react'

interface ErrorMessageProps {
    message?: string
}

// HeroUI's ErrorMessage is a form field's error slot and its Alert is a bordered status card,
// so this page-level notice keeps its own layout and takes only the kit's Button.
export function ErrorMessage({ message = 'Failed to load data. Please try again later.' }: ErrorMessageProps) {
    return (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
            <span className="text-3xl opacity-20" aria-hidden="true">
                !
            </span>
            <p className="text-sm opacity-60">{message}</p>
            <Button
                variant="ghost"
                size="sm"
                onPress={() => window.location.reload()}
                className="h-auto min-w-0 bg-transparent p-0 text-xs font-semibold text-brand-500 transition-colors data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-400"
            >
                Try Again
            </Button>
        </div>
    )
}
