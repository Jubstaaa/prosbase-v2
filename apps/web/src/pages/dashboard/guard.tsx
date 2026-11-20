import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Spinner } from '@heroui/react'
import { adminQueries, forgetAdminData } from './dashboard.queries.ts'

export function DashboardGuard() {
    const queryClient = useQueryClient()
    const { data, isLoading } = useQuery(adminQueries.session())
    const isSignedOut = data?.authenticated === false

    // An expired session (a 401 re-checks it) lands here once the page that hit it is unmounted.
    useEffect(() => {
        if (isSignedOut) forgetAdminData(queryClient)
    }, [isSignedOut, queryClient])

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-pb-graydark">
                <Spinner size="lg" color="current" className="text-brand-500" />
            </div>
        )
    }

    if (!data?.authenticated) {
        return <Navigate to="/dashboard/login" replace />
    }

    return <Outlet />
}
