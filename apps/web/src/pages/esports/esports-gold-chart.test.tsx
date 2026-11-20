import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, screen } from '@testing-library/react'

import { failRequestsExcept, renderRoute } from '@/test/render.tsx'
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
})
