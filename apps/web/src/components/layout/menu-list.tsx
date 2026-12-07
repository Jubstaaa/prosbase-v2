import { cn } from 'cn'
import { ChevronDown } from 'lucide-react'
import { useLocation } from 'react-router'

import { Icon, type IconType } from '@/components/icons/icon.tsx'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible.tsx'

import { MenuItem } from './menu-item.tsx'

interface MenuGroup {
    children: MenuLink[]
    icon: IconType
    text: string
}

interface MenuLink {
    badge?: string
    icon: IconType
    text: string
    to: string
}

const MENUS: (MenuGroup | MenuLink)[] = [
    { icon: 'world', text: 'Home', to: '/' },
    { icon: 'leaderboard', text: 'Leaderboards', to: '/leaderboards' },
    { badge: 'Live', icon: 'streams', text: 'Streams', to: '/streams' },
    { badge: 'EsportsLive', icon: 'leagues', text: 'Esports', to: '/esports' },
    { icon: 'probuilds', text: 'Probuilds', to: '/probuilds' },
    { icon: 'champions', text: 'Champions', to: '/champions' },
    { icon: 'baron', text: 'Pentakills', to: '/pentakills' },
    {
        children: [
            { icon: 'pros', text: 'Pros', to: '/pros' },
            { icon: 'teams', text: 'Teams', to: '/teams' },
            { icon: 'leagues', text: 'Leagues', to: '/leagues' },
        ],
        icon: 'pros',
        text: 'Pros & Teams',
    },
    { icon: 'ghosts', text: 'Ghost Players', to: '/ghosts' },
    { badge: 'Live', icon: 'streams', text: 'Live Game', to: '/live' },
]

interface MenuListProps {
    onNavigate?: (() => void) | undefined
}

export function MenuList({ onNavigate }: MenuListProps) {
    return (
        <>
            {MENUS.map(menu =>
                'children' in menu ? (
                    <MenuGroupItem
                        group={menu}
                        key={menu.text}
                        onNavigate={onNavigate}
                    />
                ) : (
                    <MenuItem key={menu.to} {...menu} onNavigate={onNavigate} />
                )
            )}
        </>
    )
}

function MenuGroupItem({
    group,
    onNavigate,
}: {
    group: MenuGroup
    onNavigate?: (() => void) | undefined
}) {
    const { pathname } = useLocation()
    const isActive = group.children.some(child => pathname.startsWith(child.to))

    return (
        <Collapsible defaultOpen={isActive}>
            <CollapsibleTrigger
                className={cn(
                    'group font-bold text-sm px-4 h-11 flex items-center justify-start gap-3 transition-all rounded-xl w-full',
                    isActive
                        ? 'text-white'
                        : 'opacity-75 hover:opacity-100 text-gray-400 hover:text-white'
                )}>
                <Icon className="w-5 h-5 flex-shrink-0" type={group.icon} />
                <span className="flex-1 text-left">{group.text}</span>
                <ChevronDown className="w-4 h-4 transition-transform group-data-[state=open]:-rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent>
                <div className="flex flex-col gap-1 pl-4">
                    {group.children.map(child => (
                        <MenuItem
                            key={child.to}
                            {...child}
                            onNavigate={onNavigate}
                        />
                    ))}
                </div>
            </CollapsibleContent>
        </Collapsible>
    )
}
