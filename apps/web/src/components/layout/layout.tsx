import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'

import { trackPageView } from '@/lib/analytics.ts'

import type { LayoutOutletContext } from './layout.types.ts'

import { Footer } from './footer.tsx'
import { MobileMenu } from './mobile-menu.tsx'
import { Navbar } from './navbar.tsx'
import RouteMeta from './route-meta.tsx'
import { RouterScrollRestoration } from './router-scroll-restoration.tsx'
import { Sidebar } from './sidebar.tsx'

const CommandPalette = lazy(() =>
    import('./command-palette.tsx').then(m => ({ default: m.CommandPalette }))
)

export function Layout() {
    const [isMenuOpen, setIsMenuOpen] = useState(false)
    const { pathname } = useLocation()

    const [isSearchOpen, setIsSearchOpen] = useState(false)

    const openSearch = useCallback(() => {
        setIsSearchOpen(true)
    }, [])
    const closeSearch = useCallback(() => {
        setIsSearchOpen(false)
    }, [])

    function handleOpenSearchFromMenu() {
        setIsMenuOpen(false)
        setIsSearchOpen(true)
    }

    useEffect(() => {
        function handleShortcut(event: KeyboardEvent) {
            if (
                event.key.toLowerCase() !== 'k' ||
                !(event.metaKey || event.ctrlKey)
            )
                return
            event.preventDefault()
            setIsSearchOpen(current => !current)
        }

        window.addEventListener('keydown', handleShortcut)
        return () => {
            window.removeEventListener('keydown', handleShortcut)
        }
    }, [])

    useEffect(() => {
        trackPageView(pathname)
    }, [pathname])

    return (
        <div className="flex h-dvh max-h-dvh antialiased overflow-hidden bg-main">
            <a
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
                href="#content"
                onClick={event => {
                    event.preventDefault()
                    document.getElementById('content')?.focus()
                }}>
                Skip to content
            </a>
            <RouteMeta />
            <RouterScrollRestoration />
            <Sidebar onOpenSearch={openSearch} />

            <div
                className="flex flex-col w-full h-full overflow-x-hidden overflow-y-auto relative bg-pb-graydark lg:rounded-tl-[32px] border-t border-l border-white/5"
                id="scroll-container">
                <div className="container w-full mx-auto flex flex-col py-8 px-4 lg:px-0">
                    <Navbar
                        onOpenMenu={() => {
                            setIsMenuOpen(true)
                        }}
                    />
                    <main
                        className="flex-1 pb-20 mt-6 min-h-dvh outline-none"
                        id="content"
                        tabIndex={-1}>
                        <Outlet
                            context={
                                { openSearch } satisfies LayoutOutletContext
                            }
                        />
                    </main>
                </div>
                <Footer />
            </div>

            <MobileMenu
                onOpenChange={setIsMenuOpen}
                onOpenSearch={handleOpenSearchFromMenu}
                open={isMenuOpen}
            />
            <Suspense fallback={null}>
                <CommandPalette isOpen={isSearchOpen} onClose={closeSearch} />
            </Suspense>
        </div>
    )
}
