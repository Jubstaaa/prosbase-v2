import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Drawer } from '@heroui/react'
import type { UseOverlayStateReturn } from '@heroui/react'
import { Logo } from './logo.tsx'
import { MenuItem } from './menu-item.tsx'
import { Icon } from './icons.tsx'
import { MENUS } from './sidebar.tsx'

interface MobileMenuProps {
    state: UseOverlayStateReturn
}

export function MobileMenu({ state }: MobileMenuProps) {
    const navigate = useNavigate()

    const handleOpenSearch = useCallback(() => {
        navigate('/search')
        state.close()
    }, [navigate, state])

    return (
        <Drawer state={state}>
            <Drawer.Backdrop variant="blur">
                <Drawer.Content placement="right">
                    <Drawer.Dialog className="bg-main">
                        <Drawer.Header className="flex items-center justify-between">
                            <Logo />
                            <Drawer.CloseTrigger className="p-2 text-white/40 hover:text-white transition-colors rounded-xl hover:bg-white/5" />
                        </Drawer.Header>

                        <Drawer.Body className="flex flex-col gap-1 px-2">
                            {MENUS.map((menu, i) => (
                                <MenuItem key={i} {...menu} />
                            ))}
                        </Drawer.Body>

                        <Drawer.Footer>
                            <button
                                type="button"
                                onClick={handleOpenSearch}
                                className="flex w-full bg-pb-graydark rounded-xl border border-white/5 p-4 items-center gap-3 text-left group hover:border-brand-500/30 transition-colors"
                            >
                                <span className="text-sm text-white/30 flex-1">Search...</span>
                                <span className="text-white/50 group-hover:text-brand-500 transition-colors">
                                    <Icon type="search" className="w-5 h-5" />
                                </span>
                            </button>
                        </Drawer.Footer>
                    </Drawer.Dialog>
                </Drawer.Content>
            </Drawer.Backdrop>
        </Drawer>
    )
}
