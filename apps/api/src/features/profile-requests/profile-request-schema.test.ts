import { describe, expect, test } from 'bun:test'

import { profileRequestSchema } from './profile-request-schema.ts'

describe('profileRequestSchema', () => {
    test('trims fields and turns blanks into null', () => {
        const parsed = profileRequestSchema.parse({
            discord: '  ',
            ghostName: 'Hide on bush#KR1',
            role: 'MIDDLE',
            rosterName: '  Faker ',
        })
        expect(parsed).toEqual({
            discord: null,
            ghostName: 'Hide on bush#KR1',
            note: null,
            role: 'MIDDLE',
            rosterName: 'Faker',
            socialLinks: null,
        })
    })

    test('requires a roster name', () => {
        expect(
            profileRequestSchema.safeParse({ rosterName: '   ' }).success
        ).toBe(false)
    })

    test('rejects unknown roles and overly long fields', () => {
        expect(
            profileRequestSchema.safeParse({
                role: 'CARRY',
                rosterName: 'Faker',
            }).success
        ).toBe(false)
        expect(
            profileRequestSchema.safeParse({ rosterName: 'x'.repeat(65) })
                .success
        ).toBe(false)
    })
})
