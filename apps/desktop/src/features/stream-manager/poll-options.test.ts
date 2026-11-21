import { describe, expect, test } from 'bun:test'

import { toPollOptions } from './poll-options.ts'

import type { ActiveGame } from '../../tauri/commands.ts'

function game(platformId: string, names: string[]): ActiveGame {
    return {
        gameId: 1,
        platformId,
        gameLength: 600,
        region: platformId.toLowerCase(),
        proPlayers: names.map((name) => ({
            rosterName: name,
            slug: name.toLowerCase(),
            role: null,
            photo: null,
            nationalities: [],
            championId: 1,
            gameName: `${name}Riot`,
            tagLine: 'TAG',
            rank: null,
            leaguePoints: null,
        })),
    }
}

describe('toPollOptions', () => {
    test('numbers the options and spectates the first pro of each game', () => {
        const [option] = toPollOptions([game('euw', ['Caps', 'Upset'])])

        expect(option).toEqual({
            index: 1,
            label: 'EUW — Caps, Upset',
            players: ['Caps', 'Upset'],
            playerSlugs: ['caps', 'upset'],
            region: 'euw',
            gameName: 'CapsRiot',
            tagLine: 'TAG',
            votes: 0,
        })
    })

    test('names three pros in the label and counts the rest', () => {
        const [option] = toPollOptions([game('kr', ['Faker', 'Zeus', 'Oner', 'Gumayusi', 'Keria'])])

        expect(option?.label).toBe('KR — Faker, Zeus, Oner +2')
        expect(option?.players).toHaveLength(5)
    })

    test('skips a game without pros instead of failing on it', () => {
        const options = toPollOptions([game('euw', []), game('kr', ['Faker'])])

        expect(options.map((o) => [o.index, o.region, o.gameName])).toEqual([[1, 'kr', 'FakerRiot']])
    })

    test('fills the four options from the games that have pros', () => {
        const games = [game('euw', []), ...['kr', 'na', 'br', 'jp'].map((p) => game(p, ['Pro']))]

        expect(toPollOptions(games).map((o) => o.region)).toEqual(['kr', 'na', 'br', 'jp'])
    })

    test('offers at most four games', () => {
        const options = toPollOptions(['euw', 'kr', 'na', 'br', 'jp'].map((p) => game(p, ['Pro'])))

        expect(options.map((o) => o.index)).toEqual([1, 2, 3, 4])
        expect(options.map((o) => o.region)).toEqual(['euw', 'kr', 'na', 'br'])
    })
})
