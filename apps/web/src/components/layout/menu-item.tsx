import { NavLink } from 'react-router'

import { Icon, type IconType } from '@/components/icons/icon.tsx'
import { EsportsLiveBadge } from '@/features/esports/esports-live-badge.tsx'
import { cn } from '@/lib/cn.ts'

import { LivePulse } from '../shared/live-pulse.tsx'

interface MenuItemProps {
    badge?: string
    icon: IconType
    onNavigate?: (() => void) | undefined
    text: string
    to: string
}

export function MenuItem({ badge, icon, onNavigate, text, to }: MenuItemProps) {
    return (
        <NavLink
            className={({ isActive }) =>
                cn(
                    'font-bold text-sm px-4 h-11 flex items-center justify-start gap-3 transition-all rounded-xl w-full',
                    isActive
                        ? 'opacity-100 bg-pb-graymid text-white'
                        : 'opacity-75 hover:opacity-100 bg-transparent text-gray-400 hover:text-white'
                )
            }
            end={to === '/'}
            onClick={onNavigate}
            to={to}>
            <Icon className="w-5 h-5 flex-shrink-0" type={icon} />
            <span className="flex-1">{text}</span>
            {badge === 'Live' && <LivePulse className="ml-1" />}
            {badge === 'EsportsLive' && <EsportsLiveBadge />}
        </NavLink>
    )
}
