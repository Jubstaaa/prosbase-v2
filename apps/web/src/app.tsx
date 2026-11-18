import { Suspense, lazy } from 'react'
import { Navigate, createBrowserRouter, RouterProvider, useLocation, useParams } from 'react-router-dom'
import { Layout } from './components/layout.tsx'
import { Loading } from './components/loading.tsx'
import { RouteError } from './components/route-error.tsx'
import { HomePage } from './pages/home/home.tsx'
import { LeaderboardPage } from './pages/leaderboard/leaderboard.tsx'
import { PlayerPage } from './pages/player/player.tsx'
import { PlayerOverviewTab } from './pages/player/player-overview.tsx'
import { PlayerRecordsTab } from './pages/player/player-records.tsx'
import { PlayerStatsTab } from './pages/player/player-stats.tsx'
import { PlayerPentakillsTab } from './pages/player/player-pentakills.tsx'
import { PlayerProbuildsRoute } from './pages/player/player-probuilds-route.tsx'
import { PlayerLiveRoute } from './pages/player/player-live-route.tsx'
import { ProbuildsPage } from './pages/probuilds/probuilds.tsx'
import { PentakillsPage } from './pages/pentakills/pentakills.tsx'
import { StreamsPage } from './pages/streams/streams.tsx'
import { LiveGamePage } from './pages/live-game/live-game.tsx'
import { EsportsPage } from './pages/esports/esports.tsx'
import { EsportsMatchPage } from './pages/esports/esports-match.tsx'
import { GhostsPage } from './pages/ghosts/ghosts.tsx'
import { ProsPage } from './pages/pros/pros.tsx'
import { TeamsPage } from './pages/teams/teams.tsx'
import { ChampionsPage } from './pages/champions/champions.tsx'
import { ChampionDetailPage } from './pages/champions/champion-detail.tsx'
import { LeaguesPage } from './pages/leagues/leagues.tsx'
import { LeagueDetailPage } from './pages/leagues/league-detail.tsx'
import { TeamDetailPage } from './pages/teams/team-detail.tsx'
import { CreateProfilePage } from './pages/create-profile/create-profile.tsx'
import { SearchPage } from './pages/search/search.tsx'
import { NotFoundPage } from './pages/not-found/not-found.tsx'

// Admin, overlay and legal screens are not part of the visitor path; loading them
// lazily keeps the admin UI out of the bundle every visitor downloads.
const OverlayPage = lazy(() => import('./pages/overlay/overlay.tsx').then((m) => ({ default: m.OverlayPage })))
const DashboardLoginPage = lazy(() => import('./pages/dashboard/login.tsx').then((m) => ({ default: m.DashboardLoginPage })))
const DashboardGuard = lazy(() => import('./pages/dashboard/guard.tsx').then((m) => ({ default: m.DashboardGuard })))
const DashboardLayout = lazy(() => import('./pages/dashboard/layout.tsx').then((m) => ({ default: m.DashboardLayout })))
const DashboardOverviewPage = lazy(() => import('./pages/dashboard/overview.tsx').then((m) => ({ default: m.DashboardOverviewPage })))
const DashboardAssignPage = lazy(() => import('./pages/dashboard/assign.tsx').then((m) => ({ default: m.DashboardAssignPage })))
const DashboardPlayersPage = lazy(() => import('./pages/dashboard/players.tsx').then((m) => ({ default: m.DashboardPlayersPage })))
const DashboardPentakillsPage = lazy(() => import('./pages/dashboard/pentakills.tsx').then((m) => ({ default: m.DashboardPentakillsPage })))
const DashboardPentakillVideosPage = lazy(() =>
    import('./pages/dashboard/pentakill-videos.tsx').then((m) => ({ default: m.DashboardPentakillVideosPage })),
)
const DashboardProfileRequestsPage = lazy(() =>
    import('./pages/dashboard/profile-requests.tsx').then((m) => ({ default: m.DashboardProfileRequestsPage })),
)
const DashboardSeasonsPage = lazy(() => import('./pages/dashboard/seasons.tsx').then((m) => ({ default: m.DashboardSeasonsPage })))
const AboutPage = lazy(() => import('./pages/about/about.tsx').then((m) => ({ default: m.AboutPage })))
const PrivacyPolicyPage = lazy(() => import('./pages/legal/privacy-policy.tsx').then((m) => ({ default: m.PrivacyPolicyPage })))
const TermsOfServicePage = lazy(() => import('./pages/legal/terms-of-service.tsx').then((m) => ({ default: m.TermsOfServicePage })))
const CookiesPage = lazy(() => import('./pages/legal/cookies.tsx').then((m) => ({ default: m.CookiesPage })))

function deferred(element: React.ReactNode) {
    return <Suspense fallback={<Loading />}>{element}</Suspense>
}

function LegacyPlayerSlugRedirect() {
    const { slug } = useParams<{ slug: string }>()
    const location = useLocation()

    if (!slug) return <NotFoundPage />

    return <Navigate to={`/player/${slug}${location.search}${location.hash}`} replace />
}

function LegacyLolPrefixRedirect() {
    const location = useLocation()
    const nextPath = location.pathname.replace(/^\/lol(?=\/|$)/, '') || '/'
    return <Navigate to={`${nextPath}${location.search}${location.hash}`} replace />
}

const router = createBrowserRouter([
    {
        element: <Layout />,
        errorElement: <RouteError />,
        children: [
            {
                errorElement: <RouteError />,
                children: [
                    { index: true, element: <HomePage /> },
                    { path: 'leaderboards', element: <LeaderboardPage /> },
                    { path: 'leaderboards/:region', element: <LeaderboardPage /> },
                    {
                        path: 'player/:slug',
                        element: <PlayerPage />,
                        children: [
                            { index: true, element: <PlayerOverviewTab /> },
                            { path: 'stats', element: <PlayerStatsTab /> },
                            { path: 'records', element: <PlayerRecordsTab /> },
                            { path: 'probuilds', element: <PlayerProbuildsRoute /> },
                            { path: 'pentakills', element: <PlayerPentakillsTab /> },
                            { path: 'live', element: <PlayerLiveRoute /> },
                        ],
                    },
                    { path: 'probuilds', element: <ProbuildsPage /> },
                    { path: 'probuilds/patch/:patch', element: <ProbuildsPage /> },
                    { path: 'pentakills', element: <PentakillsPage /> },
                    { path: 'pros', element: <ProsPage /> },
                    { path: 'pros/:role', element: <ProsPage /> },
                    { path: 'teams', element: <TeamsPage /> },
                    { path: 'teams/:slug', element: <TeamDetailPage /> },
                    { path: 'champions', element: <ChampionsPage /> },
                    { path: 'champions/:slug', element: <ChampionDetailPage /> },
                    { path: 'leagues', element: <LeaguesPage /> },
                    { path: 'leagues/:slug', element: <LeagueDetailPage /> },
                    { path: 'streams', element: <StreamsPage /> },
                    { path: 'live', element: <LiveGamePage /> },
                    { path: 'esports', element: <EsportsPage /> },
                    { path: 'esports/match/:matchId', element: <EsportsMatchPage /> },
                    { path: 'ghosts', element: <GhostsPage /> },
                    { path: 'create-profile', element: <CreateProfilePage /> },
                    { path: 'search', element: <SearchPage /> },
                    { path: 'about', element: deferred(<AboutPage />) },
                    { path: 'privacy-policy', element: deferred(<PrivacyPolicyPage />) },
                    { path: 'terms-of-service', element: deferred(<TermsOfServicePage />) },
                    { path: 'cookies', element: deferred(<CookiesPage />) },
                    { path: 'lol/*', element: <LegacyLolPrefixRedirect /> },
                    { path: ':slug', element: <LegacyPlayerSlugRedirect /> },
                    { path: '*', element: <NotFoundPage /> },
                ],
            },
        ],
    },
    {
        path: 'stream-overlay',
        element: deferred(<OverlayPage />),
        errorElement: <RouteError />,
    },
    {
        path: 'dashboard/login',
        element: deferred(<DashboardLoginPage />),
        errorElement: <RouteError />,
    },
    {
        path: 'dashboard',
        element: deferred(<DashboardGuard />),
        errorElement: <RouteError />,
        children: [
            {
                element: deferred(<DashboardLayout />),
                children: [
                    {
                        errorElement: <RouteError />,
                        children: [
                            { index: true, element: deferred(<DashboardOverviewPage />) },
                            { path: 'summoners', element: <Navigate to="/dashboard/assign" replace /> },
                            { path: 'assign', element: deferred(<DashboardAssignPage />) },
                            { path: 'players', element: deferred(<DashboardPlayersPage />) },
                            { path: 'seasons', element: deferred(<DashboardSeasonsPage />) },
                            { path: 'pentakills', element: deferred(<DashboardPentakillsPage />) },
                            { path: 'pentakill-videos', element: deferred(<DashboardPentakillVideosPage />) },
                            { path: 'profile-requests', element: deferred(<DashboardProfileRequestsPage />) },
                        ],
                    },
                ],
            },
        ],
    },
])

export function App() {
    return (
        <div className="bg-background">
            <RouterProvider router={router} />
        </div>
    )
}
