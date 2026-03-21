import { useState, useCallback } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils.ts'

const NAV_ITEMS = [
    { to: '/', label: 'Leaderboard' },
    { to: '/probuilds', label: 'Probuilds' },
    { to: '/streams', label: 'Streams' },
    { to: '/live', label: 'Live Game' },
    { to: '/ghosts', label: 'Ghosts' },
]

export function Navbar() {
    const navigate = useNavigate()

    const [query, setQuery] = useState('')
    const [mobileOpen, setMobileOpen] = useState(false)

    const handleSearch = useCallback(
        (e: React.FormEvent) => {
            e.preventDefault()
            if (query.trim()) {
                navigate(`/search?q=${encodeURIComponent(query.trim())}`)
                setQuery('')
            }
        },
        [query, navigate],
    )

    return (
        <nav className="bg-dark-800 border-b border-dark-600 sticky top-0 z-50">
            <div className="max-w-[1400px] mx-auto px-4 h-16 flex items-center justify-between gap-4">
                <Link to="/" className="text-xl font-bold text-brand-500 shrink-0">
                    PROSBASE
                </Link>

                <div className="hidden md:flex items-center gap-1">
                    {NAV_ITEMS.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            className={({ isActive }) =>
                                cn(
                                    'px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                                    isActive
                                        ? 'bg-brand-500/15 text-brand-500'
                                        : 'text-gray-400 hover:text-white hover:bg-dark-700',
                                )
                            }
                            end={item.to === '/'}
                        >
                            {item.label}
                        </NavLink>
                    ))}
                </div>

                <form onSubmit={handleSearch} className="hidden sm:block flex-1 max-w-xs">
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search players, teams..."
                        className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 transition-colors"
                    />
                </form>

                <button
                    type="button"
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="md:hidden text-gray-400 hover:text-white p-2"
                >
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        {mobileOpen ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                        )}
                    </svg>
                </button>
            </div>

            {mobileOpen && (
                <div className="md:hidden border-t border-dark-600 px-4 py-3 space-y-1">
                    {NAV_ITEMS.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            onClick={() => setMobileOpen(false)}
                            className={({ isActive }) =>
                                cn(
                                    'block px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                                    isActive
                                        ? 'bg-brand-500/15 text-brand-500'
                                        : 'text-gray-400 hover:text-white hover:bg-dark-700',
                                )
                            }
                            end={item.to === '/'}
                        >
                            {item.label}
                        </NavLink>
                    ))}
                    <form onSubmit={handleSearch} className="sm:hidden pt-2">
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search players, teams..."
                            className="w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
                        />
                    </form>
                </div>
            )}
        </nav>
    )
}
