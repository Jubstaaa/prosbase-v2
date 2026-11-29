import type { QueryClient } from '@tanstack/react-query'
import type { RouteObject } from 'react-router'

import { playerQueries } from './pages/player/player.queries.ts'
import { prefetch } from './routes-prefetch.ts'

export function playerRoute(queryClient: QueryClient): RouteObject {
    return {
        children: [
            {
                index: true,
                lazy: () =>
                    import('./pages/player/player-overview.tsx').then(m => ({
                        Component: m.PlayerOverviewTab,
                    })),
            },
            {
                lazy: () =>
                    import('./pages/player/player-stats.tsx').then(m => ({
                        Component: m.PlayerStatsTab,
                    })),
                path: 'stats',
            },
            {
                lazy: () =>
                    import('./pages/player/player-records.tsx').then(m => ({
                        Component: m.PlayerRecordsTab,
                    })),
                path: 'records',
            },
            {
                lazy: () =>
                    import('./pages/player/player-probuilds-route.tsx').then(
                        m => ({
                            Component: m.PlayerProbuildsRoute,
                        })
                    ),
                path: 'probuilds',
            },
            {
                lazy: () =>
                    import('./pages/player/player-pentakills.tsx').then(m => ({
                        Component: m.PlayerPentakillsTab,
                    })),
                path: 'pentakills',
            },
            {
                lazy: () =>
                    import('./pages/player/player-live-route.tsx').then(m => ({
                        Component: m.PlayerLiveRoute,
                    })),
                path: 'live',
            },
        ],
        lazy: () =>
            import('./pages/player/player.tsx').then(m => ({
                Component: m.PlayerPage,
            })),
        loader: prefetch('slug', value =>
            queryClient
                .query(playerQueries.detail(value))
                .catch(() => undefined)
        ),
        path: 'player/:slug',
    }
}
