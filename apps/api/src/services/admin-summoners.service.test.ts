import { describe, expect, test } from 'bun:test'
import { isForeignKeyViolation } from './admin-summoners.service.ts'

const postgresError = (code: string) => Object.assign(new Error('postgres error'), { code })

describe('isForeignKeyViolation', () => {
    test('recognises the Postgres code on the error itself', () => {
        expect(isForeignKeyViolation(postgresError('23503'))).toBe(true)
    })

    test('recognises it under the error drizzle wraps around the driver error', () => {
        expect(isForeignKeyViolation(new Error('Failed query', { cause: postgresError('23503') }))).toBe(true)
    })

    test('is false for other failures', () => {
        expect(isForeignKeyViolation(postgresError('23505'))).toBe(false)
        expect(isForeignKeyViolation(new Error('Failed query', { cause: new Error('connection refused') }))).toBe(false)
        expect(isForeignKeyViolation(new Error('violates foreign key constraint 23503'))).toBe(false)
        expect(isForeignKeyViolation(null)).toBe(false)
    })
})
