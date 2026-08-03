import { Navigate, createBrowserRouter, RouterProvider, useLocation, useParams } from 'react-router-dom'
import { Layout } from './components/layout.tsx'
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
import { PrivacyPolicyPage } from './pages/legal/privacy-policy.tsx'
import { TermsOfServicePage } from './pages/legal/terms-of-service.tsx'
import { CookiesPage } from './pages/legal/cookies.tsx'
import { OverlayPage } from './pages/overlay/overlay.tsx'
import { NotFoundPage } from './pages/not-found/not-found.tsx'
import { DashboardLoginPage } from './pages/dashboard/login.tsx'
import { DashboardGuard } from './pages/dashboard/guard.tsx'
import { DashboardLayout } from './pages/dashboard/layout.tsx'
import { DashboardOverviewPage } from './pages/dashboard/overview.tsx'
import { DashboardAssignPage } from './pages/dashboard/assign.tsx'
import { DashboardPlayersPage } from './pages/dashboard/players.tsx'
import { DashboardPentakillsPage } from './pages/dashboard/pentakills.tsx'
import { DashboardPentakillVideosPage } from './pages/dashboard/pentakill-videos.tsx'
import { DashboardSeasonsPage } from './pages/dashboard/seasons.tsx'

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
        errorElement: (
            <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
                <div className="text-6xl font-bold opacity-10">Error</div>
                <p className="text-sm opacity-50">Something went wrong.</p>
                <button
                    onClick={() => window.location.reload()}
                    className="px-4 py-2 bg-pb-graymid rounded-lg text-sm font-bold hover:bg-pb-grayhover transition-colors"
                >
                    Try Again
                </button>
            </div>
        ),
        children: [
            { index: true, element: <HomePage /> },
            { path: 'leaderboards', element: <LeaderboardPage /> },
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
            { path: 'pentakills', element: <PentakillsPage /> },
            { path: 'pros', element: <ProsPage /> },
            { path: 'teams', element: <TeamsPage /> },
            { path: 'teams/:slug', element: <TeamDetailPage /> },
            { path: 'champions', element: <ChampionsPage /> },
            { path: 'champions/:slug', element: <ChampionDetailPage /> },
            { path: 'leagues', element: <LeaguesPage /> },
            { path: 'leagues/:slug', element: <LeagueDetailPage /> },
            { path: 'streams', element: <StreamsPage /> },
            { path: 'live', element: <LiveGamePage /> },
            { path: 'ghosts', element: <GhostsPage /> },
            { path: 'create-profile', element: <CreateProfilePage /> },
            { path: 'search', element: <SearchPage /> },
            { path: 'privacy-policy', element: <PrivacyPolicyPage /> },
            { path: 'terms-of-service', element: <TermsOfServicePage /> },
            { path: 'cookies', element: <CookiesPage /> },
            { path: 'lol/*', element: <LegacyLolPrefixRedirect /> },
            { path: ':slug', element: <LegacyPlayerSlugRedirect /> },
            { path: '*', element: <NotFoundPage /> },
        ],
    },
    {
        path: 'stream-overlay',
        element: <OverlayPage />,
    },
    {
        path: 'dashboard/login',
        element: <DashboardLoginPage />,
    },
    {
        path: 'dashboard',
        element: <DashboardGuard />,
        children: [
            {
                element: <DashboardLayout />,
                children: [
                    { index: true, element: <DashboardOverviewPage /> },
                    { path: 'summoners', element: <Navigate to="/dashboard/assign" replace /> },
                    { path: 'assign', element: <DashboardAssignPage /> },
                    { path: 'players', element: <DashboardPlayersPage /> },
                    { path: 'seasons', element: <DashboardSeasonsPage /> },
                    { path: 'pentakills', element: <DashboardPentakillsPage /> },
                    { path: 'pentakill-videos', element: <DashboardPentakillVideosPage /> },
                ],
            },
        ],
    },
])

export function App() {
  return <div className='bg-background'>
    <RouterProvider router={router} />
    </div>
}
