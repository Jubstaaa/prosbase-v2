import { Icon } from '@/components/icons.tsx'

interface EmptyStateProps {
    message?: string
    icon?: string
}

export function EmptyState({ message = 'No data found', icon = 'leaderboard' }: EmptyStateProps) {
    return (
        <div className="flex flex-col items-center justify-center py-16 gap-4 opacity-40">
            <Icon type={icon} className="w-12 h-12" />
            <span className="text-sm font-bold">{message}</span>
        </div>
    )
}
