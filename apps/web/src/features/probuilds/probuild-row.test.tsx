import type {
    ProbuildDetail,
    ProbuildDetailPlayer,
    ProbuildListRow,
} from '@prosbase/shared/player'

import {
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import type { DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import {
    failRequestsExcept,
    mockApi,
    renderRoute,
    unavailable,
} from '@/test/render.tsx'

import { ProbuildRow } from './probuild-row.tsx'

const BUILD = {
    assists: 7,
    championId: 103,
    deaths: 1,
    gameDurationMinutes: 30,
    gameDurationSeconds: 0,
    gameStartTime: '2026-11-20T10:00:00Z',
    kills: 5,
    matchId: 'KR_7000000001',
    matchInfoId: 11,
    matchListId: 1,
    playerSlug: 'faker',
    region: 'KR',
    rosterName: 'Faker',
    win: true,
} as unknown as ProbuildListRow

const RUNES: DdragonRuneTree[] = [
    {
        icon: 'domination.png',
        id: 8100,
        key: 'Domination',
        name: 'Domination',
        slots: [
            {
                runes: [
                    {
                        icon: 'electrocute.png',
                        id: 8112,
                        key: 'Electrocute',
                        name: 'Electrocute',
                    },
                    {
                        icon: 'dark-harvest.png',
                        id: 8128,
                        key: 'DarkHarvest',
                        name: 'Dark Harvest',
                    },
                ],
            },
            {
                runes: [
                    {
                        icon: 'taste.png',
                        id: 8139,
                        key: 'TasteOfBlood',
                        name: 'Taste of Blood',
                    },
                ],
            },
        ],
    },
    {
        icon: 'sorcery.png',
        id: 8200,
        key: 'Sorcery',
        name: 'Sorcery',
        slots: [
            { runes: [] },
            {
                runes: [
                    {
                        icon: 'manaflow.png',
                        id: 8226,
                        key: 'ManaflowBand',
                        name: 'Manaflow Band',
                    },
                ],
            },
        ],
    },
]

function player(
    overrides: Partial<ProbuildDetailPlayer>
): ProbuildDetailPlayer {
    return {
        assists: 0,
        championId: 103,
        champLevel: 18,
        deaths: 0,
        gameName: null,
        goldEarned: 0,
        id: 0,
        item0: null,
        item1: null,
        item2: null,
        item3: null,
        item4: null,
        item5: null,
        item6: null,
        kills: 0,
        playerPhoto: null,
        playerSlug: null,
        primaryPerk1: null,
        primaryPerk2: null,
        primaryPerk3: null,
        primaryPerk4: null,
        primaryStyle: null,
        roleBoundItem: null,
        rosterName: null,
        runeDefense: null,
        runeFlex: null,
        runeOffense: null,
        subPerk1: null,
        subPerk2: null,
        subStyle: null,
        summoner1Id: 4,
        summoner2Id: 14,
        tagLine: null,
        teamId: 100,
        teamPosition: 'MIDDLE',
        timeline: null,
        totalAllyJungleMinionsKilled: 0,
        totalDamageDealtToChampions: 0,
        totalEnemyJungleMinionsKilled: 0,
        totalMinionsKilled: 0,
        visionScore: 0,
        ...overrides,
    }
}

const OWNER = player({
    assists: 7,
    deaths: 1,
    gameName: 'Hide on bush',
    id: 11,
    item0: 3089,
    item1: 3020,
    item2: 0,
    kills: 5,
    playerSlug: 'faker',
    primaryPerk1: 8112,
    primaryPerk2: 8139,
    primaryStyle: 8100,
    roleBoundItem: 9001,
    rosterName: 'Faker',
    runeOffense: 5008,
    subPerk1: 8226,
    subStyle: 8200,
    tagLine: 'KR1',
    timeline: {
        itemPurchases: [
            { itemId: 1056, timestamp: 10_000 },
            { itemId: 2003, timestamp: 12_000 },
            { itemId: 3089, timestamp: 900_000 },
            { itemId: 3020, timestamp: 1_200_000 },
        ],
        skillLevelUps: [
            { skillSlot: 3, timestamp: 200_000 },
            { skillSlot: 1, timestamp: 100_000 },
        ],
    },
    totalDamageDealtToChampions: 32_000,
    totalMinionsKilled: 250,
    visionScore: 41,
})

const DETAIL: ProbuildDetail = {
    gameDurationMinutes: 30,
    gameDurationSeconds: 0,
    gameVersion: '15.1',
    matchId: BUILD.matchId,
    teams: [
        {
            objectives: {
                ban1: 157,
                ban2: null,
                ban3: 0,
                ban4: null,
                ban5: null,
                baronKills: 1,
                dragonKills: 3,
                inhibitorKills: 1,
                riftHeraldKills: 1,
                teamId: 100,
                towerKills: 9,
                voidMonsterKills: 0,
                win: true,
            },
            players: [OWNER],
            teamId: 100,
            win: true,
        },
        {
            players: [
                player({
                    assists: 3,
                    deaths: 5,
                    gameName: 'Chovy',
                    id: 21,
                    kills: 2,
                    tagLine: 'KR2',
                    teamId: 200,
                }),
                player({
                    assists: 1,
                    deaths: 4,
                    gameName: null,
                    id: 22,
                    kills: 0,
                    teamId: 200,
                }),
            ],
            teamId: 200,
            win: false,
        },
    ],
}

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function expand() {
    fireEvent.click(screen.getAllByRole('button')[0]!)
}

describe('ProbuildRow', () => {
    test('shows the listing: player, result, KDA and the creep score of every lane', () => {
        restoreFetch = failRequestsExcept()
        const build = {
            ...BUILD,
            totalAllyJungleMinionsKilled: 10,
            totalEnemyJungleMinionsKilled: 4,
            totalMinionsKilled: 200,
        }
        renderRoute(<ProbuildRow build={build} runes={RUNES} />)

        const row = screen.getAllByRole('button')[0]!
        expect(row.textContent).toContain('Faker')
        expect(row.textContent).toContain('Victory')
        expect(row.textContent).toContain('214')
        expect(row.textContent).toContain('30:00')
    })

    test('the row button says whether the match detail it controls is open', async () => {
        restoreFetch = failRequestsExcept()
        const { queryClient } = renderRoute(
            <ProbuildRow build={BUILD} runes={[]} />
        )

        const row = screen.getAllByRole('button')[0]!
        expect(row.getAttribute('aria-expanded')).toBe('false')

        expand()

        expect(row.getAttribute('aria-expanded')).toBe('true')
        const controlled = document.getElementById(
            row.getAttribute('aria-controls') ?? ''
        )
        expect(controlled).not.toBeNull()

        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('reports a match detail that failed to load instead of collapsing to nothing', async () => {
        restoreFetch = failRequestsExcept()
        renderRoute(<ProbuildRow build={BUILD} runes={[]} />)

        expand()

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
    })

    test("opens on the owner's build: runes, skill order, starters, complete build and build path", async () => {
        const api = mockApi({
            '/champion.json': unavailable(),
            [`/probuilds/${BUILD.matchId}`]: DETAIL,
        })
        restoreFetch = api.restore
        renderRoute(<ProbuildRow build={BUILD} runes={RUNES} />)

        expand()

        await screen.findByText('Complete Build')
        expect(
            api.requests.some(request =>
                request.path.endsWith(`/probuilds/${BUILD.matchId}`)
            )
        ).toBe(true)
        expect(screen.getByText('Domination')).toBeDefined()
        expect(screen.getByText('Sorcery')).toBeDefined()
        expect(screen.getByAltText('Electrocute').className).not.toContain(
            'grayscale'
        )
        expect(screen.getByAltText('Dark Harvest').className).toContain(
            'grayscale'
        )
        expect(screen.getByAltText('Manaflow Band').className).not.toContain(
            'grayscale'
        )
        expect(screen.getByText('Spells')).toBeDefined()
        expect(screen.getByText('Starters')).toBeDefined()
        expect(screen.getByText('Build Path')).toBeDefined()
        expect(screen.getByText('15:00')).toBeDefined()
        expect(screen.getByText('20:00')).toBeDefined()
        expect(screen.getAllByTitle('Role Bound').length).toBeGreaterThan(0)
        for (const label of ['Q', 'W', 'E', 'R'])
            expect(screen.getByText(label)).toBeDefined()
    })

    test('the summary tab shows both teams with pros linked, other players named and unknown ones hidden', async () => {
        restoreFetch = mockApi({
            '/champion.json': unavailable(),
            [`/probuilds/${BUILD.matchId}`]: DETAIL,
        }).restore
        renderRoute(<ProbuildRow build={BUILD} runes={RUNES} />)

        expand()
        fireEvent.click(await screen.findByRole('button', { name: 'Summary' }))

        expect(screen.getAllByText('Blue Team').length).toBeGreaterThan(0)
        expect(screen.getAllByText('Red Team').length).toBeGreaterThan(0)
        const proLinks = screen.getAllByRole('link', { name: 'Faker' })
        expect(proLinks[0]?.getAttribute('href')).toBe('/player/faker')
        expect(screen.getAllByText('Chovy#KR2').length).toBeGreaterThan(0)
        expect(screen.getAllByText('???').length).toBeGreaterThan(0)
        const register = screen.getAllByRole('link', {
            name: 'Register on Prosbase',
        })
        expect(register[0]?.getAttribute('href')).toBe(
            '/create-profile?ghost_name=Chovy'
        )

        fireEvent.click(screen.getByRole('button', { name: 'Build' }))
        expect(screen.getByText('Complete Build')).toBeDefined()
    })

    test('without the owner in the match it goes straight to the scoreboard', async () => {
        restoreFetch = mockApi({
            '/champion.json': unavailable(),
            [`/probuilds/${BUILD.matchId}`]: DETAIL,
        }).restore
        renderRoute(
            <ProbuildRow build={{ ...BUILD, matchInfoId: 999 }} runes={RUNES} />
        )

        expand()

        expect(
            (await screen.findAllByText('Blue Team')).length
        ).toBeGreaterThan(0)
        expect(screen.queryByRole('button', { name: 'Build' })).toBeNull()
        const table = screen.getAllByRole('table')[0]!
        expect(within(table).getByText('Summoner')).toBeDefined()
    })
})
