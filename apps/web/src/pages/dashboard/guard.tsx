import { Navigate, Outlet } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/lib/api.ts'

export function DashboardGuard() {
    const { data, isLoading } = useQuery({
        queryKey: ['admin-auth-me'],
        queryFn: adminApi.me,
        staleTime: 0,
        retry: false,
    })

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-pb-graydark">
                <div className="animate-pulse text-white/50">Loading...</div>
            </div>
        )
    }

    if (!data?.authenticated) {
        return <Navigate to="/dashboard/login" replace />
    }

    return <Outlet />
}
