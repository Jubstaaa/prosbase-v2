import { Spinner } from '@heroui/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router'

import { ErrorMessage } from '@/components/shared/error-message.tsx'

import { adminQueries, forgetAdminData } from './dashboard.queries.ts'

export function DashboardGuard() {
    const queryClient = useQueryClient()
    const { data, isError, isLoading, refetch } = useQuery(
        adminQueries.session()
    )
    const isSignedOut = data?.authenticated === false

    useEffect(() => {
        if (isSignedOut) forgetAdminData(queryClient)
    }, [isSignedOut, queryClient])

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-pb-graydark">
                <Spinner className="text-brand-500" color="current" size="lg" />
            </div>
        )
    }

    if (isError && !data) return <ErrorMessage onRetry={() => void refetch()} />

    if (!data?.authenticated) {
        return <Navigate replace to="/dashboard/login" />
    }

    return <Outlet />
}
