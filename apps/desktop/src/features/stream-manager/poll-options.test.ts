import { describe, expect, test } from 'bun:test'

import type { ActiveGame } from '../../tauri/commands.ts'

import { toPollOptions } from './poll-options.ts'

function game(platformId: string, names: string[]): ActiveGame {
    return {
        gameId: 1,
        gameLength: 600,
        platformId,
        proPlayers: names.map(name => ({
            championId: 1,
            gameName: `${name}Riot`,
            leaguePoints: null,
            nationalities: [],
            photo: null,
            rank: null,
            role: null,
            rosterName: name,
            slug: name.toLowerCase(),
            tagLine: 'TAG',
        })),
        region: platformId.toLowerCase(),
    }
}

describe('toPollOptions', () => {
    test('numbers the options and spectates the first pro of each game', () => {
        const [option] = toPollOptions([game('euw', ['Caps', 'Upset'])])

        expect(option).toEqual({
            gameName: 'CapsRiot',
            index: 1,
            label: 'EUW — Caps, Upset',
            players: ['Caps', 'Upset'],
            playerSlugs: ['caps', 'upset'],
            region: 'euw',
            tagLine: 'TAG',
            votes: 0,
        })
    })

    test('names three pros in the label and counts the rest', () => {
        const [option] = toPollOptions([
            game('kr', ['Faker', 'Zeus', 'Oner', 'Gumayusi', 'Keria']),
        ])

        expect(option?.label).toBe('KR — Faker, Zeus, Oner +2')
        expect(option?.players).toHaveLength(5)
    })

    test('skips a game without pros instead of failing on it', () => {
        const options = toPollOptions([game('euw', []), game('kr', ['Faker'])])

        expect(options.map(o => [o.index, o.region, o.gameName])).toEqual([
            [1, 'kr', 'FakerRiot'],
        ])
    })

    test('fills the four options from the games that have pros', () => {
        const games = [
            game('euw', []),
            ...['kr', 'na', 'br', 'jp'].map(p => game(p, ['Pro'])),
        ]

        expect(toPollOptions(games).map(o => o.region)).toEqual([
            'kr',
            'na',
            'br',
            'jp',
        ])
    })

    test('offers at most four games', () => {
        const options = toPollOptions(
            ['euw', 'kr', 'na', 'br', 'jp'].map(p => game(p, ['Pro']))
        )

        expect(options.map(o => o.index)).toEqual([1, 2, 3, 4])
        expect(options.map(o => o.region)).toEqual(['euw', 'kr', 'na', 'br'])
    })
})
