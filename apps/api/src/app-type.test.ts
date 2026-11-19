import { describe, expect, test } from 'bun:test'
import { hc } from 'hono/client'
import type { AppType } from './index.ts'

// The assertions that matter here are the property accesses: they only type-check while
// AppType carries these routers, which is what the web's typed client is built from.
describe('AppType', () => {
    test('exposes the esports, overlay and profile request routes to the typed client', () => {
        const client = hc<AppType>('http://localhost/api')

        const routes = [
            client.esports.schedule.$get,
            client.esports.matches[':matchId'].$get,
            client.esports.games[':gameId'].timeline.$get,
            client.esports.tournaments.$get,
            client.esports.tournaments[':tournamentId'].standings.$get,
            client.overlay.verify.$get,
            client.overlay.state.$get,
            client.overlay.state.$post,
            client['profile-requests'].$post,
        ]

        for (const route of routes) expect(route).toBeFunction()
    })
})
