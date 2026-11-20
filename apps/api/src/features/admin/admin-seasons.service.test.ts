import { beforeEach, describe, expect, setSystemTime, test, afterEach } from 'bun:test'
import { NotFoundError } from '../../lib/errors.ts'
import { answerByStatement, argumentOf, database, statementOf, whereParams } from '../../test/setup.ts'
import {
    createSeason,
    createSplit,
    setCurrentSplit,
    updateRegionWindow,
    updateSeason,
    updateSplit,
    upsertRegionWindow,
} from './admin-seasons.service.ts'

const NOW = new Date('2026-11-20T12:00:00Z')

beforeEach(() => {
    database.reset()
    setSystemTime(NOW)
})
afterEach(() => setSystemTime())

// The stub answers a write with the row it was given, the way `returning()` hands back what
// was stored.
const echo = (method: 'values' | 'set') => (query: Parameters<typeof argumentOf>[0]) => [argumentOf(query, method)]

describe('seasons', () => {
    test('creates a season from the input', async () => {
        answerByStatement({ 'insert seasons': echo('values') })

        expect(await createSeason({ name: '2026', order: 3 })).toEqual({ name: '2026', order: 3 } as never)
    })

    test('stamps the update time', async () => {
        const asked = answerByStatement({ 'update seasons': echo('set') })

        expect(await updateSeason(1, { name: '2026', order: 3 })).toEqual({ name: '2026', order: 3, updatedAt: NOW } as never)
        expect(whereParams(asked[0]!)).toEqual([1])
    })

    test('answers not found for an unknown season', async () => {
        answerByStatement({ 'update seasons': () => [] })

        await expect(updateSeason(1, { name: '2026', order: 3 })).rejects.toBeInstanceOf(NotFoundError)
    })
})

describe('splits', () => {
    test('trims the name and stores a blank one as null', async () => {
        answerByStatement({ 'insert splits': echo('values') })

        expect(await createSplit({ seasonId: 2, name: '  Split 1 ', order: 1 })).toEqual({
            seasonId: 2,
            name: 'Split 1',
            order: 1,
        } as never)
        expect(await createSplit({ seasonId: 2, name: '   ', order: 2 })).toMatchObject({ name: null })
    })

    test('updates the name and order the same way', async () => {
        answerByStatement({ 'update splits': echo('set') })

        expect(await updateSplit(5, { name: ' Split 2', order: 2 })).toEqual({ name: 'Split 2', order: 2, updatedAt: NOW } as never)
    })

    test('answers not found for an unknown split', async () => {
        answerByStatement({ 'update splits': () => [] })

        await expect(updateSplit(5, { name: null, order: 1 })).rejects.toBeInstanceOf(NotFoundError)
    })
})

describe('setCurrentSplit', () => {
    test('flags the split, then clears every other one, in one transaction', async () => {
        const asked = answerByStatement({ 'update splits': (query) => [{ id: 5, ...(argumentOf(query, 'set') as object) }] })

        expect(await setCurrentSplit(5)).toMatchObject({ id: 5, isCurrent: true })

        expect(asked.map((query) => [statementOf(query), argumentOf(query, 'set'), query.transaction])).toEqual([
            ['update splits', { isCurrent: true, updatedAt: NOW }, 1],
            ['update splits', { isCurrent: false, updatedAt: NOW }, 1],
        ])
        expect(asked.map(whereParams)).toEqual([[5], [5]])
    })

    test('leaves the current split alone when the id is unknown', async () => {
        const asked = answerByStatement({ 'update splits': () => [] })

        await expect(setCurrentSplit(99)).rejects.toBeInstanceOf(NotFoundError)
        expect(asked).toHaveLength(1)
    })
})

describe('region windows', () => {
    test('upper-cases the region and parses the end date', async () => {
        answerByStatement({ 'insert split_region_windows': echo('values') })

        expect(await upsertRegionWindow({ splitId: 5, regionCode: 'euw', endAt: '2026-12-01T00:00:00Z' })).toEqual({
            splitId: 5,
            regionCode: 'EUW',
            endAt: new Date('2026-12-01T00:00:00Z'),
        } as never)
    })

    // Saving the same split and region twice moves the end date instead of failing.
    test('updates the end date of a window that already exists', async () => {
        const asked = answerByStatement({ 'insert split_region_windows': echo('values') })

        await upsertRegionWindow({ splitId: 5, regionCode: 'EUW', endAt: null })

        const conflict = argumentOf(asked[0]!, 'onConflictDoUpdate') as { set: object }
        expect(conflict.set).toEqual({ endAt: null, updatedAt: NOW })
    })

    test('stamps the archive time only when archiving', async () => {
        answerByStatement({ 'update split_region_windows': echo('set') })

        expect(await updateRegionWindow(1, { endAt: '2026-12-01T00:00:00Z', isArchived: true })).toEqual({
            endAt: new Date('2026-12-01T00:00:00Z'),
            isArchived: true,
            archivedAt: NOW,
            updatedAt: NOW,
        } as never)
        expect(await updateRegionWindow(1, {})).toMatchObject({ endAt: null, isArchived: false, archivedAt: null })
    })

    test('answers not found for an unknown window', async () => {
        answerByStatement({ 'update split_region_windows': () => [] })

        await expect(updateRegionWindow(1, {})).rejects.toBeInstanceOf(NotFoundError)
    })
})
