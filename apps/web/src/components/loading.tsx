import { Spinner } from '@heroui/react'

export function Loading() {
    return (
        <div className="flex items-center justify-center py-20">
            <Spinner size="lg" color="current" className="text-brand-500" />
        </div>
    )
}
