import { Navigate, type RouteObject } from 'react-router'

import { RouteError } from './components/layout/route-error.tsx'
import { Loading } from './components/ui/loading.tsx'

export const dashboardRoutes: RouteObject[] = [
    {
        errorElement: <RouteError />,
        hydrateFallbackElement: <Loading />,
        lazy: () =>
            import('./pages/dashboard/login.tsx').then(m => ({
                Component: m.DashboardLoginPage,
            })),
        path: 'dashboard/login',
    },
    {
        children: [
            {
                children: [
                    {
                        children: [
                            {
                                index: true,
                                lazy: () =>
                                    import('./pages/dashboard/overview.tsx').then(
                                        m => ({
                                            Component: m.DashboardOverviewPage,
                                        })
                                    ),
                            },
                            {
                                element: (
                                    <Navigate replace to="/dashboard/assign" />
                                ),
                                path: 'summoners',
                            },
                            {
                                lazy: () =>
                                    import('./pages/dashboard/assign/assign.tsx').then(
                                        m => ({
                                            Component: m.DashboardAssignPage,
                                        })
                                    ),
                                path: 'assign',
                            },
                            {
                                lazy: () =>
                                    import('./pages/dashboard/players/players.tsx').then(
                                        m => ({
                                            Component: m.DashboardPlayersPage,
                                        })
                                    ),
                                path: 'players',
                            },
                            {
                                lazy: () =>
                                    import('./pages/dashboard/seasons/seasons.tsx').then(
                                        m => ({
                                            Component: m.DashboardSeasonsPage,
                                        })
                                    ),
                                path: 'seasons',
                            },
                            {
                                lazy: () =>
                                    import('./pages/dashboard/pentakills/pentakills.tsx').then(
                                        m => ({
                                            Component:
                                                m.DashboardPentakillsPage,
                                        })
                                    ),
                                path: 'pentakills',
                            },
                            {
                                lazy: () =>
                                    import('./pages/dashboard/pentakill-videos/pentakill-videos.tsx').then(
                                        m => ({
                                            Component:
                                                m.DashboardPentakillVideosPage,
                                        })
                                    ),
                                path: 'pentakill-videos',
                            },
                            {
                                lazy: () =>
                                    import('./pages/dashboard/profile-requests/profile-requests.tsx').then(
                                        m => ({
                                            Component:
                                                m.DashboardProfileRequestsPage,
                                        })
                                    ),
                                path: 'profile-requests',
                            },
                        ],
                        errorElement: <RouteError />,
                        hydrateFallbackElement: <Loading />,
                    },
                ],
                lazy: () =>
                    import('./pages/dashboard/layout.tsx').then(m => ({
                        Component: m.DashboardLayout,
                    })),
            },
        ],
        errorElement: <RouteError />,
        hydrateFallbackElement: <Loading />,
        lazy: () =>
            import('./pages/dashboard/guard.tsx').then(m => ({
                Component: m.DashboardGuard,
            })),
        path: 'dashboard',
    },
]
