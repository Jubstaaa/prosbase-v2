import { beforeEach, describe, expect, test } from 'bun:test'
import { NotFoundError } from '../../lib/errors.ts'
import {
    answerByStatement,
    argumentOf,
    cacheRedis,
    database,
    executedParams,
    statementOf,
    whereParams,
    type RecordedQuery,
} from '../../test/setup.ts'
import type { ManualPlayerInput } from './admin-schemas.ts'
import {
    createManualPlayer,
    deleteManualPlayer,
    exportPlayers,
    listManualPlayers,
    mergeManualPlayer,
    searchPlayers,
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

function writes(asked: RecordedQuery[]) {
    return asked.filter((query) => ['insert', 'update', 'delete', 'execute'].includes(String(query.path[0])))
}

// Every write of a multi-step change must sit in the one transaction, so that a failure part
// way leaves nothing behind.
function expectOneTransaction(asked: RecordedQuery[]) {
    expect(new Set(writes(asked).map((query) => query.transaction))).toEqual(new Set([1]))
}

const valuesOf = (asked: RecordedQuery[], statement: string) =>
    asked.filter((query) => statementOf(query) === statement).map((query) => argumentOf(query, 'values'))

describe('createManualPlayer', () => {
    function answerCreate({ takenSlugs = [] as string[], lowestId = 0 } = {}) {
        return answerByStatement({
            execute: () => [],
            'select players': () => [{ nextId: lowestId - 1 }],
            'query players': () => takenSlugs.map((slug, index) => ({ id: index + 1, slug })),
            'insert players': (query) => [argumentOf(query, 'values')],
            'delete player_nationalities': () => [],
            'delete player_social_links': () => [],
            'insert player_nationalities': () => [],
            'insert player_social_links': () => [],
            'update summoners': () => [],
        })
    }

    const input: ManualPlayerInput = { rosterName: 'Faker' }

    test('gives the player the next free negative id and the plain slug when it is free', async () => {
        answerCreate({ lowestId: -4 })

        const created = await createManualPlayer(input)

        expect(created).toMatchObject({ id: -5, source: 'manual', rosterName: 'Faker', slug: 'faker' })
    })

    test('numbers the slug past the ones already taken', async () => {
        answerCreate({ takenSlugs: ['faker', 'faker-1', 'faker-3'] })

        expect(await createManualPlayer(input)).toMatchObject({ slug: 'faker-2' })
    })

    test('falls back to "player" when the name has nothing a slug can keep', async () => {
        answerCreate()

        expect(await createManualPlayer({ rosterName: '!!!' })).toMatchObject({ slug: 'player' })
    })

    test('trims optional fields, upper-cases the role and stores blanks as null', async () => {
        answerCreate()

        const created = await createManualPlayer({
            rosterName: 'Faker',
            realName: '  Lee Sang-hyeok ',
            role: ' mid ',
            photo: '   ',
            birthdate: '',
        })

        expect(created).toMatchObject({ realName: 'Lee Sang-hyeok', role: 'MID', photo: null, birthdate: null, teamId: null })
    })

    test('keeps valid, distinct country codes and complete social links', async () => {
        const asked = answerCreate()

        await createManualPlayer({
            ...input,
            nationalities: [' kr ', 'KR', 'KOR', '1A', 'us'],
            socialLinks: [
                { platform: ' twitter ', link: ' https://x.com/faker ' },
                { platform: 'twitch', link: '  ' },
                { platform: ' ', link: 'https://example.com' },
            ],
        })

        expect(valuesOf(asked, 'insert player_nationalities')).toEqual([
            [
                { playerId: -1, countryCode: 'KR' },
                { playerId: -1, countryCode: 'US' },
            ],
        ])
        expect(valuesOf(asked, 'insert player_social_links')).toEqual([
            [{ playerId: -1, platform: 'TWITTER', link: 'https://x.com/faker' }],
        ])
    })

    test('writes no relation rows when none are given', async () => {
        const asked = answerCreate()

        await createManualPlayer({ ...input, nationalities: ['xyz'], socialLinks: [] })

        expect(valuesOf(asked, 'insert player_nationalities')).toEqual([])
        expect(valuesOf(asked, 'insert player_social_links')).toEqual([])
        expect(asked.filter((query) => statementOf(query) === 'update summoners')).toEqual([])
    })

    test('assigns each listed account once to the new player', async () => {
        const asked = answerCreate()

        await createManualPlayer({ ...input, puuids: ['puuid-a', '', 'puuid-b', 'puuid-a'] })

        const assign = asked.find((query) => statementOf(query) === 'update summoners')!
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
            execute: () => [],
            'select players': () => [],
            'query players': () => [],
            'insert players': () => [],
        })

        await expect(createManualPlayer(input)).rejects.toThrow('Manual player insert returned no row')
        expect(cacheDropped()).toBe(false)
    })
})

describe('updateManualPlayer', () => {
    function answerUpdate({
        exists = true,
        updated = true,
        assigned = [] as string[],
        takenSlugs = [] as Array<{ id: number; slug: string }>,
    } = {}) {
        return answerByStatement({
            'query players': (query) => (query.path.at(-1) === 'findFirst' ? (exists ? { id: -3 } : undefined) : takenSlugs),
            execute: () => [],
            'update players': (query) => (updated ? [{ id: -3, ...(argumentOf(query, 'set') as object) }] : []),
            'query summoners': () => assigned.map((id) => ({ id })),
            'update summoners': () => [],
            'delete player_nationalities': () => [],
            'delete player_social_links': () => [],
            'insert player_nationalities': () => [],
            'insert player_social_links': () => [],
        })
    }

    test('refuses a player that is not a manual one, writing nothing', async () => {
        const asked = answerUpdate({ exists: false })

        await expect(updateManualPlayer(-3, { rosterName: 'Faker' })).rejects.toBeInstanceOf(NotFoundError)
        expect(writes(asked)).toEqual([])
    })

    test('keeps the player its own slug instead of numbering past it', async () => {
        answerUpdate({ takenSlugs: [{ id: -3, slug: 'faker' }] })

        expect(await updateManualPlayer(-3, { rosterName: 'Faker' })).toMatchObject({ slug: 'faker' })
    })

    test('numbers the slug past another player that holds it', async () => {
        answerUpdate({ takenSlugs: [{ id: 7, slug: 'faker' }] })

        expect(await updateManualPlayer(-3, { rosterName: 'Faker' })).toMatchObject({ slug: 'faker-1' })
    })

    test('cleans fields the same way a new player does', async () => {
        answerUpdate()

        const updated = await updateManualPlayer(-3, { rosterName: 'Faker', realName: ' ', role: 'top ', teamId: 4, photo: ' a.webp ' })

        expect(updated).toMatchObject({ realName: null, role: 'TOP', teamId: 4, photo: 'a.webp', birthdate: null })
    })

    test('releases the accounts it had before assigning the listed ones, in one transaction', async () => {
        const asked = answerUpdate({ assigned: ['old-a', 'old-b'] })

        await updateManualPlayer(-3, { rosterName: 'Faker', puuids: ['new-a', 'new-a'] })

        const assignments = asked.filter((query) => statementOf(query) === 'update summoners')
        expect(assignments.map((query) => [(argumentOf(query, 'set') as { playerId: unknown }).playerId, whereParams(query)])).toEqual([
            [null, ['old-a', 'old-b']],
            [-3, ['new-a']],
        ])
        expectOneTransaction(asked)
        expect(cacheDropped()).toBe(true)
    })

    test('keeps the accounts it has when the input does not list any', async () => {
        const asked = answerUpdate({ assigned: ['old-a'] })

        await updateManualPlayer(-3, { rosterName: 'Faker' })

        expect(asked.filter((query) => statementOf(query) === 'update summoners')).toEqual([])
    })

    test('releases every account for an empty list', async () => {
        const asked = answerUpdate({ assigned: ['old-a'] })

        await updateManualPlayer(-3, { rosterName: 'Faker', puuids: [] })

        const assignments = asked.filter((query) => statementOf(query) === 'update summoners')
        expect(assignments.map((query) => [(argumentOf(query, 'set') as { playerId: unknown }).playerId, whereParams(query)])).toEqual([
            [null, ['old-a']],
        ])
    })

    test('touches no accounts when it had none and none are listed', async () => {
        const asked = answerUpdate()

        await updateManualPlayer(-3, { rosterName: 'Faker' })

        expect(asked.filter((query) => statementOf(query) === 'update summoners')).toEqual([])
    })

    test('reports a player deleted between the check and the update as not found', async () => {
        answerUpdate({ updated: false })

        await expect(updateManualPlayer(-3, { rosterName: 'Faker' })).rejects.toBeInstanceOf(NotFoundError)
    })
})

describe('deleteManualPlayer', () => {
    test('unassigns its accounts and deletes it in one transaction', async () => {
        const asked = answerByStatement({
            'query players': () => ({ id: -3 }),
            'update summoners': () => [],
            'delete players': () => [],
        })

        await deleteManualPlayer(-3)

        const unassign = asked.find((query) => statementOf(query) === 'update summoners')!
        expect(argumentOf(unassign, 'set')).toMatchObject({ playerId: null })
        expect(whereParams(unassign)).toEqual([-3])
        expect(writes(asked).map(statementOf)).toEqual(['update summoners', 'delete players'])
        expectOneTransaction(asked)
        expect(cacheDropped()).toBe(true)
    })

    test('refuses a player that is not a manual one', async () => {
        const asked = answerByStatement({ 'query players': () => undefined })

        await expect(deleteManualPlayer(5)).rejects.toBeInstanceOf(NotFoundError)
        expect(writes(asked)).toEqual([])
    })
})

describe('setWomenLeague', () => {
    test('returns the saved flag and drops the player caches', async () => {
        answerByStatement({ 'update players': () => [{ id: 5, womenLeague: true }] })

        expect(await setWomenLeague(5, true)).toEqual({ id: 5, womenLeague: true })
        expect(cacheDropped()).toBe(true)
    })

    test('answers not found for an unknown player', async () => {
        answerByStatement({ 'update players': () => [] })

        await expect(setWomenLeague(5, true)).rejects.toBeInstanceOf(NotFoundError)
        expect(cacheDropped()).toBe(false)
    })
})

describe('mergeManualPlayer', () => {
    const manual = { id: -3, slug: 'faker-1', rosterName: 'Faker' }
    const target = { id: 42, slug: 'faker', rosterName: 'Faker' }

    const video = (id: number, playerId: number, url: string) => ({ id, playerId, championId: 157, url })

    function answerMerge({
        found = { manual, target },
        failOn = '',
        videos = [video(11, manual.id, 'https://youtu.be/a')],
    }: { found?: { manual?: object; target?: object }; failOn?: string; videos?: ReturnType<typeof video>[] } = {}) {
        let lookups = 0
        const answer = (statement: string, rows: unknown) => () => {
            if (statement === failOn) throw new Error('connection lost')
            return rows
        }
        return answerByStatement({
            // The manual player is looked up first, then the Leaguepedia one.
            'query players': () => (lookups++ === 0 ? found.manual : found.target),
            'update summoners': answer('update summoners', []),
            // Answers only the players the query asks for, as the database would.
            'select player_pentakill_videos': (query) => videos.filter((row) => whereParams(query).includes(row.playerId)),
            'update player_pentakill_videos': answer('update player_pentakill_videos', []),
            execute: answer('execute', []),
            'update players': answer('update players', []),
            'delete players': answer('delete players', []),
        })
    }

    test('moves accounts and pentakill videos, carries over social links and countries, then deletes the manual player', async () => {
        const asked = answerMerge()

        await mergeManualPlayer(manual.id, target.id)

        const moved = writes(asked).filter((query) => statementOf(query).startsWith('update ') && statementOf(query) !== 'update players')
        expect(
            moved.map((query) => [statementOf(query), (argumentOf(query, 'set') as { playerId: unknown }).playerId, whereParams(query)]),
        ).toEqual([
            ['update summoners', target.id, [manual.id]],
            ['update player_pentakill_videos', target.id, [11]],
        ])
        // Each copy reads the manual player's rows and writes them under the target.
        const copies = asked.filter((query) => statementOf(query) === 'execute').map(executedParams)
        expect(copies).toEqual([
            [target.id, manual.id],
            [target.id, manual.id],
        ])
        const deleted = asked.find((query) => statementOf(query) === 'delete players')!
        expect(whereParams(deleted)).toEqual([manual.id])
        expect(writes(asked).at(-1)).toBe(deleted)
        expect(cacheDropped()).toBe(true)
    })

    // A video both players have would break the unique (player, champion, url) index when it
    // moved; the manual player's copy is left behind and goes with it.
    test('moves only the pentakill videos the target does not already have', async () => {
        const asked = answerMerge({
            videos: [
                video(11, manual.id, 'https://youtu.be/a'),
                video(12, manual.id, 'https://youtu.be/b'),
                video(21, target.id, 'https://youtu.be/a'),
            ],
        })

        await mergeManualPlayer(manual.id, target.id)

        // The target's videos must be read too, or a duplicate cannot be recognised.
        const read = asked.filter((query) => statementOf(query) === 'select player_pentakill_videos')
        expect(read.map(whereParams)).toEqual([[manual.id, target.id]])
        const moved = asked.filter((query) => statementOf(query) === 'update player_pentakill_videos')
        expect(moved.map(whereParams)).toEqual([[12]])
    })

    test('moves no videos when the manual player has none the target lacks', async () => {
        const asked = answerMerge({ videos: [video(21, target.id, 'https://youtu.be/a')] })

        await mergeManualPlayer(manual.id, target.id)

        expect(asked.some((query) => statementOf(query) === 'update player_pentakill_videos')).toBe(false)
    })

    test('keeps the target its own slug: only the women league flag is filled in from the manual player', async () => {
        const asked = answerMerge()

        await mergeManualPlayer(manual.id, target.id)

        const targetUpdate = asked.find((query) => statementOf(query) === 'update players')!
        expect(Object.keys(argumentOf(targetUpdate, 'set') as object)).toEqual(['womenLeague'])
        expect(whereParams(targetUpdate).at(-1)).toBe(target.id)
    })

    test('runs every step in one transaction', async () => {
        const asked = answerMerge()

        await mergeManualPlayer(manual.id, target.id)

        expect(writes(asked)).toHaveLength(6)
        expectOneTransaction(asked)
    })

    // Postgres rolls the transaction back, so the steps before the failure are undone; the
    // caches stay, as nothing changed.
    test('a failure part way rejects with the error, after only transactional writes', async () => {
        const asked = answerMerge({ failOn: 'update players' })

        await expect(mergeManualPlayer(manual.id, target.id)).rejects.toThrow('connection lost')

        expect(writes(asked).length).toBeGreaterThan(1)
        expectOneTransaction(asked)
        expect(asked.some((query) => statementOf(query) === 'delete players')).toBe(false)
        expect(cacheDropped()).toBe(false)
    })

    test('refuses an unknown manual player before writing anything', async () => {
        const asked = answerMerge({ found: { target } })

        await expect(mergeManualPlayer(manual.id, target.id)).rejects.toThrow('Manual player not found')
        expect(writes(asked)).toEqual([])
    })

    test('refuses a target that is not a Leaguepedia player before writing anything', async () => {
        const asked = answerMerge({ found: { manual } })

        await expect(mergeManualPlayer(manual.id, target.id)).rejects.toThrow('Target fandom player not found')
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
            'select players': () => [{ count: '2' }],
            'query summoners': () => [
                { id: 'p1', playerId: -1 },
                { id: 'p2', playerId: -1 },
            ],
        })

        const result = await listManualPlayers({ accounts: 'with', search: 'a' }, { limit: 10, offset: 0 })

        expect(result).toEqual({
            data: [
                {
                    id: -1,
                    rosterName: 'A',
                    summoners: [
                        { id: 'p1', puuid: 'p1', playerId: -1 },
                        { id: 'p2', puuid: 'p2', playerId: -1 },
                    ],
                },
                { id: -2, rosterName: 'B', summoners: [] },
            ],
            total: 2,
        } as never)
        expect(whereParams(asked.find((query) => statementOf(query) === 'query summoners')!)).toEqual([-1, -2])
    })

    test('skips the account lookup on an empty page', async () => {
        const asked = answerByStatement({ 'query players': () => [], 'select players': () => [] })

        expect(await listManualPlayers({ source: 'fandom', accounts: 'without' }, { limit: 10, offset: 0 })).toEqual({ data: [], total: 0 })
        expect(asked).toHaveLength(2)
    })
})

describe('exportPlayers', () => {
    test('replaces the id and source with the source cell', async () => {
        answerByStatement({ 'select players': () => [{ id: 5, source: 'fandom', rosterName: 'Faker' }] })

        const [row] = await exportPlayers({ source: 'all' })

        expect(row).not.toHaveProperty('id')
        expect(row).toMatchObject({ rosterName: 'Faker' })
        expect(row!.source).toBeTruthy()
    })
})

describe('searchPlayers', () => {
    test('filters by the search and source', async () => {
        const asked = answerByStatement({ 'query players': () => [{ id: 1 }] })

        expect(await searchPlayers({ search: 'faker', source: 'manual', limit: 5 })).toEqual([{ id: 1 }] as never)
        expect(whereParams(asked[0]!)).toContain('manual')
    })

    test('lists without conditions when nothing is given', async () => {
        const asked = answerByStatement({ 'query players': () => [] })

        await searchPlayers({ limit: 5 })

        expect(whereParams(asked[0]!)).toEqual([])
    })
})
