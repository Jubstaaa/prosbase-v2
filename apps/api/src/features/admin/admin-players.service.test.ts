import { beforeEach, describe, expect, test } from 'bun:test'

import type { ManualPlayerInput } from './admin-schemas.ts'

import { NotFoundError } from '../../lib/errors.ts'
import {
    answerByStatement,
    argumentOf,
    cacheRedis,
    database,
    executedParams,
    type RecordedQuery,
    statementOf,
    whereParams,
} from '../../test/setup.ts'
import {
    exportPlayers,
    listManualPlayers,
    searchPlayers,
} from './admin-players-list.service.ts'
import { mergeManualPlayer } from './admin-players-merge.service.ts'
import {
    createManualPlayer,
    deleteManualPlayer,
    setWomenLeague,
    updateManualPlayer,
} from './admin-players.service.ts'

const CACHED_PROFILE = 'players:/api/players/faker:'

beforeEach(() => {
    database.reset()
    cacheRedis.entries.clear()
    cacheRedis.entries.set(CACHED_PROFILE, '{}')
})

const cacheDropped = () => !cacheRedis.entries.has(CACHED_PROFILE)

function expectOneTransaction(asked: RecordedQuery[]) {
    expect(new Set(writes(asked).map(query => query.transaction))).toEqual(
        new Set([1])
    )
}

function writes(asked: RecordedQuery[]) {
    return asked.filter(query =>
        ['delete', 'execute', 'insert', 'update'].includes(
            String(query.path[0])
        )
    )
}

const valuesOf = (asked: RecordedQuery[], statement: string) =>
    asked
        .filter(query => statementOf(query) === statement)
        .map(query => argumentOf(query, 'values'))

describe('createManualPlayer', () => {
    function answerCreate({ lowestId = 0, takenSlugs = [] as string[] } = {}) {
        return answerByStatement({
            'delete player_nationalities': () => [],
            'delete player_social_links': () => [],
            'execute': () => [],
            'insert player_nationalities': () => [],
            'insert player_social_links': () => [],
            'insert players': query => [argumentOf(query, 'values')],
            'query players': () =>
                takenSlugs.map((slug, index) => ({ id: index + 1, slug })),
            'select players': () => [{ nextId: lowestId - 1 }],
            'update summoners': () => [],
        })
    }

    const input: ManualPlayerInput = { rosterName: 'Faker' }

    test('gives the player the next free negative id and the plain slug when it is free', async () => {
        answerCreate({ lowestId: -4 })

        const created = await createManualPlayer(input)

        expect(created).toMatchObject({
            id: -5,
            rosterName: 'Faker',
            slug: 'faker',
            source: 'manual',
        })
    })

    test('numbers the slug past the ones already taken', async () => {
        answerCreate({ takenSlugs: ['faker', 'faker-1', 'faker-3'] })

        expect(await createManualPlayer(input)).toMatchObject({
            slug: 'faker-2',
        })
    })

    test('falls back to "player" when the name has nothing a slug can keep', async () => {
        answerCreate()

        expect(await createManualPlayer({ rosterName: '!!!' })).toMatchObject({
            slug: 'player',
        })
    })

    test('trims optional fields, upper-cases the role and stores blanks as null', async () => {
        answerCreate()

        const created = await createManualPlayer({
            birthdate: '',
            photo: '   ',
            realName: '  Lee Sang-hyeok ',
            role: ' mid ',
            rosterName: 'Faker',
        })

        expect(created).toMatchObject({
            birthdate: null,
            photo: null,
            realName: 'Lee Sang-hyeok',
            role: 'MID',
            teamId: null,
        })
    })

    test('keeps valid, distinct country codes and complete social links', async () => {
        const asked = answerCreate()

        await createManualPlayer({
            ...input,
            nationalities: [' kr ', 'KR', 'KOR', '1A', 'us'],
            socialLinks: [
                { link: ' https://x.com/faker ', platform: ' twitter ' },
                { link: '  ', platform: 'twitch' },
                { link: 'https://example.com', platform: ' ' },
            ],
        })

        expect(valuesOf(asked, 'insert player_nationalities')).toEqual([
            [
                { countryCode: 'KR', playerId: -1 },
                { countryCode: 'US', playerId: -1 },
            ],
        ])
        expect(valuesOf(asked, 'insert player_social_links')).toEqual([
            [
                {
                    link: 'https://x.com/faker',
                    platform: 'TWITTER',
                    playerId: -1,
                },
            ],
        ])
    })

    test('writes no relation rows when none are given', async () => {
        const asked = answerCreate()

        await createManualPlayer({
            ...input,
            nationalities: ['xyz'],
            socialLinks: [],
        })

        expect(valuesOf(asked, 'insert player_nationalities')).toEqual([])
        expect(valuesOf(asked, 'insert player_social_links')).toEqual([])
        expect(
            asked.filter(query => statementOf(query) === 'update summoners')
        ).toEqual([])
    })

    test('assigns each listed account once to the new player', async () => {
        const asked = answerCreate()

        await createManualPlayer({
            ...input,
            puuids: ['puuid-a', '', 'puuid-b', 'puuid-a'],
        })

        const assign = asked.find(
            query => statementOf(query) === 'update summoners'
        )!
        expect(argumentOf(assign, 'set')).toMatchObject({ playerId: -1 })
        expect(whereParams(assign)).toEqual(['puuid-a', 'puuid-b'])
    })

    test('takes the manual-player lock before choosing the id and slug, all in one transaction', async () => {
        const asked = answerCreate()

        await createManualPlayer(input)

        expect(statementOf(asked[0]!)).toBe('execute')
        expectOneTransaction(asked)
        expect(cacheDropped()).toBe(true)
    })

    test('fails when the insert returns no row, without dropping caches', async () => {
        answerByStatement({
            'execute': () => [],
            'insert players': () => [],
            'query players': () => [],
            'select players': () => [],
        })

        await expect(createManualPlayer(input)).rejects.toThrow(
            'Manual player insert returned no row'
        )
        expect(cacheDropped()).toBe(false)
    })
})

describe('updateManualPlayer', () => {
    function answerUpdate({
        assigned = [] as string[],
        exists = true,
        takenSlugs = [] as { id: number; slug: string }[],
        updated = true,
    } = {}) {
        return answerByStatement({
            'delete player_nationalities': () => [],
            'delete player_social_links': () => [],
            'execute': () => [],
            'insert player_nationalities': () => [],
            'insert player_social_links': () => [],
            'query players': query =>
                query.path.at(-1) === 'findFirst'
                    ? exists
                        ? { id: -3 }
                        : undefined
                    : takenSlugs,
            'query summoners': () => assigned.map(id => ({ id })),
            'update players': query =>
                updated
                    ? [{ id: -3, ...(argumentOf(query, 'set') as object) }]
                    : [],
            'update summoners': () => [],
        })
    }

    test('refuses a player that is not a manual one, writing nothing', async () => {
        const asked = answerUpdate({ exists: false })

        await expect(
            updateManualPlayer(-3, { rosterName: 'Faker' })
        ).rejects.toBeInstanceOf(NotFoundError)
        expect(writes(asked)).toEqual([])
    })

    test('keeps the player its own slug instead of numbering past it', async () => {
        answerUpdate({ takenSlugs: [{ id: -3, slug: 'faker' }] })

        expect(
            await updateManualPlayer(-3, { rosterName: 'Faker' })
        ).toMatchObject({ slug: 'faker' })
    })

    test('numbers the slug past another player that holds it', async () => {
        answerUpdate({ takenSlugs: [{ id: 7, slug: 'faker' }] })

        expect(
            await updateManualPlayer(-3, { rosterName: 'Faker' })
        ).toMatchObject({ slug: 'faker-1' })
    })

    test('cleans fields the same way a new player does', async () => {
        answerUpdate()

        const updated = await updateManualPlayer(-3, {
            photo: ' a.webp ',
            realName: ' ',
            role: 'top ',
            rosterName: 'Faker',
            teamId: 4,
        })

        expect(updated).toMatchObject({
            birthdate: null,
            photo: 'a.webp',
            realName: null,
            role: 'TOP',
            teamId: 4,
        })
    })

    test('releases the accounts it had before assigning the listed ones, in one transaction', async () => {
        const asked = answerUpdate({ assigned: ['old-a', 'old-b'] })

        await updateManualPlayer(-3, {
            puuids: ['new-a', 'new-a'],
            rosterName: 'Faker',
        })

        const assignments = asked.filter(
            query => statementOf(query) === 'update summoners'
        )
        expect(
            assignments.map(query => [
                (argumentOf(query, 'set') as { playerId: unknown }).playerId,
                whereParams(query),
            ])
        ).toEqual([
            [null, ['old-a', 'old-b']],
            [-3, ['new-a']],
        ])
        expectOneTransaction(asked)
        expect(cacheDropped()).toBe(true)
    })

    test('keeps the accounts it has when the input does not list any', async () => {
        const asked = answerUpdate({ assigned: ['old-a'] })

        await updateManualPlayer(-3, { rosterName: 'Faker' })

        expect(
            asked.filter(query => statementOf(query) === 'update summoners')
        ).toEqual([])
    })

    test('releases every account for an empty list', async () => {
        const asked = answerUpdate({ assigned: ['old-a'] })

        await updateManualPlayer(-3, { puuids: [], rosterName: 'Faker' })

        const assignments = asked.filter(
            query => statementOf(query) === 'update summoners'
        )
        expect(
            assignments.map(query => [
                (argumentOf(query, 'set') as { playerId: unknown }).playerId,
                whereParams(query),
            ])
        ).toEqual([[null, ['old-a']]])
    })

    test('touches no accounts when it had none and none are listed', async () => {
        const asked = answerUpdate()

        await updateManualPlayer(-3, { rosterName: 'Faker' })

        expect(
            asked.filter(query => statementOf(query) === 'update summoners')
        ).toEqual([])
    })

    test('reports a player deleted between the check and the update as not found', async () => {
        answerUpdate({ updated: false })

        await expect(
            updateManualPlayer(-3, { rosterName: 'Faker' })
        ).rejects.toBeInstanceOf(NotFoundError)
    })
})

describe('deleteManualPlayer', () => {
    test('unassigns its accounts and deletes it in one transaction', async () => {
        const asked = answerByStatement({
            'delete players': () => [],
            'query players': () => ({ id: -3 }),
            'update summoners': () => [],
        })

        await deleteManualPlayer(-3)

        const unassign = asked.find(
            query => statementOf(query) === 'update summoners'
        )!
        expect(argumentOf(unassign, 'set')).toMatchObject({ playerId: null })
        expect(whereParams(unassign)).toEqual([-3])
        expect(writes(asked).map(statementOf)).toEqual([
            'update summoners',
            'delete players',
        ])
        expectOneTransaction(asked)
        expect(cacheDropped()).toBe(true)
    })

    test('refuses a player that is not a manual one', async () => {
        const asked = answerByStatement({ 'query players': () => undefined })

        await expect(deleteManualPlayer(5)).rejects.toBeInstanceOf(
            NotFoundError
        )
        expect(writes(asked)).toEqual([])
    })
})

describe('setWomenLeague', () => {
    test('returns the saved flag and drops the player caches', async () => {
        answerByStatement({
            'update players': () => [{ id: 5, womenLeague: true }],
        })

        expect(await setWomenLeague(5, true)).toEqual({
            id: 5,
            womenLeague: true,
        })
        expect(cacheDropped()).toBe(true)
    })

    test('answers not found for an unknown player', async () => {
        answerByStatement({ 'update players': () => [] })

        await expect(setWomenLeague(5, true)).rejects.toBeInstanceOf(
            NotFoundError
        )
        expect(cacheDropped()).toBe(false)
    })
})

describe('mergeManualPlayer', () => {
    const manual = { id: -3, rosterName: 'Faker', slug: 'faker-1' }
    const target = { id: 42, rosterName: 'Faker', slug: 'faker' }

    const video = (id: number, playerId: number, url: string) => ({
        championId: 157,
        id,
        playerId,
        url,
    })

    function answerMerge({
        failOn = '',
        found = { manual, target },
        videos = [video(11, manual.id, 'https://youtu.be/a')],
    }: {
        failOn?: string
        found?: { manual?: object; target?: object }
        videos?: ReturnType<typeof video>[]
    } = {}) {
        let lookups = 0
        const answer = (statement: string, rows: unknown) => () => {
            if (statement === failOn) throw new Error('connection lost')
            return rows
        }
        return answerByStatement({
            'delete players': answer('delete players', []),
            'execute': answer('execute', []),

            'query players': () =>
                lookups++ === 0 ? found.manual : found.target,
            'select player_pentakill_videos': query =>
                videos.filter(row => whereParams(query).includes(row.playerId)),
            'update player_pentakill_videos': answer(
                'update player_pentakill_videos',
                []
            ),
            'update players': answer('update players', []),
            'update summoners': answer('update summoners', []),
        })
    }

    test('moves accounts and pentakill videos, carries over social links and countries, then deletes the manual player', async () => {
        const asked = answerMerge()

        await mergeManualPlayer(manual.id, target.id)

        const moved = writes(asked).filter(
            query =>
                statementOf(query).startsWith('update ') &&
                statementOf(query) !== 'update players'
        )
        expect(
            moved.map(query => [
                statementOf(query),
                (argumentOf(query, 'set') as { playerId: unknown }).playerId,
                whereParams(query),
            ])
        ).toEqual([
            ['update summoners', target.id, [manual.id]],
            ['update player_pentakill_videos', target.id, [11]],
        ])

        const copies = asked
            .filter(query => statementOf(query) === 'execute')
            .map(executedParams)
        expect(copies).toEqual([
            [target.id, manual.id],
            [target.id, manual.id],
        ])
        const deleted = asked.find(
            query => statementOf(query) === 'delete players'
        )!
        expect(whereParams(deleted)).toEqual([manual.id])
        expect(writes(asked).at(-1)).toBe(deleted)
        expect(cacheDropped()).toBe(true)
    })

    test('moves only the pentakill videos the target does not already have', async () => {
        const asked = answerMerge({
            videos: [
                video(11, manual.id, 'https://youtu.be/a'),
                video(12, manual.id, 'https://youtu.be/b'),
                video(21, target.id, 'https://youtu.be/a'),
            ],
        })

        await mergeManualPlayer(manual.id, target.id)

        const read = asked.filter(
            query => statementOf(query) === 'select player_pentakill_videos'
        )
        expect(read.map(whereParams)).toEqual([[manual.id, target.id]])
        const moved = asked.filter(
            query => statementOf(query) === 'update player_pentakill_videos'
        )
        expect(moved.map(whereParams)).toEqual([[12]])
    })

    test('moves no videos when the manual player has none the target lacks', async () => {
        const asked = answerMerge({
            videos: [video(21, target.id, 'https://youtu.be/a')],
        })

        await mergeManualPlayer(manual.id, target.id)

        expect(
            asked.some(
                query => statementOf(query) === 'update player_pentakill_videos'
            )
        ).toBe(false)
    })

    test('keeps the target its own slug: only the women league flag is filled in from the manual player', async () => {
        const asked = answerMerge()

        await mergeManualPlayer(manual.id, target.id)

        const targetUpdate = asked.find(
            query => statementOf(query) === 'update players'
        )!
        expect(Object.keys(argumentOf(targetUpdate, 'set') as object)).toEqual([
            'womenLeague',
        ])
        expect(whereParams(targetUpdate).at(-1)).toBe(target.id)
    })

    test('runs every step in one transaction', async () => {
        const asked = answerMerge()

        await mergeManualPlayer(manual.id, target.id)

        expect(writes(asked)).toHaveLength(6)
        expectOneTransaction(asked)
    })

    test('a failure part way rejects with the error, after only transactional writes', async () => {
        const asked = answerMerge({ failOn: 'update players' })

        await expect(mergeManualPlayer(manual.id, target.id)).rejects.toThrow(
            'connection lost'
        )

        expect(writes(asked).length).toBeGreaterThan(1)
        expectOneTransaction(asked)
        expect(
            asked.some(query => statementOf(query) === 'delete players')
        ).toBe(false)
        expect(cacheDropped()).toBe(false)
    })

    test('refuses an unknown manual player before writing anything', async () => {
        const asked = answerMerge({ found: { target } })

        await expect(mergeManualPlayer(manual.id, target.id)).rejects.toThrow(
            'Manual player not found'
        )
        expect(writes(asked)).toEqual([])
    })

    test('refuses a target that is not a Leaguepedia player before writing anything', async () => {
        const asked = answerMerge({ found: { manual } })

        await expect(mergeManualPlayer(manual.id, target.id)).rejects.toThrow(
            'Target fandom player not found'
        )
        expect(writes(asked)).toEqual([])
    })
})

describe('listManualPlayers', () => {
    test('attaches each player its own accounts and counts the total', async () => {
        const asked = answerByStatement({
            'query players': () => [
                { id: -1, rosterName: 'A' },
                { id: -2, rosterName: 'B' },
            ],
            'query summoners': () => [
                { id: 'p1', playerId: -1 },
                { id: 'p2', playerId: -1 },
            ],
            'select players': () => [{ count: '2' }],
        })

        const result = await listManualPlayers(
            { accounts: 'with', search: 'a' },
            { limit: 10, offset: 0 }
        )

        expect(result).toEqual({
            data: [
                {
                    id: -1,
                    rosterName: 'A',
                    summoners: [
                        { id: 'p1', playerId: -1, puuid: 'p1' },
                        { id: 'p2', playerId: -1, puuid: 'p2' },
                    ],
                },
                { id: -2, rosterName: 'B', summoners: [] },
            ],
            total: 2,
        } as never)
        expect(
            whereParams(
                asked.find(query => statementOf(query) === 'query summoners')!
            )
        ).toEqual([-1, -2])
    })

    test('skips the account lookup on an empty page', async () => {
        const asked = answerByStatement({
            'query players': () => [],
            'select players': () => [],
        })

        expect(
            await listManualPlayers(
                { accounts: 'without', source: 'fandom' },
                { limit: 10, offset: 0 }
            )
        ).toEqual({ data: [], total: 0 })
        expect(asked).toHaveLength(2)
    })
})

describe('exportPlayers', () => {
    test('replaces the id and source with the source cell', async () => {
        answerByStatement({
            'select players': () => [
                { id: 5, rosterName: 'Faker', source: 'fandom' },
            ],
        })

        const [row] = await exportPlayers({ source: 'all' })

        expect(row).not.toHaveProperty('id')
        expect(row).toMatchObject({ rosterName: 'Faker' })
        expect(row!.source).toBeTruthy()
    })
})

describe('searchPlayers', () => {
    test('filters by the search and source', async () => {
        const asked = answerByStatement({ 'query players': () => [{ id: 1 }] })

        expect(
            await searchPlayers({ limit: 5, search: 'faker', source: 'manual' })
        ).toEqual([{ id: 1 }] as never)
        expect(whereParams(asked[0]!)).toContain('manual')
    })

    test('lists without conditions when nothing is given', async () => {
        const asked = answerByStatement({ 'query players': () => [] })

        await searchPlayers({ limit: 5 })

        expect(whereParams(asked[0]!)).toEqual([])
    })
})
