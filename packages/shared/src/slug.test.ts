import { describe, expect, test } from 'bun:test'

import { slugify } from './slug.ts'

describe('slugify', () => {
    test('keeps the slugs already stored for players and teams', () => {
        expect(slugify('Faker')).toBe('faker')
        expect(slugify('호희')).toBe('호희')
        expect(slugify('여신 오노데라 여')).toBe('여신-오노데라-여')
        expect(slugify('Âfrox')).toBe('âfrox')
        expect(slugify('Alén Stark')).toBe('alén-stark')
    })

    test('spells out ampersands and collapses separators', () => {
        expect(slugify('Fnatic & Friends')).toBe('fnatic-and-friends')
        expect(slugify('  T1 -- Academy!! ')).toBe('t1-academy')
    })

    test('composes decomposed accents the same way as precomposed ones', () => {
        expect(slugify('Alén')).toBe(slugify('Alén'))
    })

    test('accepts numeric wiki ids and returns empty for names with no letters or digits', () => {
        expect(slugify(1234)).toBe('1234')
        expect(slugify('!!!')).toBe('')
    })
})
