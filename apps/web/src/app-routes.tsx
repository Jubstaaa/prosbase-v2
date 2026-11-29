import type { QueryClient } from '@tanstack/react-query'

import {
    type LoaderFunctionArgs,
    Navigate,
    type RouteObject,
} from 'react-router'

import { Layout } from './components/layout/layout.tsx'
import {
    LegacyLolPrefixRedirect,
    LegacyPlayerSlugRedirect,
} from './components/layout/legacy-redirects.tsx'
import { RouteError } from './components/layout/route-error.tsx'
import { Loading } from './components/ui/loading.tsx'
import { esportsQueries } from './features/esports/esports.queries.ts'
import { HomePage } from './pages/home/home.tsx'
import { leagueQueries } from './pages/leagues/league.queries.ts'
import { NotFoundPage } from './pages/not-found/not-found.tsx'
import { playerQueries } from './pages/player/player.queries.ts'
import { teamQueries } from './pages/teams/team.queries.ts'

export function createRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        {
            children: [
                {
                    children: [
                        { element: <HomePage />, index: true },
                        {
                            lazy: () =>
                                import('./pages/leaderboard/leaderboard.tsx').then(
                                    m => ({ Component: m.LeaderboardPage })
                                ),
                            path: 'leaderboards',
                        },
                        {
                            lazy: () =>
                                import('./pages/leaderboard/leaderboard.tsx').then(
                                    m => ({ Component: m.LeaderboardPage })
                                ),
                            path: 'leaderboards/:region',
                        },
                        {
                            children: [
                                {
                                    index: true,
                                    lazy: () =>
                                        import('./pages/player/player-overview.tsx').then(
                                            m => ({
                                                Component: m.PlayerOverviewTab,
                                            })
                                        ),
                                },
                                {
                                    lazy: () =>
                                        import('./pages/player/player-stats.tsx').then(
                                            m => ({
                                                Component: m.PlayerStatsTab,
                                            })
                                        ),
                                    path: 'stats',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/player/player-records.tsx').then(
                                            m => ({
                                                Component: m.PlayerRecordsTab,
                                            })
                                        ),
                                    path: 'records',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/player/player-probuilds-route.tsx').then(
                                            m => ({
                                                Component:
                                                    m.PlayerProbuildsRoute,
                                            })
                                        ),
                                    path: 'probuilds',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/player/player-pentakills.tsx').then(
                                            m => ({
                                                Component:
                                                    m.PlayerPentakillsTab,
                                            })
                                        ),
                                    path: 'pentakills',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/player/player-live-route.tsx').then(
                                            m => ({
                                                Component: m.PlayerLiveRoute,
                                            })
                                        ),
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
                        },
                        {
                            lazy: () =>
                                import('./pages/probuilds/probuilds.tsx').then(
                                    m => ({ Component: m.ProbuildsPage })
                                ),
                            path: 'probuilds',
                        },
                        {
                            lazy: () =>
                                import('./pages/probuilds/probuilds.tsx').then(
                                    m => ({ Component: m.ProbuildsPage })
                                ),
                            path: 'probuilds/patch/:patch',
                        },
                        {
                            lazy: () =>
                                import('./pages/pentakills/pentakills.tsx').then(
                                    m => ({ Component: m.PentakillsPage })
                                ),
                            path: 'pentakills',
                        },
                        {
                            lazy: () =>
                                import('./pages/pros/pros.tsx').then(m => ({
                                    Component: m.ProsPage,
                                })),
                            path: 'pros',
                        },
                        {
                            lazy: () =>
                                import('./pages/pros/pros.tsx').then(m => ({
                                    Component: m.ProsPage,
                                })),
                            path: 'pros/:role',
                        },
                        {
                            lazy: () =>
                                import('./pages/teams/teams.tsx').then(m => ({
                                    Component: m.TeamsPage,
                                })),
                            path: 'teams',
                        },
                        {
                            lazy: () =>
                                import('./pages/teams/team-detail.tsx').then(
                                    m => ({ Component: m.TeamDetailPage })
                                ),
                            loader: prefetch('slug', value =>
                                queryClient
                                    .query(teamQueries.detail(value))
                                    .catch(() => undefined)
                            ),
                            path: 'teams/:slug',
                        },
                        {
                            lazy: () =>
                                import('./pages/champions/champions.tsx').then(
                                    m => ({ Component: m.ChampionsPage })
                                ),
                            path: 'champions',
                        },
                        {
                            lazy: () =>
                                import('./pages/champions/champion-detail.tsx').then(
                                    m => ({ Component: m.ChampionDetailPage })
                                ),
                            path: 'champions/:slug',
                        },
                        {
                            lazy: () =>
                                import('./pages/leagues/leagues.tsx').then(
                                    m => ({ Component: m.LeaguesPage })
                                ),
                            path: 'leagues',
                        },
                        {
                            lazy: () =>
                                import('./pages/leagues/league-detail.tsx').then(
                                    m => ({ Component: m.LeagueDetailPage })
                                ),
                            loader: prefetch('slug', value =>
                                queryClient
                                    .query(leagueQueries.detail(value))
                                    .catch(() => undefined)
                            ),
                            path: 'leagues/:slug',
                        },
                        {
                            lazy: () =>
                                import('./pages/streams/streams.tsx').then(
                                    m => ({ Component: m.StreamsPage })
                                ),
                            path: 'streams',
                        },
                        {
                            lazy: () =>
                                import('./pages/live-game/live-game.tsx').then(
                                    m => ({ Component: m.LiveGamePage })
                                ),
                            path: 'live',
                        },
                        {
                            lazy: () =>
                                import('./pages/esports/esports.tsx').then(
                                    m => ({ Component: m.EsportsPage })
                                ),
                            path: 'esports',
                        },
                        {
                            lazy: () =>
                                import('./pages/esports/esports-match.tsx').then(
                                    m => ({ Component: m.EsportsMatchPage })
                                ),
                            loader: prefetch('matchId', value =>
                                queryClient
                                    .query(esportsQueries.match(value))
                                    .catch(() => undefined)
                            ),
                            path: 'esports/match/:matchId',
                        },
                        {
                            lazy: () =>
                                import('./pages/ghosts/ghosts.tsx').then(m => ({
                                    Component: m.GhostsPage,
                                })),
                            path: 'ghosts',
                        },
                        {
                            lazy: () =>
                                import('./pages/create-profile/create-profile.tsx').then(
                                    m => ({ Component: m.CreateProfilePage })
                                ),
                            path: 'create-profile',
                        },
                        {
                            lazy: () =>
                                import('./pages/search/search.tsx').then(m => ({
                                    Component: m.SearchPage,
                                })),
                            path: 'search',
                        },
                        {
                            lazy: () =>
                                import('./pages/about/about.tsx').then(m => ({
                                    Component: m.AboutPage,
                                })),
                            path: 'about',
                        },
                        {
                            lazy: () =>
                                import('./pages/legal/privacy-policy.tsx').then(
                                    m => ({ Component: m.PrivacyPolicyPage })
                                ),
                            path: 'privacy-policy',
                        },
                        {
                            lazy: () =>
                                import('./pages/legal/terms-of-service.tsx').then(
                                    m => ({ Component: m.TermsOfServicePage })
                                ),
                            path: 'terms-of-service',
                        },
                        {
                            lazy: () =>
                                import('./pages/legal/cookies.tsx').then(m => ({
                                    Component: m.CookiesPage,
                                })),
                            path: 'cookies',
                        },
                        { element: <LegacyLolPrefixRedirect />, path: 'lol/*' },
                        {
                            element: <LegacyPlayerSlugRedirect />,
                            path: ':slug',
                        },
                        { element: <NotFoundPage />, path: '*' },
                    ],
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
                                                Component:
                                                    m.DashboardOverviewPage,
                                            })
                                        ),
                                },
                                {
                                    element: (
                                        <Navigate
                                            replace
                                            to="/dashboard/assign"
                                        />
                                    ),
                                    path: 'summoners',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/dashboard/assign/assign.tsx').then(
                                            m => ({
                                                Component:
                                                    m.DashboardAssignPage,
                                            })
                                        ),
                                    path: 'assign',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/dashboard/players/players.tsx').then(
                                            m => ({
                                                Component:
                                                    m.DashboardPlayersPage,
                                            })
                                        ),
                                    path: 'players',
                                },
                                {
                                    lazy: () =>
                                        import('./pages/dashboard/seasons/seasons.tsx').then(
                                            m => ({
                                                Component:
                                                    m.DashboardSeasonsPage,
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
}

function prefetch(name: string, start: (param: string) => Promise<unknown>) {
    return ({ params }: LoaderFunctionArgs) => {
        const param = params[name]
        if (param) void start(param)
        return null
    }
}
