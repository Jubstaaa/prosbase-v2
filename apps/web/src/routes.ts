import type { RouteConfig } from '@react-router/dev/routes'

import { index, layout, route } from '@react-router/dev/routes'

const playerTabs = [
    index('routes/player-overview.tsx'),
    route('stats', 'routes/player-stats.tsx'),
    route('records', 'routes/player-records.tsx'),
    route('probuilds', 'routes/player-probuilds.tsx'),
    route('pentakills', 'routes/player-pentakills.tsx'),
    route('live', 'routes/player-live.tsx'),
]

const sitePages = [
    index('routes/home.tsx'),
    route('leaderboards', 'routes/leaderboard.tsx', { id: 'leaderboards' }),
    route('leaderboards/:region', 'routes/leaderboard.tsx', {
        id: 'leaderboards-region',
    }),
    route('player/:slug', 'routes/player.tsx', playerTabs),
    route('probuilds', 'routes/probuilds.tsx', { id: 'probuilds' }),
    route('probuilds/patch/:patch', 'routes/probuilds.tsx', {
        id: 'probuilds-patch',
    }),
    route('pentakills', 'routes/pentakills.tsx'),
    route('pros', 'routes/pros.tsx', { id: 'pros' }),
    route('pros/:role', 'routes/pros.tsx', { id: 'pros-role' }),
    route('teams', 'routes/teams.tsx'),
    route('teams/:slug', 'routes/team-detail.tsx'),
    route('champions', 'routes/champions.tsx'),
    route('champions/:slug', 'routes/champion-detail.tsx'),
    route('leagues', 'routes/leagues.tsx'),
    route('leagues/:slug', 'routes/league-detail.tsx'),
    route('streams', 'routes/streams.tsx'),
    route('live', 'routes/live-game.tsx'),
    route('esports', 'routes/esports.tsx'),
    route('esports/match/:matchId', 'routes/esports-match.tsx'),
    route('ghosts', 'routes/ghosts.tsx'),
    route('create-profile', 'routes/create-profile.tsx'),
    route('search', 'routes/search.tsx'),
    route('about', 'routes/about.tsx'),
    route('privacy-policy', 'routes/privacy-policy.tsx'),
    route('terms-of-service', 'routes/terms-of-service.tsx'),
    route('cookies', 'routes/cookies.tsx'),
    route('lol/*', 'routes/legacy-lol.tsx'),
    route(':slug', 'routes/legacy-player-slug.tsx'),
    route('*', 'routes/not-found.tsx'),
]

const dashboardPages = [
    index('routes/dashboard-overview.tsx'),
    route('summoners', 'routes/dashboard-summoners.tsx'),
    route('assign', 'routes/dashboard-assign.tsx'),
    route('players', 'routes/dashboard-players.tsx'),
    route('seasons', 'routes/dashboard-seasons.tsx'),
    route('pentakills', 'routes/dashboard-pentakills.tsx'),
    route('pentakill-videos', 'routes/dashboard-pentakill-videos.tsx'),
    route('profile-requests', 'routes/dashboard-profile-requests.tsx'),
]

export default [
    layout('routes/site-layout.tsx', [
        layout('routes/route-errors.tsx', { id: 'site-pages' }, sitePages),
    ]),
    route('stream-overlay', 'routes/overlay.tsx'),
    route('dashboard/login', 'routes/dashboard-login.tsx'),
    route('dashboard', 'routes/dashboard-guard.tsx', [
        layout('routes/dashboard-layout.tsx', [
            layout(
                'routes/route-errors.tsx',
                { id: 'dashboard-pages' },
                dashboardPages
            ),
        ]),
    ]),
] satisfies RouteConfig
