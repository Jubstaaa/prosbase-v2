import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils.ts'
import { EsportsLiveBadge } from '@/features/esports/esports-live-badge.tsx'
import { Icon } from '../icons.tsx'
import { LivePulse } from '../live-pulse.tsx'

interface MenuItemProps {
    text: string
    to: string
    icon: string
    badge?: string
    onNavigate?: () => void
}

export function MenuItem({ text, to, icon, badge, onNavigate }: MenuItemProps) {
    return (
        <NavLink
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
                cn(
                    'font-bold text-sm px-4 h-11 flex items-center justify-start gap-3 transition-all rounded-xl w-full',
                    isActive
                        ? 'opacity-100 bg-pb-graymid text-white'
                        : 'opacity-75 hover:opacity-100 bg-transparent text-gray-400 hover:text-white',
                )
            }
            end={to === '/'}
        >
            <Icon type={icon} className="w-5 h-5 flex-shrink-0" />
            <span className="flex-1">{text}</span>
            {badge === 'Live' && <LivePulse className="ml-1" />}
            {badge === 'EsportsLive' && <EsportsLiveBadge />}
        </NavLink>
    )
}
