import { Drawer } from '@heroui/react'
import type { UseOverlayStateReturn } from '@heroui/react'
import { Logo } from './logo.tsx'
import { Icon } from '../icons.tsx'
import { MenuList } from './menu-list.tsx'

interface MobileMenuProps {
    state: UseOverlayStateReturn
    onOpenSearch: () => void
}

export function MobileMenu({ state, onOpenSearch }: MobileMenuProps) {
    return (
        // Opened by the navbar's menu button, outside the drawer, so the overlay is controlled directly:
        // the Drawer root is a DialogTrigger that expects its trigger inside it.
        <Drawer.Backdrop variant="blur" isOpen={state.isOpen} onOpenChange={(open) => state.setOpen(open)}>
            <Drawer.Content placement="right">
                {/* HeroUI 3.2 squares off side drawers; keep the rounded inner edge the menu was designed with. */}
                <Drawer.Dialog className="rounded-l-2xl bg-main">
                    <Drawer.Header className="flex items-center justify-between">
                        <Logo onNavigate={() => state.close()} />
                        <Drawer.CloseTrigger className="p-2 text-white/50 hover:text-white transition-colors rounded-xl hover:bg-white/5" />
                    </Drawer.Header>

                    <Drawer.Body className="px-2">
                        <nav aria-label="Main" className="flex flex-col gap-1">
                            <MenuList onNavigate={() => state.close()} />
                        </nav>
                    </Drawer.Body>

                    <Drawer.Footer>
                        <button
                            type="button"
                            onClick={onOpenSearch}
                            className="flex w-full bg-pb-graydark rounded-xl border border-white/5 p-4 items-center gap-3 text-left group hover:border-brand-500/30 transition-colors"
                        >
                            <span className="text-sm text-white/50 flex-1">Search...</span>
                            <span className="text-white/50 group-hover:text-brand-500 transition-colors">
                                <Icon type="search" className="w-5 h-5" />
                            </span>
                        </button>
                    </Drawer.Footer>
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    )
}
