import { Logo } from './logo.tsx'
import { Icon } from './icons.tsx'

interface NavbarProps {
    onOpenMenu: () => void
}

export function Navbar({ onOpenMenu }: NavbarProps) {
    return (
        <div className="lg:hidden flex items-center justify-between mb-8">
            <Logo />
            <button
                onClick={onOpenMenu}
                className="p-2 text-white/70 hover:text-white transition-colors"
            >
                <Icon type="hamburger" className="w-6 h-6" />
            </button>
        </div>
    )
}
