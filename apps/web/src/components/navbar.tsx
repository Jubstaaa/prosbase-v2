import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { Logo } from './logo.tsx'
import { Icon } from './icons.tsx'
import { MenuItem } from './menu-item.tsx'

const MENUS = [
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

interface NavbarProps {
    onOpenMenu: () => void
}

export function Navbar({ onOpenMenu }: NavbarProps) {
    const navigate = useNavigate()
    const [query, setQuery] = useState('')

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault()
        if (query.trim()) {
            navigate(`/search?q=${encodeURIComponent(query.trim())}`)
            setQuery('')
        }
    }

    return (
        <div className="lg:hidden flex items-center justify-between mb-8">
            <Logo />
            
            <div className="flex gap-4 items-center">
                {/* Mobile Search Button or Input can go here, following old project style */}
                <button 
                    onClick={onOpenMenu}
                    className="p-2 text-white/70 hover:text-white transition-colors"
                >
                    <Icon type="hamburger" className="w-6 h-6" />
                </button>
            </div>
        </div>
    )
}
