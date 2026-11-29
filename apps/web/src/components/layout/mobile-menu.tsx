import type { UseOverlayStateReturn } from '@heroui/react'

import { Drawer } from '@heroui/react'

import { Icon } from '@/components/icons/icon.tsx'

import { Logo } from './logo.tsx'
import { MenuList } from './menu-list.tsx'

interface MobileMenuProps {
    onOpenSearch: () => void
    state: UseOverlayStateReturn
}

export function MobileMenu({ onOpenSearch, state }: MobileMenuProps) {
    return (
        <Drawer.Backdrop
            isOpen={state.isOpen}
            onOpenChange={open => {
                state.setOpen(open)
            }}
            variant="blur">
            <Drawer.Content placement="right">
                <Drawer.Dialog className="rounded-l-2xl bg-main">
                    <Drawer.Header className="flex items-center justify-between">
                        <Logo
                            onNavigate={() => {
                                state.close()
                            }}
                        />
                        <Drawer.CloseTrigger className="p-2 text-white/50 hover:text-white transition-colors rounded-xl hover:bg-white/5" />
                    </Drawer.Header>

                    <Drawer.Body className="px-2">
                        <nav aria-label="Main" className="flex flex-col gap-1">
                            <MenuList
                                onNavigate={() => {
                                    state.close()
                                }}
                            />
                        </nav>
                    </Drawer.Body>

                    <Drawer.Footer>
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
                    </Drawer.Footer>
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    )
}
