import { Button } from '@heroui/react'
import { Logo } from './logo.tsx'
import { Icon } from '../icons.tsx'

interface NavbarProps {
    onOpenMenu: () => void
}

export function Navbar({ onOpenMenu }: NavbarProps) {
    return (
        <div className="lg:hidden flex items-center justify-between mb-8">
            <Logo />
            <Button
                isIconOnly
                variant="ghost"
                onPress={onOpenMenu}
                aria-label="Open menu"
                className="size-10 min-w-0 rounded-xl p-2 text-white/70 transition-colors data-[hovered=true]:bg-transparent data-[hovered=true]:text-white"
            >
                <Icon type="hamburger" className="m-0 w-6 h-6" />
            </Button>
        </div>
    )
}
