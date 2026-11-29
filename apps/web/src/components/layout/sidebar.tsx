import { Icon } from '@/components/icons/icon.tsx'

import { Logo } from './logo.tsx'
import { MenuList } from './menu-list.tsx'

interface SidebarProps {
    onOpenSearch: () => void
}

export function Sidebar({ onOpenSearch }: SidebarProps) {
    return (
        <aside className="w-64 p-8 hidden lg:flex flex-col justify-start max-h-screen overflow-y-auto gap-12 bg-main shrink-0">
            <Logo />

            <div className="flex flex-col gap-8">
                <nav aria-label="Main" className="flex flex-col gap-1">
                    <MenuList />
                </nav>

                <button
                    className="flex w-full bg-pb-graydark rounded-xl border border-white/5 p-4 items-center gap-3 text-left group hover:border-brand-500/30 transition-colors"
                    onClick={onOpenSearch}
                    type="button">
                    <span className="text-sm text-white/50 flex-1">
                        Search...
                    </span>
                    <kbd className="text-3xs font-medium text-white/50 border border-white/10 rounded-md px-1.5 py-0.5">
                        ⌘K
                    </kbd>
                    <span className="text-white/50 group-hover:text-brand-500 transition-colors">
                        <Icon className="w-5 h-5" type="search" />
                    </span>
                </button>
            </div>
        </aside>
    )
}
