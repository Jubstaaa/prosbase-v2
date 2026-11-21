import { beforeEach, describe, expect, test } from 'bun:test'
import { NotFoundError } from '../../lib/errors.ts'
import {
    answerByStatement,
    argumentOf,
    cacheRedis,
    database,
    redis,
    statementOf,
    whereParams,
    type RecordedQuery,
} from '../../test/setup.ts'
import {
    createPentakillVideo,
    deletePentakillVideo,
    listPentakills,
    listPentakillVideos,
    updatePentakillVideo,
} from './admin-pentakills.service.ts'

const CACHED_PROFILE = 'players:/api/players/faker:'

beforeEach(() => {
    database.reset()
    redis.entries.clear()
    cacheRedis.entries.clear()
    cacheRedis.entries.set(CACHED_PROFILE, '{}')
})

const cacheDropped = () => !cacheRedis.entries.has(CACHED_PROFILE)
const isPage = (query: RecordedQuery) => query.path.includes('limit')

describe('listPentakills', () => {
    const pentakill = { summonerId: 'p1', pentaKills: 1, championId: 157 }

    test('lists the latest patch only and counts it', async () => {
        cacheRedis.entries.set('latest-patch', '26.22')
        const asked = answerByStatement({ 'select summoners_match_info': (query) => (isPage(query) ? [pentakill] : [{ total: '7' }]) })

        expect(await listPentakills({ limit: 10, offset: 0 })).toEqual({ rows: [pentakill], patch: '26.22', total: 7 } as never)
        for (const query of asked) expect(whereParams(query)).toContain('26.22')
    })

    test('lists every patch when none is known yet', async () => {
        // The latest-patch lookup finds no game either.
        answerByStatement({ 'select summoners_match_info': () => [] })

        expect(await listPentakills({ limit: 10, offset: 0 })).toEqual({ rows: [], patch: null, total: 0 })
    })

    test('narrows to the accounts the search finds', async () => {
        cacheRedis.entries.set('latest-patch', '26.22')
        const asked = answerByStatement({
            'select summoners': () => [{ id: 'puuid-a' }, { id: 'puuid-b' }],
            'select summoners_match_info': (query) => (isPage(query) ? [] : [{ total: 0 }]),
        })

        await listPentakills({ search: 'faker', limit: 10, offset: 0 })

        const page = asked.find((query) => statementOf(query) === 'select summoners_match_info' && isPage(query))!
        expect(whereParams(page)).toContain('puuid-a')
        expect(whereParams(page)).toContain('puuid-b')
    })
})

describe('listPentakillVideos', () => {
    test('returns the page and its total', async () => {
        const video = { id: 1, url: 'https://youtu.be/a' }
        answerByStatement({ 'select player_pentakill_videos': (query) => (isPage(query) ? [video] : [{ total: 1 }]) })

        expect(await listPentakillVideos({ search: 'faker', limit: 10, offset: 0 })).toEqual({ rows: [video], total: 1 } as never)
    })

    test('lists everything without a search', async () => {
        const asked = answerByStatement({ 'select player_pentakill_videos': () => [] })

        expect(await listPentakillVideos({ limit: 10, offset: 0 })).toEqual({ rows: [], total: 0 })
        for (const query of asked) expect(whereParams(query)).toEqual([])
    })
})

describe('pentakill video writes', () => {
    const input = { playerId: 5, championId: 157, url: 'https://youtu.be/a' }

    test('creating a video drops the player caches', async () => {
        answerByStatement({ 'insert player_pentakill_videos': (query) => [{ id: 1, ...(argumentOf(query, 'values') as object) }] })

        expect(await createPentakillVideo(input)).toEqual({ id: 1, ...input } as never)
        expect(cacheDropped()).toBe(true)
    })

    test('updating a video stamps it and drops the caches', async () => {
        const asked = answerByStatement({
            'update player_pentakill_videos': (query) => [{ id: 1, ...(argumentOf(query, 'set') as object) }],
        })

        const updated = await updatePentakillVideo(1, input)
        expect(updated).toMatchObject({ id: 1, ...input })
        expect(updated.updatedAt).toBeInstanceOf(Date)
        expect(whereParams(asked[0]!)).toEqual([1])
        expect(cacheDropped()).toBe(true)
    })

    test('updating an unknown video answers not found and keeps the caches', async () => {
        answerByStatement({ 'update player_pentakill_videos': () => [] })

        await expect(updatePentakillVideo(1, input)).rejects.toBeInstanceOf(NotFoundError)
        expect(cacheDropped()).toBe(false)
    })

    test('deleting an unknown video answers not found', async () => {
        answerByStatement({ 'delete player_pentakill_videos': () => [] })

        await expect(deletePentakillVideo(1)).rejects.toBeInstanceOf(NotFoundError)
        expect(cacheDropped()).toBe(false)
    })

    test('deleting a video drops the caches', async () => {
        const asked = answerByStatement({ 'delete player_pentakill_videos': () => [{ id: 1 }] })

        await deletePentakillVideo(1)

        expect(whereParams(asked[0]!)).toEqual([1])
        expect(cacheDropped()).toBe(true)
    })
})
