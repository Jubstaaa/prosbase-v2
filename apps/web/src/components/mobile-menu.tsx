import { useEffect, useCallback } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { Drawer } from '@heroui/react'
import type { UseOverlayStateReturn } from '@heroui/react'
import { useDebounce } from 'use-debounce'
import { Logo } from './logo.tsx'
import { MenuItem } from './menu-item.tsx'
import { Icon } from './icons.tsx'
import { MENUS } from './sidebar.tsx'

interface MobileMenuProps {
    state: UseOverlayStateReturn
}

export function MobileMenu({ state }: MobileMenuProps) {
    const navigate = useNavigate()
    const location = useLocation()
    const [searchParams] = useSearchParams()
    const [query, setQuery] = useState('')
    const [debouncedQuery] = useDebounce(query, 500)
    const searchQuery = location.pathname === '/search' ? (searchParams.get('q') || '') : ''

    useEffect(() => {
        if (location.pathname !== '/search') return
        if (query !== searchQuery) {
            setQuery(searchQuery)
        }
    }, [location.pathname, query, searchQuery])

    useEffect(() => {
        const trimmedQuery = debouncedQuery.trim()
        const currentQuery = searchQuery.trim()

        if (trimmedQuery === currentQuery) return

        if (trimmedQuery.length >= 2) {
            navigate(`/search?q=${encodeURIComponent(trimmedQuery)}`, { replace: true })
            if (location.pathname !== '/search') {
                setQuery('')
                state.close()
            }
            return
        }

        if (location.pathname === '/search' && currentQuery.length > 0) {
            navigate('/search', { replace: true })
        }
    }, [debouncedQuery, navigate, state, location.pathname, searchQuery])

    const handleSearch = useCallback((e: React.FormEvent) => {
        e.preventDefault()
        if (query.trim()) {
            navigate(`/search?q=${encodeURIComponent(query.trim())}`)
            setQuery('')
            state.close()
        }
    }, [query, navigate, state])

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
                            <form onSubmit={handleSearch} className="flex w-full bg-pb-graydark rounded-xl border border-white/5 p-4 items-center gap-3 group focus-within:border-brand-500/50 transition-colors">
                                <input
                                    type="text"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Search..."
                                    className="bg-transparent border-none outline-none text-sm text-white placeholder-white/30 w-full"
                                />
                                <button type="submit" className="text-white/50 group-hover:text-brand-500 transition-colors">
                                    <Icon type="search" className="w-5 h-5" />
                                </button>
                            </form>
                        </Drawer.Footer>
                    </Drawer.Dialog>
                </Drawer.Content>
            </Drawer.Backdrop>
        </Drawer>
    )
}
