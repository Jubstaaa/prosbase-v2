import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useOverlayState } from '@heroui/react'
import ReactGA from 'react-ga4'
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
    const { pathname, search } = useLocation()

    const [isSearchOpen, setIsSearchOpen] = useState(false)

    const openSearch = useCallback(() => setIsSearchOpen(true), [])
    const closeSearch = useCallback(() => setIsSearchOpen(false), [])

    const handleOpenSearchFromMenu = useCallback(() => {
        menuState.close()
        setIsSearchOpen(true)
    }, [menuState])

    useEffect(() => {
        menuState.close()
    }, [pathname])

    useEffect(() => {
        function handleShortcut(event: KeyboardEvent) {
            if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return
            event.preventDefault()
            setIsSearchOpen((current) => !current)
        }

        window.addEventListener('keydown', handleShortcut)
        return () => window.removeEventListener('keydown', handleShortcut)
    }, [])

    useEffect(() => {
        if (!import.meta.env.VITE_GA_MEASUREMENT_ID) return
        ReactGA.send({ hitType: 'pageview', page: `${pathname}${search}` })
    }, [pathname, search])

    return (
        <div className="flex h-dvh max-h-dvh antialiased overflow-hidden bg-main">
            <RouteMeta />
            <RouterScrollRestoration />
            <Sidebar onOpenSearch={openSearch} />

            <div
                id="scroll-container"
                className="flex flex-col w-full h-full overflow-x-hidden overflow-y-auto relative bg-pb-graydark lg:rounded-tl-[32px] border-t border-l border-white/5"
            >
                <div className="container w-full mx-auto flex flex-col py-8 px-4 lg:px-0">
                    <Navbar onOpenMenu={menuState.open} />
                    {/* Reserving a screen keeps the footer below the fold while a page loads; without
                        it the footer is painted mid-screen and jumps when the data arrives (CLS). */}
                    <div className="flex-1 pb-20 mt-6 min-h-dvh">
                        <Outlet context={{ openSearch } satisfies LayoutOutletContext} />
                    </div>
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
