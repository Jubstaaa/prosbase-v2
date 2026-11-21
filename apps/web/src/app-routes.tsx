import type { QueryClient } from '@tanstack/react-query'
import { Navigate, type LoaderFunctionArgs, type RouteObject } from 'react-router'
import { Layout } from './components/layout/layout.tsx'
import { LegacyLolPrefixRedirect, LegacyPlayerSlugRedirect } from './components/layout/legacy-redirects.tsx'
import { Loading } from './components/loading.tsx'
import { RouteError } from './components/layout/route-error.tsx'
import { esportsQueries } from './features/esports/esports.queries.ts'
import { HomePage } from './pages/home/home.tsx'
import { leagueQueries } from './pages/leagues/league.queries.ts'
import { NotFoundPage } from './pages/not-found/not-found.tsx'
import { playerQueries } from './pages/player/player.queries.ts'
import { teamQueries } from './pages/teams/team.queries.ts'

// Every screen is its own chunk so a visitor downloads only the page they opened. The layout,
// NotFoundPage and the home page stay in the entry: every route renders the first two, and most
// visits land on the third. A deploy replaces the hashed chunks; a tab opened before it recovers
// through lib/stale-chunks.ts, which listens for the failed import.
// Starts the page's main query while the router downloads its code, so data and code load in
// parallel instead of one after the other. It does not wait: the page shows its own loading and
// error states, and a failed prefetch is retried by the page's query.
function prefetch(name: string, start: (param: string) => Promise<void>) {
    return ({ params }: LoaderFunctionArgs) => {
        const param = params[name]
        if (param) void start(param)
        return null
    }
}

export function createRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        {
            element: <Layout />,
            errorElement: <RouteError />,
            children: [
                {
                    errorElement: <RouteError />,
                    // Below the layout, so its navigation shows while a page's code downloads.
                    hydrateFallbackElement: <Loading />,
                    children: [
                        { index: true, element: <HomePage /> },
                        {
                            path: 'leaderboards',
                            lazy: () => import('./pages/leaderboard/leaderboard.tsx').then((m) => ({ Component: m.LeaderboardPage })),
                        },
                        {
                            path: 'leaderboards/:region',
                            lazy: () => import('./pages/leaderboard/leaderboard.tsx').then((m) => ({ Component: m.LeaderboardPage })),
                        },
                        {
                            path: 'player/:slug',
                            loader: prefetch('slug', (value) => queryClient.prefetchQuery(playerQueries.detail(value))),
                            lazy: () => import('./pages/player/player.tsx').then((m) => ({ Component: m.PlayerPage })),
                            children: [
                                {
                                    index: true,
                                    lazy: () =>
                                        import('./pages/player/player-overview.tsx').then((m) => ({ Component: m.PlayerOverviewTab })),
                                },
                                {
                                    path: 'stats',
                                    lazy: () => import('./pages/player/player-stats.tsx').then((m) => ({ Component: m.PlayerStatsTab })),
                                },
                                {
                                    path: 'records',
                                    lazy: () =>
                                        import('./pages/player/player-records.tsx').then((m) => ({ Component: m.PlayerRecordsTab })),
                                },
                                {
                                    path: 'probuilds',
                                    lazy: () =>
                                        import('./pages/player/player-probuilds-route.tsx').then((m) => ({
                                            Component: m.PlayerProbuildsRoute,
                                        })),
                                },
                                {
                                    path: 'pentakills',
                                    lazy: () =>
                                        import('./pages/player/player-pentakills.tsx').then((m) => ({ Component: m.PlayerPentakillsTab })),
                                },
                                {
                                    path: 'live',
                                    lazy: () =>
                                        import('./pages/player/player-live-route.tsx').then((m) => ({ Component: m.PlayerLiveRoute })),
                                },
                            ],
                        },
                        {
                            path: 'probuilds',
                            lazy: () => import('./pages/probuilds/probuilds.tsx').then((m) => ({ Component: m.ProbuildsPage })),
                        },
                        {
                            path: 'probuilds/patch/:patch',
                            lazy: () => import('./pages/probuilds/probuilds.tsx').then((m) => ({ Component: m.ProbuildsPage })),
                        },
                        {
                            path: 'pentakills',
                            lazy: () => import('./pages/pentakills/pentakills.tsx').then((m) => ({ Component: m.PentakillsPage })),
                        },
                        { path: 'pros', lazy: () => import('./pages/pros/pros.tsx').then((m) => ({ Component: m.ProsPage })) },
                        { path: 'pros/:role', lazy: () => import('./pages/pros/pros.tsx').then((m) => ({ Component: m.ProsPage })) },
                        { path: 'teams', lazy: () => import('./pages/teams/teams.tsx').then((m) => ({ Component: m.TeamsPage })) },
                        {
                            path: 'teams/:slug',
                            loader: prefetch('slug', (value) => queryClient.prefetchQuery(teamQueries.detail(value))),
                            lazy: () => import('./pages/teams/team-detail.tsx').then((m) => ({ Component: m.TeamDetailPage })),
                        },
                        {
                            path: 'champions',
                            lazy: () => import('./pages/champions/champions.tsx').then((m) => ({ Component: m.ChampionsPage })),
                        },
                        {
                            path: 'champions/:slug',
                            lazy: () => import('./pages/champions/champion-detail.tsx').then((m) => ({ Component: m.ChampionDetailPage })),
                        },
                        { path: 'leagues', lazy: () => import('./pages/leagues/leagues.tsx').then((m) => ({ Component: m.LeaguesPage })) },
                        {
                            path: 'leagues/:slug',
                            loader: prefetch('slug', (value) => queryClient.prefetchQuery(leagueQueries.detail(value))),
                            lazy: () => import('./pages/leagues/league-detail.tsx').then((m) => ({ Component: m.LeagueDetailPage })),
                        },
                        { path: 'streams', lazy: () => import('./pages/streams/streams.tsx').then((m) => ({ Component: m.StreamsPage })) },
                        {
                            path: 'live',
                            lazy: () => import('./pages/live-game/live-game.tsx').then((m) => ({ Component: m.LiveGamePage })),
                        },
                        { path: 'esports', lazy: () => import('./pages/esports/esports.tsx').then((m) => ({ Component: m.EsportsPage })) },
                        {
                            path: 'esports/match/:matchId',
                            loader: prefetch('matchId', (value) => queryClient.prefetchQuery(esportsQueries.match(value))),
                            lazy: () => import('./pages/esports/esports-match.tsx').then((m) => ({ Component: m.EsportsMatchPage })),
                        },
                        { path: 'ghosts', lazy: () => import('./pages/ghosts/ghosts.tsx').then((m) => ({ Component: m.GhostsPage })) },
                        {
                            path: 'create-profile',
                            lazy: () =>
                                import('./pages/create-profile/create-profile.tsx').then((m) => ({ Component: m.CreateProfilePage })),
                        },
                        { path: 'search', lazy: () => import('./pages/search/search.tsx').then((m) => ({ Component: m.SearchPage })) },
                        { path: 'about', lazy: () => import('./pages/about/about.tsx').then((m) => ({ Component: m.AboutPage })) },
                        {
                            path: 'privacy-policy',
                            lazy: () => import('./pages/legal/privacy-policy.tsx').then((m) => ({ Component: m.PrivacyPolicyPage })),
                        },
                        {
                            path: 'terms-of-service',
                            lazy: () => import('./pages/legal/terms-of-service.tsx').then((m) => ({ Component: m.TermsOfServicePage })),
                        },
                        { path: 'cookies', lazy: () => import('./pages/legal/cookies.tsx').then((m) => ({ Component: m.CookiesPage })) },
                        { path: 'lol/*', element: <LegacyLolPrefixRedirect /> },
                        { path: ':slug', element: <LegacyPlayerSlugRedirect /> },
                        { path: '*', element: <NotFoundPage /> },
                    ],
                },
            ],
        },
        {
            path: 'stream-overlay',
            errorElement: <RouteError />,
            hydrateFallbackElement: <Loading />,
            lazy: () => import('./pages/overlay/overlay.tsx').then((m) => ({ Component: m.OverlayPage })),
        },
        {
            path: 'dashboard/login',
            errorElement: <RouteError />,
            hydrateFallbackElement: <Loading />,
            lazy: () => import('./pages/dashboard/login.tsx').then((m) => ({ Component: m.DashboardLoginPage })),
        },
        {
            path: 'dashboard',
            errorElement: <RouteError />,
            hydrateFallbackElement: <Loading />,
            lazy: () => import('./pages/dashboard/guard.tsx').then((m) => ({ Component: m.DashboardGuard })),
            children: [
                {
                    lazy: () => import('./pages/dashboard/layout.tsx').then((m) => ({ Component: m.DashboardLayout })),
                    children: [
                        {
                            errorElement: <RouteError />,
                            hydrateFallbackElement: <Loading />,
                            children: [
                                {
                                    index: true,
                                    lazy: () =>
                                        import('./pages/dashboard/overview.tsx').then((m) => ({ Component: m.DashboardOverviewPage })),
                                },
                                { path: 'summoners', element: <Navigate to="/dashboard/assign" replace /> },
                                {
                                    path: 'assign',
                                    lazy: () =>
                                        import('./pages/dashboard/assign/assign.tsx').then((m) => ({ Component: m.DashboardAssignPage })),
                                },
                                {
                                    path: 'players',
                                    lazy: () =>
                                        import('./pages/dashboard/players/players.tsx').then((m) => ({
                                            Component: m.DashboardPlayersPage,
                                        })),
                                },
                                {
                                    path: 'seasons',
                                    lazy: () =>
                                        import('./pages/dashboard/seasons/seasons.tsx').then((m) => ({
                                            Component: m.DashboardSeasonsPage,
                                        })),
                                },
                                {
                                    path: 'pentakills',
                                    lazy: () =>
                                        import('./pages/dashboard/pentakills/pentakills.tsx').then((m) => ({
                                            Component: m.DashboardPentakillsPage,
                                        })),
                                },
                                {
                                    path: 'pentakill-videos',
                                    lazy: () =>
                                        import('./pages/dashboard/pentakill-videos/pentakill-videos.tsx').then((m) => ({
                                            Component: m.DashboardPentakillVideosPage,
                                        })),
                                },
                                {
                                    path: 'profile-requests',
                                    lazy: () =>
                                        import('./pages/dashboard/profile-requests/profile-requests.tsx').then((m) => ({
                                            Component: m.DashboardProfileRequestsPage,
                                        })),
                                },
                            ],
                        },
                    ],
                },
            ],
        },
    ]
}
