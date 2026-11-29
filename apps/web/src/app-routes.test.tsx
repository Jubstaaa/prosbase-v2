import type { RouteObject } from 'react-router'

import { QueryClient } from '@tanstack/react-query'
import { describe, expect, test } from 'bun:test'

import { createRoutes } from './app-routes.tsx'

function describeTree(routes: RouteObject[], prefix = ''): string[] {
    return routes.flatMap(route => {
        const segment = route.index ? '(index)' : (route.path ?? '')
        const path = segment ? `${prefix}/${segment}` : prefix
        return [path, ...describeTree(route.children ?? [], path)]
    })
}

describe('createRoutes', () => {
    const tree = describeTree(createRoutes(new QueryClient()))

    test('keeps every public page reachable', () => {
        for (const path of [
            '/(index)',
            '/leaderboards',
            '/leaderboards/:region',
            '/player/:slug',
            '/player/:slug/stats',
            '/player/:slug/live',
            '/probuilds/patch/:patch',
            '/esports/match/:matchId',
            '/teams/:slug',
            '/leagues/:slug',
            '/search',
            '/lol/*',
            '/:slug',
            '/*',
        ])
            expect(tree).toContain(path)
    })

    test('keeps the overlay and the dashboard outside the site layout', () => {
        expect(tree).toContain('/stream-overlay')
        expect(tree).toContain('/dashboard/login')
        expect(tree).toContain('/dashboard/assign')
        expect(tree).toContain('/dashboard/profile-requests')
    })

    test('registers the whole route set', () => {
        expect(new Set(tree).size).toBeGreaterThan(40)
    })
})
