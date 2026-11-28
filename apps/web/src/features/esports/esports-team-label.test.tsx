import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { esportsTeam } from '@/test/esports-schedule.ts'

import { EsportsTeamLabel } from './esports-team-label.tsx'

afterEach(cleanup)

describe('EsportsTeamLabel', () => {
    test('dims a losing team with text colours that keep 4.5:1 contrast, not by fading the whole label', () => {
        const { container } = render(
            <EsportsTeamLabel
                dimmed
                showName
                team={esportsTeam('BRO', 'bro')}
            />
        )

        expect(
            container.querySelector('[class*="opacity-"]:not(img)')
        ).toBeNull()
        expect(screen.getByText('BRO').className).toContain('text-white/60')
        expect(screen.getByText('BRO Esports').className).toContain(
            'text-white/50'
        )
    })

    test('shows a team at full strength otherwise', () => {
        render(<EsportsTeamLabel team={esportsTeam('T1', 't1')} />)

        expect(screen.getByText('T1').className).not.toContain('text-white/')
    })
})
