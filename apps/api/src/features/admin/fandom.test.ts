import { describe, expect, test } from 'bun:test'

import { playerSourceCell } from './fandom.ts'

describe('playerSourceCell', () => {
    test('a Leaguepedia player links to their wiki page by page id', () => {
        expect(playerSourceCell('fandom', 158918)).toEqual({
            hyperlink: 'https://lol.fandom.com/index.php?curid=158918',
            text: 'https://lol.fandom.com/index.php?curid=158918',
        })
    })

    test('a player added by hand has no wiki page and stays "manual"', () => {
        expect(playerSourceCell('manual', -3)).toBe('manual')
    })
})
