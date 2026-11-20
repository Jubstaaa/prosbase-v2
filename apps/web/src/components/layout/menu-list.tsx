import { Disclosure } from '@heroui/react'
import { useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils.ts'
import { Icon } from '../icons.tsx'
import { MenuItem } from './menu-item.tsx'

interface MenuLink {
    text: string
    to: string
    icon: string
    badge?: string
}

interface MenuGroup {
    text: string
    icon: string
    children: MenuLink[]
}

const MENUS: Array<MenuLink | MenuGroup> = [
    { text: 'Home', to: '/', icon: 'world' },
    { text: 'Leaderboards', to: '/leaderboards', icon: 'leaderboard' },
    { text: 'Streams', to: '/streams', icon: 'streams', badge: 'Live' },
    { text: 'Esports', to: '/esports', icon: 'leagues', badge: 'EsportsLive' },
    { text: 'Probuilds', to: '/probuilds', icon: 'probuilds' },
    { text: 'Champions', to: '/champions', icon: 'champions' },
    { text: 'Pentakills', to: '/pentakills', icon: 'baron' },
    {
        text: 'Pros & Teams',
        icon: 'pros',
        children: [
            { text: 'Pros', to: '/pros', icon: 'pros' },
            { text: 'Teams', to: '/teams', icon: 'teams' },
            { text: 'Leagues', to: '/leagues', icon: 'leagues' },
        ],
    },
    { text: 'Ghost Players', to: '/ghosts', icon: 'ghosts' },
    { text: 'Live Game', to: '/live', icon: 'streams', badge: 'Live' },
]

function MenuGroupItem({ group, onNavigate }: { group: MenuGroup; onNavigate?: () => void }) {
    const { pathname } = useLocation()
    const isActive = group.children.some((child) => pathname.startsWith(child.to))

    return (
        <Disclosure defaultExpanded={isActive}>
            <Disclosure.Heading>
                <Disclosure.Trigger
                    className={cn(
                        'font-bold text-sm px-4 h-11 flex items-center justify-start gap-3 transition-all rounded-xl w-full',
                        isActive ? 'text-white' : 'opacity-75 hover:opacity-100 text-gray-400 hover:text-white',
                    )}
                >
                    <Icon type={group.icon} className="w-5 h-5 flex-shrink-0" />
                    <span className="flex-1 text-left">{group.text}</span>
                    <Disclosure.Indicator className="w-4 h-4" />
                </Disclosure.Trigger>
            </Disclosure.Heading>
            <Disclosure.Content>
                <Disclosure.Body className="flex flex-col gap-1 pl-4">
                    {group.children.map((child) => (
                        <MenuItem key={child.to} {...child} onNavigate={onNavigate} />
                    ))}
                </Disclosure.Body>
            </Disclosure.Content>
        </Disclosure>
    )
}

interface MenuListProps {
    onNavigate?: () => void
}

export function MenuList({ onNavigate }: MenuListProps) {
    return (
        <>
            {MENUS.map((menu) =>
                'children' in menu ? (
                    <MenuGroupItem key={menu.text} group={menu} onNavigate={onNavigate} />
                ) : (
                    <MenuItem key={menu.to} {...menu} onNavigate={onNavigate} />
                ),
            )}
        </>
    )
}
