import { useCallback } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/lib/api.ts'

export function DashboardLayout() {
    const navigate = useNavigate()
    const queryClient = useQueryClient()

    const handleLogout = useCallback(async () => {
        await adminApi.logout()
        queryClient.removeQueries({ queryKey: ['admin-auth-me'] })
        navigate('/dashboard/login')
    }, [navigate, queryClient])

    const navItems = [
        { to: '/dashboard', label: 'Overview', end: true },
        { to: '/dashboard/summoners', label: 'Summoners' },
        { to: '/dashboard/assign', label: 'Assign Players' },
        { to: '/dashboard/seasons', label: 'Seasons' },
        { to: '/dashboard/pentakills', label: 'Pentakills' },
        { to: '/dashboard/pentakill-videos', label: 'Pentakill Videos' },
    ]

    return (
        <div className="min-h-screen bg-pb-graydark">
            <header className="border-b border-white/5 bg-pb-graymid">
                <div className="container mx-auto px-4 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-8">
                        <NavLink to="/" className="text-xl font-bold text-brand-500">
                            Prosbase
                        </NavLink>
                        <span className="text-white/30">|</span>
                        <span className="text-sm font-medium text-white/60">Admin Dashboard</span>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="px-4 py-2 text-sm text-white/60 hover:text-white transition-colors"
                    >
                        Logout
                    </button>
                </div>
            </header>
            <nav className="border-b border-white/5 bg-pb-graymid/50">
                <div className="container mx-auto px-4">
                    <div className="flex gap-1">
                        {navItems.map(item => (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                end={item.end}
                                className={({ isActive }) =>
                                    `px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px ${
                                        isActive
                                            ? 'text-brand-500 border-brand-500'
                                            : 'text-white/60 border-transparent hover:text-white'
                                    }`
                                }
                            >
                                {item.label}
                            </NavLink>
                        ))}
                    </div>
                </div>
            </nav>
            <main className="container mx-auto px-4 py-8">
                <Outlet />
            </main>
        </div>
    )
}
