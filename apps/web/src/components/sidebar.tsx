import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { useDebounce } from 'use-debounce'
import { Logo } from './logo.tsx'
import { MenuItem } from './menu-item.tsx'
import { Icon } from './icons.tsx'

export const MENUS = [
    { text: "Leaderboards", to: "/", icon: "leaderboard" },
    { text: "Probuilds", to: "/probuilds", icon: "probuilds" },
    { text: "Champions", to: "/champions", icon: "champions" },
    { text: "Streams", to: "/streams", icon: "streams", badge: "Live" },
    { text: "Pros", to: "/pros", icon: "pros" },
    { text: "Teams", to: "/teams", icon: "teams" },
    { text: "Leagues", to: "/leagues", icon: "leagues" },
    { text: "Ghost Players", to: "/ghosts", icon: "ghosts" },
    { text: "Live Game", to: "/live", icon: "streams", badge: "Live" },
]

export function Sidebar() {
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
            return
        }

        if (location.pathname === '/search' && currentQuery.length > 0) {
            navigate('/search', { replace: true })
        }
    }, [debouncedQuery, navigate, location.pathname, searchQuery])

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault()
        if (query.trim()) {
            navigate(`/search?q=${encodeURIComponent(query.trim())}`)
        }
    }

    return (
        <aside className="w-64 p-8 hidden lg:flex flex-col justify-start max-h-screen overflow-y-auto gap-12 bg-main shrink-0">
            <Logo />
            
            <div className="flex flex-col gap-8">
                {/* Menu List */}
                <div className="flex flex-col gap-1">
                    {MENUS.map((menu, i) => (
                        <MenuItem key={i} {...menu} />
                    ))}
                </div>

                {/* Sidebar Search */}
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
            </div>
        </aside>
    )
}
