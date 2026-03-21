import { useState, useEffect } from 'react'
import { useLocation, Outlet } from 'react-router-dom'
import { Sidebar } from './sidebar.tsx'
import { Navbar } from './navbar.tsx'
import { Footer } from './footer.tsx'
import { MenuItem } from './menu-item.tsx'

interface LayoutProps {
    children?: React.ReactNode
}

export function Layout({ children }: LayoutProps) {
    const { pathname } = useLocation()
    const [isMenuOpen, setIsMenuOpen] = useState(false)

    useEffect(() => {
        setIsMenuOpen(false)
    }, [pathname])

    return (
        <div className="flex h-dvh max-h-dvh antialiased overflow-hidden bg-main">
            {/* Left Sidebar - Desktop Only */}
            <Sidebar />

            {/* Main Content Area */}
            <div className="flex flex-col w-full h-full overflow-x-hidden overflow-y-auto relative bg-pb-graydark lg:rounded-tl-[32px] border-t border-l border-white/5">
                <div className="container w-full mx-auto flex flex-col gap-8 py-8 px-4 lg:px-0">
                    {/* Mobile Menu / Top Navbar */}
                    <Navbar onOpenMenu={() => setIsMenuOpen(true)} />
                    
                    {/* Content */}
                    <div className="flex-1 pb-20">
                        {children || <Outlet />}
                    </div>
                </div>

                {/* Footer */}
                <Footer />
            </div>

            {/* Mobile Menu Overlay (Simulating old project's menu) */}
            {isMenuOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsMenuOpen(false)} />
                    <div className="absolute right-0 top-0 bottom-0 w-72 bg-pb-graymid p-6 flex flex-col gap-6 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold">Menu</h2>
                            <button onClick={() => setIsMenuOpen(false)} className="p-2 text-white">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <nav className="flex flex-col gap-1">
                            {[
                                { text: "Leaderboards", to: "/", icon: "leaderboard" },
                                { text: "Probuilds", to: "/probuilds", icon: "probuilds" },
                                { text: "Champions", to: "/champions", icon: "champions" },
                                { text: "Streams", to: "/streams", icon: "streams", badge: "Live" },
                                { text: "Pros", to: "/pros", icon: "pros" },
                                { text: "Teams", to: "/teams", icon: "teams" },
                                { text: "Leagues", to: "/leagues", icon: "leagues" },
                                { text: "Ghost Players", to: "/ghosts", icon: "ghosts" },
                                { text: "Live Game", to: "/live", icon: "streams", badge: "Live" },
                            ].map((menu, i) => (
                                <MenuItem key={i} {...menu} />
                            ))}
                        </nav>
                    </div>
                </div>
            )}
        </div>
    )
}
