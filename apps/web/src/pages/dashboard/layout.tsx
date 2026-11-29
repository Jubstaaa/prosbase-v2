import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'

import { RouterScrollRestoration } from '@/components/layout/router-scroll-restoration.tsx'
import { adminApi } from '@/lib/admin-api.ts'
import { ApiError } from '@/lib/api-core.ts'
import { cn } from '@/lib/cn.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'

import { forgetAdminData } from './dashboard.queries.ts'

export function DashboardLayout() {
    const navigate = useNavigate()
    const queryClient = useQueryClient()

    const handleLogout = useCallback(async () => {
        try {
            await adminApi.logout()
        } catch (error) {
            if (!(error instanceof ApiError)) throw error
        }

        await navigate('/dashboard/login')
        queryClient.removeQueries({ queryKey: ADMIN_SESSION_QUERY_KEY })
        forgetAdminData(queryClient)
    }, [navigate, queryClient])

    const navItems = [
        { end: true, label: 'Overview', to: '/dashboard' },
        { label: 'Summoners', to: '/dashboard/assign' },
        { label: 'Players', to: '/dashboard/players' },
        { label: 'Seasons', to: '/dashboard/seasons' },
        { label: 'Pentakills', to: '/dashboard/pentakills' },
        { label: 'Pentakill Videos', to: '/dashboard/pentakill-videos' },
        { label: 'Profile Requests', to: '/dashboard/profile-requests' },
    ]

    return (
        <div className="h-screen bg-pb-graydark overflow-hidden">
            <RouterScrollRestoration />
            <header className="border-b border-white/5 bg-pb-graymid/95 backdrop-blur">
                <div className="container mx-auto flex items-center justify-between px-4 py-4">
                    <div className="flex items-center gap-6">
                        <NavLink
                            className="text-xl font-black tracking-tight text-brand-500"
                            to="/">
                            Prosbase
                        </NavLink>
                        <span className="hidden text-white/20 lg:block">/</span>
                        <span className="text-xs font-black uppercase tracking-[0.22em] text-white/45">
                            Admin Dashboard
                        </span>
                    </div>
                    <button
                        className="h-10 rounded-xl border border-white/5 bg-pb-graydark px-4 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                        onClick={() => void handleLogout()}>
                        Logout
                    </button>
                </div>
            </header>
            <nav className="border-b border-white/5 bg-pb-graymid/40">
                <div className="container mx-auto px-4">
                    <div className="flex gap-2 py-3">
                        {navItems.map(item => (
                            <NavLink
                                className={({ isActive }) =>
                                    cn(
                                        'rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors',
                                        isActive
                                            ? 'border-brand-500/30 bg-brand-500/15 text-brand-500'
                                            : 'border-white/5 bg-pb-graydark text-white/60 hover:text-white'
                                    )
                                }
                                end={item.end ?? false}
                                key={item.to}
                                to={item.to}>
                                {item.label}
                            </NavLink>
                        ))}
                    </div>
                </div>
            </nav>
            <main
                className="h-[calc(100vh-133px)] overflow-y-auto overflow-x-hidden"
                id="scroll-container">
                <div className="container mx-auto px-4 py-8">
                    <Outlet />
                </div>
            </main>
        </div>
    )
}
