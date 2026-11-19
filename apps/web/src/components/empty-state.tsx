import { EmptyState as HeroEmptyState } from '@heroui/react'
import { Icon } from '@/components/icons.tsx'

interface EmptyStateProps {
    message?: string
    icon?: string
}

export function EmptyState({ message = 'No data found', icon = 'leaderboard' }: EmptyStateProps) {
    return (
        <HeroEmptyState className="flex flex-col items-center justify-center gap-4 px-0 py-16 text-current opacity-50">
            <Icon type={icon} className="w-12 h-12" />
            <span className="text-sm font-bold">{message}</span>
        </HeroEmptyState>
    )
}
