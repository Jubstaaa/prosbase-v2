import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'

import { env } from '../../env.ts'
import { NotFoundError } from '../../lib/errors.ts'
import { createLogger } from '../../logger.ts'
import {
    answerByStatement,
    argumentOf,
    database,
    type RecordedQuery,
    requestUrl,
    whereParams,
} from '../../test/setup.ts'
import {
    createProfileRequest,
    listProfileRequests,
    updateProfileRequestStatus,
} from './profile-requests.service.ts'

const WEBHOOK = 'https://discord.test/api/webhooks/1/secret'
const CREATED_AT = new Date('2026-11-20T12:00:00Z')
const realFetch = globalThis.fetch
const log = createLogger('profile-requests')

let posted: {
    body: {
        embeds: {
            fields: object[]
            timestamp: string
            title: string
            url: string
        }[]
    }
    url: string
}[]

function discordAnswers(status: number) {
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        posted.push({
            body: JSON.parse(
                init?.body as string
            ) as (typeof posted)[number]['body'],
            url: requestUrl(input),
        })
        return Promise.resolve(new Response(null, { status }))
    }) as typeof fetch
}

beforeEach(() => {
    database.reset()
    posted = []
    env.PROFILE_DISCORD_WEBHOOK_URL = WEBHOOK
    env.SITE_URL = 'https://prosbase.test'
    discordAnswers(204)
})

afterEach(() => {
    globalThis.fetch = realFetch
    delete env.PROFILE_DISCORD_WEBHOOK_URL
})

const stored = (query: RecordedQuery) => [
    {
        createdAt: CREATED_AT,
        id: 9,
        status: 'pending',
        ...(argumentOf(query, 'values') as object),
    },
]

describe('createProfileRequest', () => {
    test('saves the request and announces it with the fields that were filled in', async () => {
        answerByStatement({ 'insert profile_requests': stored })

        const created = await createProfileRequest({
            discord: 'caps#1',
            note: 'x'.repeat(1500),
            role: 'MID',
            rosterName: 'Caps',
        })

        expect(created).toMatchObject({ id: 9, rosterName: 'Caps' })
        expect(posted).toHaveLength(1)
        expect(posted[0]!.url).toBe(WEBHOOK)
        const [embed] = posted[0]!.body.embeds
        expect(embed).toMatchObject({
            timestamp: CREATED_AT.toISOString(),
            title: 'New profile request: Caps',
            url: 'https://prosbase.test/dashboard/profile-requests',
        })

        expect(embed!.fields).toEqual([
            { inline: true, name: 'Role', value: 'MID' },
            { inline: false, name: 'Discord', value: 'caps#1' },
            { inline: false, name: 'Note', value: 'x'.repeat(1024) },
        ])
    })

    test('keeps the saved request when Discord fails, logging why', async () => {
        const warn = spyOn(log, 'warn')
        discordAnswers(500)
        answerByStatement({ 'insert profile_requests': stored })

        expect(
            await createProfileRequest({ rosterName: 'Caps' })
        ).toMatchObject({ id: 9 })
        expect(warn).toHaveBeenCalledTimes(1)
        warn.mockRestore()
    })

    test('announces nothing when no webhook is configured', async () => {
        delete env.PROFILE_DISCORD_WEBHOOK_URL
        answerByStatement({ 'insert profile_requests': stored })

        await createProfileRequest({ rosterName: 'Caps' })

        expect(posted).toEqual([])
    })

    test('fails without announcing when the insert returns no row', async () => {
        answerByStatement({ 'insert profile_requests': () => [] })

        await expect(
            createProfileRequest({ rosterName: 'Caps' })
        ).rejects.toThrow('Failed to save profile request')
        expect(posted).toEqual([])
    })
})

describe('listProfileRequests', () => {
    test('filters by status and counts the matches', async () => {
        const asked = answerByStatement({
            'select profile_requests': query =>
                query.path.includes('limit') ? [{ id: 1 }] : [{ total: '3' }],
        })

        expect(
            await listProfileRequests({ limit: 10, offset: 0, status: 'done' })
        ).toEqual({ rows: [{ id: 1 }], total: 3 } as never)
        for (const query of asked) expect(whereParams(query)).toEqual(['done'])
    })

    test('lists every status without a filter', async () => {
        answerByStatement({ 'select profile_requests': () => [] })

        expect(await listProfileRequests({ limit: 10, offset: 0 })).toEqual({
            rows: [],
            total: 0,
        })
    })
})

describe('updateProfileRequestStatus', () => {
    test('returns the updated request', async () => {
        answerByStatement({
            'update profile_requests': query => [
                { id: 9, ...(argumentOf(query, 'set') as object) },
            ],
        })

        expect(await updateProfileRequestStatus(9, 'rejected')).toEqual({
            id: 9,
            status: 'rejected',
        } as never)
    })

    test('answers not found for an unknown request', async () => {
        answerByStatement({ 'update profile_requests': () => [] })

        await expect(
            updateProfileRequestStatus(9, 'done')
        ).rejects.toBeInstanceOf(NotFoundError)
    })
})
