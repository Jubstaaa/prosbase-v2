import { Suspense, lazy } from 'react'
import { Navigate, createBrowserRouter, useLocation, useParams } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from './components/layout/layout.tsx'
import { Loading } from './components/loading.tsx'
import { RouteError } from './components/layout/route-error.tsx'
import { NotFoundPage } from './pages/not-found/not-found.tsx'
import { HomePage } from './pages/home/home.tsx'

// Every screen is its own chunk so a visitor downloads only the page they opened; on a
// phone the full set cost seconds of first paint. The layout and NotFoundPage stay in the
// entry because every route renders them, and the home page because it is where most
// visits land: lazy, its chunk only starts loading after the entry has run.
const LeaderboardPage = lazy(() => import('./pages/leaderboard/leaderboard.tsx').then((m) => ({ default: m.LeaderboardPage })))
const PlayerPage = lazy(() => import('./pages/player/player.tsx').then((m) => ({ default: m.PlayerPage })))
const PlayerOverviewTab = lazy(() => import('./pages/player/player-overview.tsx').then((m) => ({ default: m.PlayerOverviewTab })))
const PlayerRecordsTab = lazy(() => import('./pages/player/player-records.tsx').then((m) => ({ default: m.PlayerRecordsTab })))
const PlayerStatsTab = lazy(() => import('./pages/player/player-stats.tsx').then((m) => ({ default: m.PlayerStatsTab })))
const PlayerPentakillsTab = lazy(() => import('./pages/player/player-pentakills.tsx').then((m) => ({ default: m.PlayerPentakillsTab })))
const PlayerProbuildsRoute = lazy(() =>
    import('./pages/player/player-probuilds-route.tsx').then((m) => ({ default: m.PlayerProbuildsRoute })),
)
const PlayerLiveRoute = lazy(() => import('./pages/player/player-live-route.tsx').then((m) => ({ default: m.PlayerLiveRoute })))
const ProbuildsPage = lazy(() => import('./pages/probuilds/probuilds.tsx').then((m) => ({ default: m.ProbuildsPage })))
const PentakillsPage = lazy(() => import('./pages/pentakills/pentakills.tsx').then((m) => ({ default: m.PentakillsPage })))
const StreamsPage = lazy(() => import('./pages/streams/streams.tsx').then((m) => ({ default: m.StreamsPage })))
const LiveGamePage = lazy(() => import('./pages/live-game/live-game.tsx').then((m) => ({ default: m.LiveGamePage })))
const EsportsPage = lazy(() => import('./pages/esports/esports.tsx').then((m) => ({ default: m.EsportsPage })))
const EsportsMatchPage = lazy(() => import('./pages/esports/esports-match.tsx').then((m) => ({ default: m.EsportsMatchPage })))
const GhostsPage = lazy(() => import('./pages/ghosts/ghosts.tsx').then((m) => ({ default: m.GhostsPage })))
const ProsPage = lazy(() => import('./pages/pros/pros.tsx').then((m) => ({ default: m.ProsPage })))
const TeamsPage = lazy(() => import('./pages/teams/teams.tsx').then((m) => ({ default: m.TeamsPage })))
const ChampionsPage = lazy(() => import('./pages/champions/champions.tsx').then((m) => ({ default: m.ChampionsPage })))
const ChampionDetailPage = lazy(() => import('./pages/champions/champion-detail.tsx').then((m) => ({ default: m.ChampionDetailPage })))
const LeaguesPage = lazy(() => import('./pages/leagues/leagues.tsx').then((m) => ({ default: m.LeaguesPage })))
const LeagueDetailPage = lazy(() => import('./pages/leagues/league-detail.tsx').then((m) => ({ default: m.LeagueDetailPage })))
const TeamDetailPage = lazy(() => import('./pages/teams/team-detail.tsx').then((m) => ({ default: m.TeamDetailPage })))
const CreateProfilePage = lazy(() => import('./pages/create-profile/create-profile.tsx').then((m) => ({ default: m.CreateProfilePage })))
const SearchPage = lazy(() => import('./pages/search/search.tsx').then((m) => ({ default: m.SearchPage })))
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
                    { path: 'leaderboards', element: deferred(<LeaderboardPage />) },
                    { path: 'leaderboards/:region', element: deferred(<LeaderboardPage />) },
                    {
                        path: 'player/:slug',
                        element: deferred(<PlayerPage />),
                        children: [
                            { index: true, element: deferred(<PlayerOverviewTab />) },
                            { path: 'stats', element: deferred(<PlayerStatsTab />) },
                            { path: 'records', element: deferred(<PlayerRecordsTab />) },
                            { path: 'probuilds', element: deferred(<PlayerProbuildsRoute />) },
                            { path: 'pentakills', element: deferred(<PlayerPentakillsTab />) },
                            { path: 'live', element: deferred(<PlayerLiveRoute />) },
                        ],
                    },
                    { path: 'probuilds', element: deferred(<ProbuildsPage />) },
                    { path: 'probuilds/patch/:patch', element: deferred(<ProbuildsPage />) },
                    { path: 'pentakills', element: deferred(<PentakillsPage />) },
                    { path: 'pros', element: deferred(<ProsPage />) },
                    { path: 'pros/:role', element: deferred(<ProsPage />) },
                    { path: 'teams', element: deferred(<TeamsPage />) },
                    { path: 'teams/:slug', element: deferred(<TeamDetailPage />) },
                    { path: 'champions', element: deferred(<ChampionsPage />) },
                    { path: 'champions/:slug', element: deferred(<ChampionDetailPage />) },
                    { path: 'leagues', element: deferred(<LeaguesPage />) },
                    { path: 'leagues/:slug', element: deferred(<LeagueDetailPage />) },
                    { path: 'streams', element: deferred(<StreamsPage />) },
                    { path: 'live', element: deferred(<LiveGamePage />) },
                    { path: 'esports', element: deferred(<EsportsPage />) },
                    { path: 'esports/match/:matchId', element: deferred(<EsportsMatchPage />) },
                    { path: 'ghosts', element: deferred(<GhostsPage />) },
                    { path: 'create-profile', element: deferred(<CreateProfilePage />) },
                    { path: 'search', element: deferred(<SearchPage />) },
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
