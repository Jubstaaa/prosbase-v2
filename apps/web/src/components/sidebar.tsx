import { Logo } from './logo.tsx'
import { MenuItem } from './menu-item.tsx'
import { Icon } from './icons.tsx'

interface SidebarProps {
    onOpenSearch: () => void
}

export const MENUS = [
    { text: 'Home', to: '/', icon: 'world' },
    { text: 'Leaderboards', to: '/leaderboards', icon: 'leaderboard' },
    { text: 'Esports', to: '/esports', icon: 'leagues', badge: 'EsportsLive' },
    { text: 'Probuilds', to: '/probuilds', icon: 'probuilds' },
    { text: 'Pentakills', to: '/pentakills', icon: 'baron' },
    { text: 'Champions', to: '/champions', icon: 'champions' },
    { text: 'Streams', to: '/streams', icon: 'streams', badge: 'Live' },
    { text: 'Pros', to: '/pros', icon: 'pros' },
    { text: 'Teams', to: '/teams', icon: 'teams' },
    { text: 'Leagues', to: '/leagues', icon: 'leagues' },
    { text: 'Ghost Players', to: '/ghosts', icon: 'ghosts' },
    { text: 'Live Game', to: '/live', icon: 'streams', badge: 'Live' },
]

export function Sidebar({ onOpenSearch }: SidebarProps) {
    return (
        <aside className="w-64 p-8 hidden lg:flex flex-col justify-start max-h-screen overflow-y-auto gap-12 bg-main shrink-0">
            <Logo />

            <div className="flex flex-col gap-8">
                <div className="flex flex-col gap-1">
                    {MENUS.map((menu, i) => (
                        <MenuItem key={i} {...menu} />
                    ))}
                </div>

                <button
                    type="button"
                    onClick={onOpenSearch}
                    className="flex w-full bg-pb-graydark rounded-xl border border-white/5 p-4 items-center gap-3 text-left group hover:border-brand-500/30 transition-colors"
                >
                    <span className="text-sm text-white/30 flex-1">Search...</span>
                    <kbd className="text-[10px] font-medium text-white/25 border border-white/10 rounded-md px-1.5 py-0.5">⌘K</kbd>
                    <span className="text-white/50 group-hover:text-brand-500 transition-colors">
                        <Icon type="search" className="w-5 h-5" />
                    </span>
                </button>
            </div>
        </aside>
    )
}
