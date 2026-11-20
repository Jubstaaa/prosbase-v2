import { useCallback } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { adminApi, ApiError } from '@/lib/api.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'
import { cn } from '@/lib/utils.ts'
import { forgetAdminData } from './dashboard.queries.ts'
import { RouterScrollRestoration } from '@/components/layout/router-scroll-restoration.tsx'

export function DashboardLayout() {
    const navigate = useNavigate()
    const queryClient = useQueryClient()

    const handleLogout = useCallback(async () => {
        try {
            await adminApi.logout()
        } catch (error) {
            if (!(error instanceof ApiError)) throw error
        }
        // Leave first, so no dashboard page is still mounted to refetch what is removed next.
        await navigate('/dashboard/login')
        queryClient.removeQueries({ queryKey: ADMIN_SESSION_QUERY_KEY })
        forgetAdminData(queryClient)
    }, [navigate, queryClient])

    const navItems = [
        { to: '/dashboard', label: 'Overview', end: true },
        { to: '/dashboard/assign', label: 'Summoners' },
        { to: '/dashboard/players', label: 'Players' },
        { to: '/dashboard/seasons', label: 'Seasons' },
        { to: '/dashboard/pentakills', label: 'Pentakills' },
        { to: '/dashboard/pentakill-videos', label: 'Pentakill Videos' },
        { to: '/dashboard/profile-requests', label: 'Profile Requests' },
    ]

    return (
        <div className="h-screen bg-pb-graydark overflow-hidden">
            <RouterScrollRestoration />
            <header className="border-b border-white/5 bg-pb-graymid/95 backdrop-blur">
                <div className="container mx-auto flex items-center justify-between px-4 py-4">
                    <div className="flex items-center gap-6">
                        <NavLink to="/" className="text-xl font-black tracking-tight text-brand-500">
                            Prosbase
                        </NavLink>
                        <span className="hidden text-white/20 lg:block">/</span>
                        <span className="text-xs font-black uppercase tracking-[0.22em] text-white/45">Admin Dashboard</span>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="h-10 rounded-xl border border-white/5 bg-pb-graydark px-4 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                    >
                        Logout
                    </button>
                </div>
            </header>
            <nav className="border-b border-white/5 bg-pb-graymid/40">
                <div className="container mx-auto px-4">
                    <div className="flex gap-2 py-3">
                        {navItems.map((item) => (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                end={item.end}
                                className={({ isActive }) =>
                                    cn(
                                        'rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors',
                                        isActive
                                            ? 'border-brand-500/30 bg-brand-500/15 text-brand-500'
                                            : 'border-white/5 bg-pb-graydark text-white/60 hover:text-white',
                                    )
                                }
                            >
                                {item.label}
                            </NavLink>
                        ))}
                    </div>
                </div>
            </nav>
            <main id="scroll-container" className="h-[calc(100vh-133px)] overflow-y-auto overflow-x-hidden">
                <div className="container mx-auto px-4 py-8">
                    <Outlet />
                </div>
            </main>
        </div>
    )
}
