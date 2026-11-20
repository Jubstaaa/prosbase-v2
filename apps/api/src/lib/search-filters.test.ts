import { describe, expect, test } from 'bun:test'
import { parseRiotId } from './search-filters.ts'

describe('parseRiotId', () => {
    test('plain name has no tag', () => {
        expect(parseRiotId('Faker')).toEqual({ name: 'Faker', tagLine: null })
    })

    test('splits a full Riot ID', () => {
        expect(parseRiotId('Hide on bush#KR1')).toEqual({ name: 'Hide on bush', tagLine: 'KR1' })
    })

    test('trims around the separator', () => {
        expect(parseRiotId('Chovy #KR2')).toEqual({ name: 'Chovy', tagLine: 'KR2' })
    })

    test('a trailing hash is not a tag', () => {
        expect(parseRiotId('Caps#')).toEqual({ name: 'Caps', tagLine: null })
    })

    // Falling back to the raw query keeps a leading-hash search matchable instead of
    // searching for an empty name, which would return the whole table's prefix matches.
    test('leading hash falls back to the raw query', () => {
        expect(parseRiotId('#KR1')).toEqual({ name: '#KR1', tagLine: 'KR1' })
    })

    test('only the first hash separates name from tag', () => {
        expect(parseRiotId('a#b#c')).toEqual({ name: 'a', tagLine: 'b#c' })
    })
})
