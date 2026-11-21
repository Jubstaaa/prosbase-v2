import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ProbuildDetail, ProbuildDetailPlayer, ProbuildListRow } from '@prosbase/shared'

import type { DdragonRuneTree } from '@/lib/ddragon.ts'
import { failRequestsExcept, mockApi, renderRoute, unavailable } from '@/test/render.tsx'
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

const RUNES: DdragonRuneTree[] = [
    {
        id: 8100,
        key: 'Domination',
        name: 'Domination',
        icon: 'domination.png',
        slots: [
            {
                runes: [
                    { id: 8112, key: 'Electrocute', name: 'Electrocute', icon: 'electrocute.png' },
                    { id: 8128, key: 'DarkHarvest', name: 'Dark Harvest', icon: 'dark-harvest.png' },
                ],
            },
            { runes: [{ id: 8139, key: 'TasteOfBlood', name: 'Taste of Blood', icon: 'taste.png' }] },
        ],
    },
    {
        id: 8200,
        key: 'Sorcery',
        name: 'Sorcery',
        icon: 'sorcery.png',
        slots: [{ runes: [] }, { runes: [{ id: 8226, key: 'ManaflowBand', name: 'Manaflow Band', icon: 'manaflow.png' }] }],
    },
]

function player(overrides: Partial<ProbuildDetailPlayer>): ProbuildDetailPlayer {
    return {
        id: 0,
        championId: 103,
        champLevel: 18,
        teamId: 100,
        teamPosition: 'MIDDLE',
        kills: 0,
        deaths: 0,
        assists: 0,
        totalMinionsKilled: 0,
        totalAllyJungleMinionsKilled: 0,
        totalEnemyJungleMinionsKilled: 0,
        goldEarned: 0,
        item0: null,
        item1: null,
        item2: null,
        item3: null,
        item4: null,
        item5: null,
        item6: null,
        roleBoundItem: null,
        summoner1Id: 4,
        summoner2Id: 14,
        primaryStyle: null,
        primaryPerk1: null,
        subStyle: null,
        rosterName: null,
        playerPhoto: null,
        totalDamageDealtToChampions: 0,
        visionScore: 0,
        primaryPerk2: null,
        primaryPerk3: null,
        primaryPerk4: null,
        subPerk1: null,
        subPerk2: null,
        runeOffense: null,
        runeFlex: null,
        runeDefense: null,
        gameName: null,
        tagLine: null,
        playerSlug: null,
        timeline: null,
        ...overrides,
    }
}

const OWNER = player({
    id: 11,
    rosterName: 'Faker',
    playerSlug: 'faker',
    gameName: 'Hide on bush',
    tagLine: 'KR1',
    kills: 5,
    deaths: 1,
    assists: 7,
    totalMinionsKilled: 250,
    totalDamageDealtToChampions: 32_000,
    visionScore: 41,
    item0: 3089,
    item1: 3020,
    item2: 0,
    roleBoundItem: 9001,
    primaryStyle: 8100,
    primaryPerk1: 8112,
    primaryPerk2: 8139,
    subStyle: 8200,
    subPerk1: 8226,
    runeOffense: 5008,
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
})

const DETAIL: ProbuildDetail = {
    matchId: BUILD.matchId,
    gameDurationMinutes: 30,
    gameDurationSeconds: 0,
    gameVersion: '15.1',
    teams: [
        {
            teamId: 100,
            win: true,
            objectives: {
                teamId: 100,
                win: true,
                baronKills: 1,
                towerKills: 9,
                dragonKills: 3,
                inhibitorKills: 1,
                riftHeraldKills: 1,
                voidMonsterKills: 0,
                ban1: 157,
                ban2: null,
                ban3: 0,
                ban4: null,
                ban5: null,
            },
            players: [OWNER],
        },
        {
            teamId: 200,
            win: false,
            players: [
                player({ id: 21, teamId: 200, gameName: 'Chovy', tagLine: 'KR2', kills: 2, deaths: 5, assists: 3 }),
                player({ id: 22, teamId: 200, gameName: null, kills: 0, deaths: 4, assists: 1 }),
            ],
        },
    ],
}

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function expand() {
    fireEvent.click(screen.getAllByRole('button')[0] as HTMLElement)
}

describe('ProbuildRow', () => {
    test('shows the listing: player, result, KDA and the creep score of every lane', () => {
        restoreFetch = failRequestsExcept()
        const build = { ...BUILD, totalMinionsKilled: 200, totalAllyJungleMinionsKilled: 10, totalEnemyJungleMinionsKilled: 4 }
        renderRoute(<ProbuildRow build={build} runes={RUNES} />)

        const row = screen.getAllByRole('button')[0] as HTMLElement
        expect(row.textContent).toContain('Faker')
        expect(row.textContent).toContain('Victory')
        expect(row.textContent).toContain('214')
        expect(row.textContent).toContain('30:00')
    })

    test('the row button says whether the match detail it controls is open', async () => {
        restoreFetch = failRequestsExcept()
        const { queryClient } = renderRoute(<ProbuildRow build={BUILD} runes={[]} />)

        const row = screen.getAllByRole('button')[0] as HTMLElement
        expect(row.getAttribute('aria-expanded')).toBe('false')

        expand()

        expect(row.getAttribute('aria-expanded')).toBe('true')
        const controlled = document.getElementById(row.getAttribute('aria-controls') ?? '')
        expect(controlled).not.toBeNull()
        // Let the request the toggle started land while the test still owns the screen.
        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('reports a match detail that failed to load instead of collapsing to nothing', async () => {
        restoreFetch = failRequestsExcept()
        renderRoute(<ProbuildRow build={BUILD} runes={[]} />)

        expand()

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })

    test("opens on the owner's build: runes, skill order, starters, complete build and build path", async () => {
        const api = mockApi({ [`/probuilds/${BUILD.matchId}`]: DETAIL, '/champion.json': unavailable() })
        restoreFetch = api.restore
        renderRoute(<ProbuildRow build={BUILD} runes={RUNES} />)

        expand()

        await screen.findByText('Complete Build')
        expect(api.requests.some((request) => request.path.endsWith(`/probuilds/${BUILD.matchId}`))).toBe(true)
        expect(screen.getByText('Domination')).toBeDefined()
        expect(screen.getByText('Sorcery')).toBeDefined()
        expect(screen.getByAltText('Electrocute').className).not.toContain('grayscale')
        expect(screen.getByAltText('Dark Harvest').className).toContain('grayscale')
        expect(screen.getByAltText('Manaflow Band').className).not.toContain('grayscale')
        expect(screen.getByText('Spells')).toBeDefined()
        expect(screen.getByText('Starters')).toBeDefined()
        expect(screen.getByText('Build Path')).toBeDefined()
        expect(screen.getByText('15:00')).toBeDefined()
        expect(screen.getByText('20:00')).toBeDefined()
        expect(screen.getAllByTitle('Role Bound').length).toBeGreaterThan(0)
        for (const label of ['Q', 'W', 'E', 'R']) expect(screen.getByText(label)).toBeDefined()
    })

    test('the summary tab shows both teams with pros linked, other players named and unknown ones hidden', async () => {
        restoreFetch = mockApi({ [`/probuilds/${BUILD.matchId}`]: DETAIL, '/champion.json': unavailable() }).restore
        renderRoute(<ProbuildRow build={BUILD} runes={RUNES} />)

        expand()
        fireEvent.click(await screen.findByRole('button', { name: 'Summary' }))

        expect(screen.getAllByText('Blue Team').length).toBeGreaterThan(0)
        expect(screen.getAllByText('Red Team').length).toBeGreaterThan(0)
        const proLinks = screen.getAllByRole('link', { name: 'Faker' })
        expect(proLinks[0]?.getAttribute('href')).toBe('/player/faker')
        expect(screen.getAllByText('Chovy#KR2').length).toBeGreaterThan(0)
        expect(screen.getAllByText('???').length).toBeGreaterThan(0)
        const register = screen.getAllByRole('link', { name: 'Register on Prosbase' })
        expect(register[0]?.getAttribute('href')).toBe('/create-profile?ghost_name=Chovy')

        fireEvent.click(screen.getByRole('button', { name: 'Build' }))
        expect(screen.getByText('Complete Build')).toBeDefined()
    })

    test('without the owner in the match it goes straight to the scoreboard', async () => {
        restoreFetch = mockApi({ [`/probuilds/${BUILD.matchId}`]: DETAIL, '/champion.json': unavailable() }).restore
        renderRoute(<ProbuildRow build={{ ...BUILD, matchInfoId: 999 }} runes={RUNES} />)

        expand()

        expect((await screen.findAllByText('Blue Team')).length).toBeGreaterThan(0)
        expect(screen.queryByRole('button', { name: 'Build' })).toBeNull()
        const table = screen.getAllByRole('table')[0] as HTMLElement
        expect(within(table).getByText('Summoner')).toBeDefined()
    })
})
