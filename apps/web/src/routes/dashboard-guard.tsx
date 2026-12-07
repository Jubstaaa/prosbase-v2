export { RouteError as ErrorBoundary } from '@/components/layout/route-error.tsx'
export { Loading as HydrateFallback } from '@/components/shared/loading.tsx'
export { DashboardGuard as default } from '@/pages/dashboard/guard.tsx'

export function clientLoader() {
    return null
}

clientLoader.hydrate = true as const
