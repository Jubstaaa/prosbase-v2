import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import type { ProbuildListRow } from '@prosbase/shared'

import { failRequestsExcept, renderRoute } from '@/test/render.tsx'
import { ProbuildRow } from './probuild-row.tsx'

const BUILD = {
    matchId: 'KR_7000000001',
    matchListId: 1,
    matchInfoId: 11,
    playerSlug: 'faker',
    rosterName: 'Faker',
    region: 'KR',
    win: true,
    championId: 103,
    kills: 5,
    deaths: 1,
    assists: 7,
    gameStartTime: '2026-11-20T10:00:00Z',
    gameDurationMinutes: 30,
    gameDurationSeconds: 0,
} as unknown as ProbuildListRow

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

describe('ProbuildRow', () => {
    test('reports a match detail that failed to load instead of collapsing to nothing', async () => {
        restoreFetch = failRequestsExcept()
        renderRoute(<ProbuildRow build={BUILD} runes={[]} />)

        fireEvent.click(screen.getAllByRole('button')[0] as HTMLElement)

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })
})
