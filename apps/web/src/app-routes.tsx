import type { QueryClient } from '@tanstack/react-query'
import type { RouteObject } from 'react-router'

import { Layout } from './components/layout/layout.tsx'
import { RouteError } from './components/layout/route-error.tsx'
import { Loading } from './components/ui/loading.tsx'
import { dashboardRoutes } from './routes-dashboard.tsx'
import { siteRoutes } from './routes-site.tsx'

export function createRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        {
            children: [
                {
                    children: siteRoutes(queryClient),
                    errorElement: <RouteError />,
                    hydrateFallbackElement: <Loading />,
                },
            ],
            element: <Layout />,
            errorElement: <RouteError />,
        },
        {
            errorElement: <RouteError />,
            hydrateFallbackElement: <Loading />,
            lazy: () =>
                import('./pages/overlay/overlay.tsx').then(m => ({
                    Component: m.OverlayPage,
                })),
            path: 'stream-overlay',
        },
        ...dashboardRoutes,
    ]
}
