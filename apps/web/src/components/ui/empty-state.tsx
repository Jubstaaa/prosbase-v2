import { EmptyState as HeroEmptyState } from '@heroui/react'

import { Icon } from '@/components/icons.tsx'

interface EmptyStateProps {
    icon?: string
    message?: string
}

export function EmptyState({
    icon = 'leaderboard',
    message = 'No data found',
}: EmptyStateProps) {
    return (
        <HeroEmptyState className="flex flex-col items-center justify-center gap-4 px-0 py-16 text-current opacity-50">
            <Icon className="w-12 h-12" type={icon} />
            <span className="text-sm font-bold">{message}</span>
        </HeroEmptyState>
    )
}
