import { Navigate, Outlet } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Spinner } from '@heroui/react'
import { adminApi } from '@/lib/api.ts'
import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'

export function DashboardGuard() {
    const { data, isLoading } = useQuery({
        queryKey: ADMIN_SESSION_QUERY_KEY,
        queryFn: adminApi.me,
        staleTime: 0,
        retry: false,
    })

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
