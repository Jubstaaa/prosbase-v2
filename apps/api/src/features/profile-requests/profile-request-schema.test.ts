import { describe, expect, test } from 'bun:test'
import { profileRequestSchema } from './profile-request-schema.ts'

describe('profileRequestSchema', () => {
    test('trims fields and turns blanks into null', () => {
        const parsed = profileRequestSchema.parse({ rosterName: '  Faker ', ghostName: 'Hide on bush#KR1', discord: '  ', role: 'MIDDLE' })
        expect(parsed).toEqual({
            ghostName: 'Hide on bush#KR1',
            rosterName: 'Faker',
            role: 'MIDDLE',
            discord: null,
            socialLinks: null,
            note: null,
        })
    })

    test('requires a roster name', () => {
        expect(profileRequestSchema.safeParse({ rosterName: '   ' }).success).toBe(false)
    })

    test('rejects unknown roles and overly long fields', () => {
        expect(profileRequestSchema.safeParse({ rosterName: 'Faker', role: 'CARRY' }).success).toBe(false)
        expect(profileRequestSchema.safeParse({ rosterName: 'x'.repeat(65) }).success).toBe(false)
    })
})
