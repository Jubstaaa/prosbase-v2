import { Button } from '@/components/ui/button.tsx'

import { Icon } from '@/components/icons/icon.tsx'

import { Logo } from './logo.tsx'

interface NavbarProps {
    onOpenMenu: () => void
}

export function Navbar({ onOpenMenu }: NavbarProps) {
    return (
        <div className="lg:hidden flex items-center justify-between mb-8">
            <Logo />
            <Button type="button"
                aria-label="Open menu"
                className="size-10 min-w-0 rounded-xl p-2 text-white/70 transition-colors hover:bg-transparent hover:text-white"
                size="icon"
                onClick={onOpenMenu}
                variant="ghost">
                <Icon className="m-0 w-6 h-6" type="hamburger" />
            </Button>
        </div>
    )
}
