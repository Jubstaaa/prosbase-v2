import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { Empty } from '@/components/ui/empty.tsx'

interface EmptyStateProps {
    icon?: IconType
    message?: string
}

export function EmptyState({
    icon = 'leaderboard',
    message = 'No data found',
}: EmptyStateProps) {
    return (
        <Empty className="gap-4 px-0 py-16 text-current opacity-50">
            <Icon className="w-12 h-12" type={icon} />
            <span className="text-sm font-bold">{message}</span>
        </Empty>
    )
}
