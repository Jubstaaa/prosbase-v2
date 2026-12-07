import { Skeleton } from '@heroui/react'

import { ErrorMessage } from '@/components/shared/error-message.tsx'

export function SectionError({
    query,
}: {
    query: { isLoadingError: boolean; refetch: () => Promise<unknown> }
}) {
    if (!query.isLoadingError) return null
    return (
        <ErrorMessage
            className="py-6"
            message="Failed to load this section."
            onRetry={() => void query.refetch()}
        />
    )
}

export function SectionSkeleton({ rows }: { rows: number }) {
    return (
        <div className="flex flex-col gap-2">
            {Array.from({ length: rows }).map((_, index) => (
                <Skeleton
                    animationType="pulse"
                    className="h-14 rounded-xl bg-white/5"
                    key={index}
                />
            ))}
        </div>
    )
}
