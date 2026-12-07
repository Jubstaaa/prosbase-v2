import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter } from 'react-router'

import type { DdragonChampion } from '@/lib/lol/ddragon.ts'

import { createTestQueryClient } from '@/test/render.tsx'

import type {
    ScoreboardPlayer,
    ScoreboardTeam,
} from './match-scoreboard.types.ts'

import { MatchScoreboard } from './match-scoreboard.tsx'

afterEach(cleanup)

const AHRI = {
    id: 'Ahri',
    image: { full: 'Ahri.png' },
    key: '103',
    name: 'Ahri',
} as DdragonChampion
const CHAMPIONS = new Map([[103, AHRI]])

function scoreboardPlayer(
    overrides: Partial<ScoreboardPlayer>
): ScoreboardPlayer {
    return {
        championId: 103,
        gameName: 'Someone',
        spell1Id: 4,
        spell2Id: 14,
        ...overrides,
    }
}

const LIVE_TEAMS: ScoreboardTeam[] = [
    {
        players: [
            scoreboardPlayer({
                gameName: 'Hide on bush',
                pro: { name: 'Faker', role: 'MIDDLE', slug: 'faker' },
                rank: {
                    division: 'I',
                    losses: 40,
                    lp: 1520,
                    tier: 'CHALLENGER',
                    wins: 60,
                },
                role: 'MIDDLE',
                tagLine: 'KR1',
            }),
        ],
        teamId: 100,
    },
    {
        players: [
            scoreboardPlayer({
                gameName: 'Chovy',
                rank: { losses: 60, lp: 700, tier: 'GRANDMASTER', wins: 40 },
                tagLine: 'KR2',
            }),
            scoreboardPlayer({ gameName: '', isGhost: true }),
        ],
        teamId: 200,
    },
]

function desktopTable(teamLabel: string) {
    const card = screen
        .getAllByText(teamLabel)
        .map(label => label.closest('.rounded-\\[32px\\]'))
        .find(
            (element): element is HTMLElement => element instanceof HTMLElement
        )
    if (!card) throw new Error(`No card for ${teamLabel}`)
    return within(card).getByRole('table')
}

function renderScoreboard(teams: ScoreboardTeam[], mode: 'completed' | 'live') {
    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <MemoryRouter>
                <MatchScoreboard
                    champions={CHAMPIONS}
                    header={<h2>Header</h2>}
                    mode={mode}
                    runes={[]}
                    teams={teams}
                />
            </MemoryRouter>
        </QueryClientProvider>
    )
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
                durationSeconds: 1800,
                players: [
                    scoreboardPlayer({
                        champLevel: 18,
                        cs: 270,
                        damage: 30_000,
                        gameName: 'Hide on bush',
                        items: [3089, 3020, 3135, 3157],
                        kda: { assists: 6, deaths: 2, kills: 6 },
                        pro: { name: 'Faker', role: 'MIDDLE', slug: 'faker' },
                        roleBoundItem: 9001,
                        visionScore: 40,
                        wardItem: 3364,
                        wardsKilled: 3,
                        wardsPlaced: 12,
                    }),
                ],
                teamId: 100,
                win: true,
            },
            {
                players: [
                    scoreboardPlayer({
                        damage: 15_000,
                        gameName: 'Chovy',
                        kda: { assists: 2, deaths: 0, kills: 3 },
                    }),
                ],
                teamId: 200,
                win: false,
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
        expect(
            within(desktopTable('Red Team')).getByText('Perfect')
        ).toBeDefined()
        expect(screen.getByText('+1')).toBeDefined()
        expect(screen.getAllByText('270 CS').length).toBeGreaterThan(0)
    })
})
