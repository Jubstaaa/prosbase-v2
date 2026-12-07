import { Icon } from '@/components/icons/icon.tsx'
import {
    Sheet,
    SheetContent,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet.tsx'

import { Logo } from './logo.tsx'
import { MenuList } from './menu-list.tsx'

interface MobileMenuProps {
    onOpenChange: (open: boolean) => void
    onOpenSearch: () => void
    open: boolean
}

export function MobileMenu({
    onOpenChange,
    onOpenSearch,
    open,
}: MobileMenuProps) {
    const close = () => {
        onOpenChange(false)
    }

    return (
        <Sheet onOpenChange={onOpenChange} open={open}>
            <SheetContent
                aria-describedby={undefined}
                className="rounded-l-2xl border-white/5 bg-main"
                side="right">
                <SheetHeader className="flex-row items-center justify-between">
                    <SheetTitle className="sr-only">Menu</SheetTitle>
                    <Logo onNavigate={close} />
                </SheetHeader>

                <div className="flex-1 overflow-y-auto px-2">
                    <nav aria-label="Main" className="flex flex-col gap-1">
                        <MenuList onNavigate={close} />
                    </nav>
                </div>

                <SheetFooter>
                    <button
                        className="flex w-full bg-pb-graydark rounded-xl border border-white/5 p-4 items-center gap-3 text-left group hover:border-brand-500/30 transition-colors"
                        onClick={onOpenSearch}
                        type="button">
                        <span className="text-sm text-white/50 flex-1">
                            Search...
                        </span>
                        <span className="text-white/50 group-hover:text-brand-500 transition-colors">
                            <Icon className="w-5 h-5" type="search" />
                        </span>
                    </button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    )
}
