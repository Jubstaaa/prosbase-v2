export { RouteError as ErrorBoundary } from '@/components/layout/route-error.tsx'
export { Loading as HydrateFallback } from '@/components/shared/loading.tsx'
export { DashboardLoginPage as default } from '@/pages/dashboard/login.tsx'

export function clientLoader() {
    return null
}

clientLoader.hydrate = true as const
