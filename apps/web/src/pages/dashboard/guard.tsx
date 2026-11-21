import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Spinner } from '@heroui/react'
import { ErrorMessage } from '@/components/error-message.tsx'
import { adminQueries, forgetAdminData } from './dashboard.queries.ts'

export function DashboardGuard() {
    const queryClient = useQueryClient()
    const { data, isLoading, isError, refetch } = useQuery(adminQueries.session())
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

    // A 401 already reads as signed out; anything else is an outage, not a reason to sign in again.
    if (isError && !data) return <ErrorMessage onRetry={() => void refetch()} />

    if (!data?.authenticated) {
        return <Navigate to="/dashboard/login" replace />
    }

    return <Outlet />
}
