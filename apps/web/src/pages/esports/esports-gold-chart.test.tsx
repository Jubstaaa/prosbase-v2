import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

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

        renderRoute(
            <EsportsGoldChart
                blueCode="T1"
                gameId="113"
                isBlueLeft
                redCode="GEN"
            />
        )

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
    })

    const POINTS = [
        { blue: 2500, blueWinProbability: 0.5, minute: 0, red: 2500 },
        { blue: 17_000, blueWinProbability: 0.6, minute: 10, red: 15_000 },
        { blue: 33_000, blueWinProbability: 0.3, minute: 20, red: 36_000 },
    ]

    test('plots the gold lead with the left team above the line and a tick every ten minutes', async () => {
        restoreFetch = failRequestsExcept({
            '/esports/games/113/timeline': POINTS,
        })

        renderRoute(
            <EsportsGoldChart
                blueCode="T1"
                gameId="113"
                isBlueLeft={false}
                redCode="GEN"
            />
        )

        const chart = await screen.findByRole(
            'img',
            { name: 'Gold lead over time, GEN above the line and T1 below' },
            { timeout: 5000 }
        )
        expect(chart.textContent).toContain('GEN +3.0k')
        expect(chart.textContent).toContain('T1 +3.0k')
        for (const tick of ['0m', '10m', '20m'])
            expect(screen.getByText(tick)).toBeDefined()
    })

    test('switches to the win chance when every point has one', async () => {
        restoreFetch = failRequestsExcept({
            '/esports/games/113/timeline': POINTS,
        })

        renderRoute(
            <EsportsGoldChart
                blueCode="T1"
                gameId="113"
                isBlueLeft
                redCode="GEN"
            />
        )
        fireEvent.click(
            await screen.findByRole('button', { name: 'Win chance' })
        )

        const chart = await screen.findByRole('img', {
            name: 'Win probability over time, T1 above the line and GEN below',
        })
        expect(chart.textContent).toContain('T1 100%')
        expect(
            screen.getByRole('heading', { name: 'Win probability · estimate' })
        ).toBeDefined()
    })

    test('leaves a game with too few points out', async () => {
        const api = mockApi({
            '/esports/games/113/timeline': POINTS.slice(0, 2),
        })
        restoreFetch = api.restore

        const { container } = renderRoute(
            <EsportsGoldChart
                blueCode="T1"
                gameId="113"
                isBlueLeft
                redCode="GEN"
            />
        )

        await waitFor(() => expect(api.requests.length).toBe(1))
        await waitFor(() => expect(container.textContent).toBe(''))
    })
})
