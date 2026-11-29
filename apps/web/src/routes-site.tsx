import type { QueryClient } from '@tanstack/react-query'
import type { RouteObject } from 'react-router'

import {
    LegacyLolPrefixRedirect,
    LegacyPlayerSlugRedirect,
} from './components/layout/legacy-redirects.tsx'
import { esportsQueries } from './features/esports/esports.queries.ts'
import { HomePage } from './pages/home/home.tsx'
import { leagueQueries } from './pages/leagues/league.queries.ts'
import { NotFoundPage } from './pages/not-found/not-found.tsx'
import { teamQueries } from './pages/teams/team.queries.ts'
import { playerRoute } from './routes-player.tsx'
import { prefetch } from './routes-prefetch.ts'

export function siteRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        ...browseRoutes(queryClient),
        ...catalogRoutes(queryClient),
        ...liveRoutes(queryClient),
        { element: <LegacyLolPrefixRedirect />, path: 'lol/*' },
        {
            element: <LegacyPlayerSlugRedirect />,
            path: ':slug',
        },
        { element: <NotFoundPage />, path: '*' },
    ]
}

function browseRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        { element: <HomePage />, index: true },
        {
            lazy: () =>
                import('./pages/leaderboard/leaderboard.tsx').then(m => ({
                    Component: m.LeaderboardPage,
                })),
            path: 'leaderboards',
        },
        {
            lazy: () =>
                import('./pages/leaderboard/leaderboard.tsx').then(m => ({
                    Component: m.LeaderboardPage,
                })),
            path: 'leaderboards/:region',
        },
        playerRoute(queryClient),
        {
            lazy: () =>
                import('./pages/probuilds/probuilds.tsx').then(m => ({
                    Component: m.ProbuildsPage,
                })),
            path: 'probuilds',
        },
        {
            lazy: () =>
                import('./pages/probuilds/probuilds.tsx').then(m => ({
                    Component: m.ProbuildsPage,
                })),
            path: 'probuilds/patch/:patch',
        },
        {
            lazy: () =>
                import('./pages/pentakills/pentakills.tsx').then(m => ({
                    Component: m.PentakillsPage,
                })),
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
                import('./pages/teams/team-detail.tsx').then(m => ({
                    Component: m.TeamDetailPage,
                })),
            loader: prefetch('slug', value =>
                queryClient
                    .query(teamQueries.detail(value))
                    .catch(() => undefined)
            ),
            path: 'teams/:slug',
        },
    ]
}

function catalogRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        {
            lazy: () =>
                import('./pages/champions/champions.tsx').then(m => ({
                    Component: m.ChampionsPage,
                })),
            path: 'champions',
        },
        {
            lazy: () =>
                import('./pages/champions/champion-detail.tsx').then(m => ({
                    Component: m.ChampionDetailPage,
                })),
            path: 'champions/:slug',
        },
        {
            lazy: () =>
                import('./pages/leagues/leagues.tsx').then(m => ({
                    Component: m.LeaguesPage,
                })),
            path: 'leagues',
        },
        {
            lazy: () =>
                import('./pages/leagues/league-detail.tsx').then(m => ({
                    Component: m.LeagueDetailPage,
                })),
            loader: prefetch('slug', value =>
                queryClient
                    .query(leagueQueries.detail(value))
                    .catch(() => undefined)
            ),
            path: 'leagues/:slug',
        },
    ]
}

function liveRoutes(queryClient: QueryClient): RouteObject[] {
    return [
        {
            lazy: () =>
                import('./pages/streams/streams.tsx').then(m => ({
                    Component: m.StreamsPage,
                })),
            path: 'streams',
        },
        {
            lazy: () =>
                import('./pages/live-game/live-game.tsx').then(m => ({
                    Component: m.LiveGamePage,
                })),
            path: 'live',
        },
        {
            lazy: () =>
                import('./pages/esports/esports.tsx').then(m => ({
                    Component: m.EsportsPage,
                })),
            path: 'esports',
        },
        {
            lazy: () =>
                import('./pages/esports/esports-match.tsx').then(m => ({
                    Component: m.EsportsMatchPage,
                })),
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
                import('./pages/create-profile/create-profile.tsx').then(m => ({
                    Component: m.CreateProfilePage,
                })),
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
                import('./pages/legal/privacy-policy.tsx').then(m => ({
                    Component: m.PrivacyPolicyPage,
                })),
            path: 'privacy-policy',
        },
        {
            lazy: () =>
                import('./pages/legal/terms-of-service.tsx').then(m => ({
                    Component: m.TermsOfServicePage,
                })),
            path: 'terms-of-service',
        },
        {
            lazy: () =>
                import('./pages/legal/cookies.tsx').then(m => ({
                    Component: m.CookiesPage,
                })),
            path: 'cookies',
        },
    ]
}
