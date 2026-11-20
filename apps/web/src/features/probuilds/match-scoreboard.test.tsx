import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import type { DdragonChampion } from '@/lib/ddragon.ts'
import { MatchScoreboard } from './match-scoreboard.tsx'
import type { ScoreboardPlayer, ScoreboardTeam } from './match-scoreboard.types.ts'

afterEach(cleanup)

const AHRI = { key: '103', id: 'Ahri', name: 'Ahri', image: { full: 'Ahri.png' } } as DdragonChampion
const CHAMPIONS = new Map([[103, AHRI]])

function scoreboardPlayer(overrides: Partial<ScoreboardPlayer>): ScoreboardPlayer {
    return { championId: 103, spell1Id: 4, spell2Id: 14, gameName: 'Someone', ...overrides }
}

const LIVE_TEAMS: ScoreboardTeam[] = [
    {
        teamId: 100,
        players: [
            scoreboardPlayer({
                gameName: 'Hide on bush',
                tagLine: 'KR1',
                role: 'MIDDLE',
                pro: { name: 'Faker', slug: 'faker', role: 'MIDDLE' },
                rank: { tier: 'CHALLENGER', division: 'I', lp: 1520, wins: 60, losses: 40 },
            }),
        ],
    },
    {
        teamId: 200,
        players: [
            scoreboardPlayer({ gameName: 'Chovy', tagLine: 'KR2', rank: { tier: 'GRANDMASTER', lp: 700, wins: 40, losses: 60 } }),
            scoreboardPlayer({ gameName: '', isGhost: true }),
        ],
    },
]

function renderScoreboard(teams: ScoreboardTeam[], mode: 'live' | 'completed') {
    return render(
        <MemoryRouter>
            <MatchScoreboard teams={teams} mode={mode} champions={CHAMPIONS} runes={[]} header={<h2>Header</h2>} />
        </MemoryRouter>,
    )
}

function desktopTable(teamLabel: string) {
    const card = screen
        .getAllByText(teamLabel)
        .map((label) => label.closest('.rounded-\\[32px\\]'))
        .find((element): element is HTMLElement => element instanceof HTMLElement)
    if (!card) throw new Error(`No card for ${teamLabel}`)
    return within(card).getByRole('table')
}

describe('MatchScoreboard', () => {
    test('a live game shows each player rank, LP and win rate, and a dash where the rank is unknown', () => {
        renderScoreboard(LIVE_TEAMS, 'live')

        expect(screen.getByRole('heading', { name: 'Header' })).toBeDefined()
        const blue = desktopTable('Blue Team')
        expect(within(blue).getByText('Elo')).toBeDefined()
        expect(within(blue).getByText('CHALLENGER I')).toBeDefined()
        expect(within(blue).getByText('1520 LP')).toBeDefined()
        expect(within(blue).getByText('60W 40L')).toBeDefined()
        expect(within(blue).queryByText('KDA')).toBeNull()

        const red = desktopTable('Red Team')
        expect(within(red).getByText('Chovy#KR2')).toBeDefined()
        expect(within(red).getByText('???')).toBeDefined()
        expect(within(red).getAllByText('-').length).toBe(2)
    })

    test('a finished game shows KDA ratio, CS per minute, damage, vision and the result of each team', () => {
        const teams: ScoreboardTeam[] = [
            {
                teamId: 100,
                win: true,
                durationSeconds: 1800,
                players: [
                    scoreboardPlayer({
                        gameName: 'Hide on bush',
                        pro: { name: 'Faker', slug: 'faker', role: 'MIDDLE' },
                        champLevel: 18,
                        kda: { kills: 6, deaths: 2, assists: 6 },
                        cs: 270,
                        damage: 30_000,
                        visionScore: 40,
                        wardsPlaced: 12,
                        wardsKilled: 3,
                        items: [3089, 3020, 3135, 3157],
                        roleBoundItem: 9001,
                        wardItem: 3364,
                    }),
                ],
            },
            {
                teamId: 200,
                win: false,
                players: [scoreboardPlayer({ gameName: 'Chovy', kda: { kills: 3, deaths: 0, assists: 2 }, damage: 15_000 })],
            },
        ]

        renderScoreboard(teams, 'completed')

        const blue = desktopTable('Blue Team')
        expect(screen.getAllByText('Victory').length).toBeGreaterThan(0)
        expect(screen.getAllByText('Lose').length).toBeGreaterThan(0)
        expect(within(blue).getByText('6.00:1')).toBeDefined()
        expect(within(blue).getByText('9.0/m')).toBeDefined()
        expect(within(blue).getByText('12/3')).toBeDefined()
        expect(within(blue).getByTitle('Role Bound')).toBeDefined()
        expect(within(desktopTable('Red Team')).getByText('Perfect')).toBeDefined()
        expect(screen.getByText('+1')).toBeDefined()
        expect(screen.getAllByText('270 CS').length).toBeGreaterThan(0)
    })
})
