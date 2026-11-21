import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useOverlayState } from '@heroui/react'
import { trackPageView } from '@/lib/analytics.ts'
import { Sidebar } from './sidebar.tsx'
import { Navbar } from './navbar.tsx'
import { Footer } from './footer.tsx'
import { MobileMenu } from './mobile-menu.tsx'
import { RouterScrollRestoration } from './router-scroll-restoration.tsx'
import RouteMeta from './route-meta.tsx'
import type { LayoutOutletContext } from './layout.types.ts'

// The palette is its own chunk so its code stays out of the main bundle; most of the HeroUI pieces
// it builds on load with the first page anyway.
// It is rendered closed from the start, so the chunk loads in the background and the first ⌘K
// does not wait on it (or on React's Suspense reveal throttle) while keys are being typed.
const CommandPalette = lazy(() => import('./command-palette.tsx').then((m) => ({ default: m.CommandPalette })))

export function Layout() {
    const menuState = useOverlayState()
    const { pathname } = useLocation()

    const [isSearchOpen, setIsSearchOpen] = useState(false)

    const openSearch = useCallback(() => setIsSearchOpen(true), [])
    const closeSearch = useCallback(() => setIsSearchOpen(false), [])

    function handleOpenSearchFromMenu() {
        menuState.close()
        setIsSearchOpen(true)
    }

    useEffect(() => {
        function handleShortcut(event: KeyboardEvent) {
            if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return
            event.preventDefault()
            setIsSearchOpen((current) => !current)
        }

        window.addEventListener('keydown', handleShortcut)
        return () => window.removeEventListener('keydown', handleShortcut)
    }, [])

    // Filters live in the query, so a page view is counted per path, not per filter change.
    useEffect(() => {
        trackPageView(pathname)
    }, [pathname])

    return (
        <div className="flex h-dvh max-h-dvh antialiased overflow-hidden bg-main">
            {/* Focus is moved by hand: a #content fragment would be a navigation the router reacts to. */}
            <a
                href="#content"
                onClick={(event) => {
                    event.preventDefault()
                    document.getElementById('content')?.focus()
                }}
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
            >
                Skip to content
            </a>
            <RouteMeta />
            <RouterScrollRestoration />
            <Sidebar onOpenSearch={openSearch} />

            <div
                id="scroll-container"
                className="flex flex-col w-full h-full overflow-x-hidden overflow-y-auto relative bg-pb-graydark lg:rounded-tl-[32px] border-t border-l border-white/5"
            >
                <div className="container w-full mx-auto flex flex-col py-8 px-4 lg:px-0">
                    <Navbar onOpenMenu={() => menuState.open()} />
                    {/* Reserving a screen keeps the footer below the fold while a page loads; without
                        it the footer is painted mid-screen and jumps when the data arrives (CLS). */}
                    <main id="content" tabIndex={-1} className="flex-1 pb-20 mt-6 min-h-dvh outline-none">
                        <Outlet context={{ openSearch } satisfies LayoutOutletContext} />
                    </main>
                </div>
                <Footer />
            </div>

            <MobileMenu state={menuState} onOpenSearch={handleOpenSearchFromMenu} />
            <Suspense fallback={null}>
                <CommandPalette isOpen={isSearchOpen} onClose={closeSearch} />
            </Suspense>
        </div>
    )
}
