import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

import { failRequestsExcept, mockApi, renderRoute } from '@/test/render.tsx'
import { EsportsGoldChart } from './esports-gold-chart.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

describe('EsportsGoldChart', () => {
    test('reports a timeline that failed to load instead of leaving the chart out', async () => {
        restoreFetch = failRequestsExcept()

        renderRoute(<EsportsGoldChart isBlueLeft blueCode="T1" redCode="GEN" gameId="113" />)

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })

    const POINTS = [
        { minute: 0, blue: 2500, red: 2500, blueWinProbability: 0.5 },
        { minute: 10, blue: 17_000, red: 15_000, blueWinProbability: 0.6 },
        { minute: 20, blue: 33_000, red: 36_000, blueWinProbability: 0.3 },
    ]

    test('plots the gold lead with the left team above the line and a tick every ten minutes', async () => {
        restoreFetch = failRequestsExcept({ '/esports/games/113/timeline': POINTS })

        renderRoute(<EsportsGoldChart isBlueLeft={false} blueCode="T1" redCode="GEN" gameId="113" />)

        // The first test to draw the chart pays for loading its charting code.
        const chart = await screen.findByRole('img', { name: 'Gold lead over time, GEN above the line and T1 below' }, { timeout: 5000 })
        expect(chart.textContent).toContain('GEN +3.0k')
        expect(chart.textContent).toContain('T1 +3.0k')
        for (const tick of ['0m', '10m', '20m']) expect(screen.getByText(tick)).toBeDefined()
    })

    test('switches to the win chance when every point has one', async () => {
        restoreFetch = failRequestsExcept({ '/esports/games/113/timeline': POINTS })

        renderRoute(<EsportsGoldChart isBlueLeft blueCode="T1" redCode="GEN" gameId="113" />)
        fireEvent.click(await screen.findByRole('button', { name: 'Win chance' }))

        const chart = await screen.findByRole('img', { name: 'Win probability over time, T1 above the line and GEN below' })
        expect(chart.textContent).toContain('T1 100%')
        expect(screen.getByRole('heading', { name: 'Win probability · estimate' })).toBeDefined()
    })

    test('leaves a game with too few points out', async () => {
        const api = mockApi({ '/esports/games/113/timeline': POINTS.slice(0, 2) })
        restoreFetch = api.restore

        const { container } = renderRoute(<EsportsGoldChart isBlueLeft blueCode="T1" redCode="GEN" gameId="113" />)

        await waitFor(() => expect(api.requests.length).toBe(1))
        await waitFor(() => expect(container.textContent).toBe(''))
    })
})
